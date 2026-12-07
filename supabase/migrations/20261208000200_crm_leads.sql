-- =====================================================================
-- 0200 (2026-12-08): CRM de leads do WhatsApp (kanban)
-- Depende de: 20261208000100 (specialties, professionals), 20261202000300
-- (whatsapp_*), is_staff, has_role, audit_row_change, set_updated_at.
--
--  * crm_leads: um lead por contato; etapa muda só por função (atômica,
--    com expected_from). Sem grant de escrita direta a authenticated.
--  * Leitura de leads, eventos e conversas: SOMENTE admin (decisão do produto).
--  * service_role (jobs Inngest): select explícito, update só de
--    staff_last_read_at e agent_replying_since, execute nas funções.
--  * Realtime: crm_leads e whatsapp_messages entram na publication
--    supabase_realtime; o RLS de select (admin) filtra o que cada cliente recebe.
-- =====================================================================

begin;

create type public.crm_lead_stage as enum
  ('new', 'onboarding', 'qualifying', 'handed_off', 'in_care', 'closed');

-- ---------------------------------------------------------------------
-- crm_leads
-- ---------------------------------------------------------------------
create table public.crm_leads (
  id                       uuid primary key default gen_random_uuid(),
  whatsapp_contact_id      uuid not null unique references public.whatsapp_contacts (id) on delete cascade,
  stage                    public.crm_lead_stage not null default 'new',
  stage_changed_at         timestamptz not null default now(),
  desired_specialty        text references public.specialties (slug) on update cascade,
  qualification_summary    text check (qualification_summary is null or char_length(qualification_summary) <= 2000),
  assigned_professional_id uuid references public.professionals (user_id) on delete set null,
  handed_off_at            timestamptz,
  closed_reason            text check (closed_reason in
    ('served', 'not_interested', 'no_response', 'out_of_profile', 'no_professional_available')),
  closed_at                timestamptz,
  needs_attention          boolean not null default false,
  attention_reason         text check (attention_reason in
    ('no_professional_available', 'professional_no_reply', 'crisis')),
  staff_last_read_at       timestamptz,
  agent_replying_since     timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint crm_leads_attention_check check (needs_attention = (attention_reason is not null)),
  constraint crm_leads_closed_check check ((stage = 'closed') = (closed_reason is not null))
);

create index crm_leads_stage_idx on public.crm_leads (stage, stage_changed_at desc);
create index crm_leads_professional_idx
  on public.crm_leads (assigned_professional_id) where assigned_professional_id is not null;
create index crm_leads_specialty_idx
  on public.crm_leads (desired_specialty) where desired_specialty is not null;

create trigger crm_leads_set_updated_at
  before update on public.crm_leads
  for each row execute function public.set_updated_at();

-- audita mudanças de negócio, não o pisca de leitura/digitação; resumo é dado sensível
create trigger audit_crm_leads_ins_del
  after insert or delete on public.crm_leads
  for each row execute function public.audit_row_change('qualification_summary');
create trigger audit_crm_leads_upd
  after update of stage, assigned_professional_id, closed_reason, needs_attention,
                  attention_reason, desired_specialty, qualification_summary
  on public.crm_leads
  for each row execute function public.audit_row_change('qualification_summary');

alter table public.crm_leads enable row level security;

revoke all on table public.crm_leads from anon, authenticated, service_role;
grant select on table public.crm_leads to authenticated, service_role;
grant update (staff_last_read_at, agent_replying_since) on table public.crm_leads to service_role;

create policy crm_leads_select on public.crm_leads
  for select to authenticated
  using ((select public.has_role('admin')));

-- ---------------------------------------------------------------------
-- crm_lead_events
-- ---------------------------------------------------------------------
create table public.crm_lead_events (
  id              bigint generated always as identity primary key,
  lead_id         uuid not null references public.crm_leads (id) on delete cascade,
  event_type      text not null check (event_type in
    ('stage_changed', 'reopened', 'handed_off', 'reassigned', 'attention')),
  from_stage      public.crm_lead_stage,
  to_stage        public.crm_lead_stage,
  actor           text not null check (actor in ('agent', 'user', 'system')),
  actor_user_id   uuid references auth.users (id) on delete set null,
  professional_id uuid references public.professionals (user_id) on delete set null,
  note            text check (note is null or char_length(note) <= 500),
  created_at      timestamptz not null default now()
);

create index crm_lead_events_lead_idx on public.crm_lead_events (lead_id, id);
create index crm_lead_events_actor_user_idx
  on public.crm_lead_events (actor_user_id) where actor_user_id is not null;
create index crm_lead_events_handoff_idx
  on public.crm_lead_events (professional_id, created_at) where event_type = 'handed_off';

alter table public.crm_lead_events enable row level security;

revoke all on table public.crm_lead_events from anon, authenticated, service_role;
grant select on table public.crm_lead_events to authenticated, service_role;

create policy crm_lead_events_select on public.crm_lead_events
  for select to authenticated
  using ((select public.has_role('admin')));

-- ---------------------------------------------------------------------
-- Funções (security definer; o corpo checa quem chama)
-- ---------------------------------------------------------------------

-- cria o lead do contato; reabre limpo se estava encerrado
create function public.crm_ensure_lead(p_contact_id uuid)
returns public.crm_leads
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.crm_leads;
begin
  insert into public.crm_leads (whatsapp_contact_id)
  values (p_contact_id)
  on conflict (whatsapp_contact_id) do nothing;

  select * into v_lead
    from public.crm_leads
   where whatsapp_contact_id = p_contact_id
     for update;

  if v_lead.stage = 'closed' then
    update public.crm_leads
       set stage = 'new',
           stage_changed_at = now(),
           assigned_professional_id = null,
           handed_off_at = null,
           closed_reason = null,
           closed_at = null,
           needs_attention = false,
           attention_reason = null,
           staff_last_read_at = null
     where id = v_lead.id
     returning * into v_lead;

    insert into public.crm_lead_events (lead_id, event_type, from_stage, to_stage, actor)
    values (v_lead.id, 'reopened', 'closed', 'new', 'system');
  end if;

  return v_lead;
end;
$$;

-- transição atômica; false se a etapa atual não é a esperada
create function public.crm_change_stage(
  p_lead_id         uuid,
  p_expected_from   public.crm_lead_stage,
  p_to              public.crm_lead_stage,
  p_actor           text,
  p_actor_user_id   uuid,
  p_note            text,
  p_professional_id uuid default null,
  p_closed_reason   text default null,
  p_summary         text default null,
  p_specialty       text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.crm_leads;
  v_prof uuid;
begin
  if p_actor not in ('agent', 'user', 'system') then
    raise exception 'invalid_actor' using errcode = '22023';
  end if;

  select * into v_lead from public.crm_leads where id = p_lead_id for update;
  if not found then
    raise exception 'lead_not_found' using errcode = 'P0002';
  end if;
  if v_lead.stage <> p_expected_from or p_expected_from = p_to then
    return false;
  end if;

  if p_to = 'handed_off' and p_professional_id is null then
    raise exception 'professional_required' using errcode = '22023';
  end if;
  if p_to = 'closed' and p_closed_reason is null then
    raise exception 'closed_reason_required' using errcode = '22023';
  end if;

  v_prof := case
    when p_to = 'handed_off' then p_professional_id
    when p_to in ('in_care', 'closed') then coalesce(p_professional_id, v_lead.assigned_professional_id)
    else null
  end;

  update public.crm_leads
     set stage = p_to,
         stage_changed_at = now(),
         assigned_professional_id = v_prof,
         handed_off_at = case
           when p_to = 'handed_off' then now()
           when p_to in ('in_care', 'closed') then v_lead.handed_off_at
           else null end,
         closed_reason = case when p_to = 'closed' then p_closed_reason else null end,
         closed_at = case when p_to = 'closed' then now() else null end,
         needs_attention = false,
         attention_reason = null,
         qualification_summary = coalesce(p_summary, qualification_summary),
         desired_specialty = coalesce(p_specialty, desired_specialty)
   where id = p_lead_id;

  insert into public.crm_lead_events
    (lead_id, event_type, from_stage, to_stage, actor, actor_user_id, professional_id, note)
  values
    (p_lead_id, 'stage_changed', p_expected_from, p_to, p_actor, p_actor_user_id, v_prof, p_note);

  if p_to = 'handed_off' then
    insert into public.crm_lead_events
      (lead_id, event_type, from_stage, to_stage, actor, actor_user_id, professional_id, note)
    values
      (p_lead_id, 'handed_off', p_expected_from, p_to, p_actor, p_actor_user_id, v_prof, p_note);
  end if;

  return true;
end;
$$;

-- arrastar card / menu "Mover para" (admin)
create function public.crm_staff_move_lead(
  p_lead_id uuid,
  p_to      public.crm_lead_stage,
  p_note    text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.crm_leads;
begin
  if not public.has_role('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_lead from public.crm_leads where id = p_lead_id;
  if not found then
    raise exception 'lead_not_found' using errcode = 'P0002';
  end if;
  if p_to in ('handed_off', 'in_care') and v_lead.assigned_professional_id is null then
    raise exception 'needs_professional' using errcode = '22023';
  end if;

  if not public.crm_change_stage(
       p_lead_id, v_lead.stage, p_to, 'user', auth.uid(), p_note,
       v_lead.assigned_professional_id,
       case when p_to = 'closed' then 'served' end) then
    raise exception 'stale_stage' using errcode = '40001';
  end if;
end;
$$;

-- p_reason null limpa
create function public.crm_set_attention(p_lead_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.has_role('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_reason is not null
     and p_reason not in ('no_professional_available', 'professional_no_reply', 'crisis') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;

  select attention_reason into v_old from public.crm_leads where id = p_lead_id for update;
  if not found then
    raise exception 'lead_not_found' using errcode = 'P0002';
  end if;
  if v_old is not distinct from p_reason then
    return;
  end if;

  update public.crm_leads
     set needs_attention = p_reason is not null, attention_reason = p_reason
   where id = p_lead_id;

  insert into public.crm_lead_events (lead_id, event_type, actor, actor_user_id, note)
  values (p_lead_id, 'attention',
          case when coalesce(auth.role(), '') = 'service_role' then 'system' else 'user' end,
          auth.uid(), coalesce(p_reason, 'cleared'));
end;
$$;

create function public.crm_mark_lead_read(p_lead_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.crm_leads set staff_last_read_at = now() where id = p_lead_id;
end;
$$;

-- candidatos verificados com a especialidade ativa; o ranking é regra de código
create function public.crm_professional_candidates(p_specialty text)
returns table (
  user_id               uuid,
  full_name             text,
  bio                   text,
  specialty_slugs       text[],
  whatsapp_phone        text,
  weekly_lead_capacity  integer,
  recent_handoffs       integer,
  slot_count            integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, p.full_name, p.bio,
         (select coalesce(array_agg(s2.slug order by s2.slug), '{}')
            from public.professional_specialties ps2
            join public.specialties s2 on s2.id = ps2.specialty_id and s2.active
           where ps2.professional_id = p.user_id),
         p.whatsapp_phone,
         p.weekly_lead_capacity,
         (select count(*)::integer from public.crm_lead_events e
           where e.professional_id = p.user_id
             and e.event_type = 'handed_off'
             and e.created_at > now() - interval '7 days'),
         (select count(*)::integer from public.professional_availability a
           where a.professional_id = p.user_id)
    from public.professionals p
   where p.verification_status = 'verified'
     and exists (
       select 1
         from public.professional_specialties ps
         join public.specialties s on s.id = ps.specialty_id and s.active
        where ps.professional_id = p.user_id and s.slug = p_specialty
     )
   order by p.user_id;
$$;

-- listagem do kanban numa ida só. SECURITY INVOKER: o RLS (admin) vale para
-- leads, contatos, conversas e mensagens; quem não é admin recebe zero linhas.
create function public.crm_list_leads(p_limit integer default 501)
returns table (
  id                       uuid,
  whatsapp_contact_id      uuid,
  stage                    public.crm_lead_stage,
  stage_changed_at         timestamptz,
  desired_specialty        text,
  qualification_summary    text,
  assigned_professional_id uuid,
  handed_off_at            timestamptz,
  closed_reason            text,
  closed_at                timestamptz,
  needs_attention          boolean,
  attention_reason         text,
  staff_last_read_at       timestamptz,
  agent_replying_since     timestamptz,
  created_at               timestamptz,
  contact_display_name     text,
  contact_phone            text,
  contact_username         text,
  contact_opted_out_at     timestamptz,
  conversation_id          uuid,
  last_message_at          timestamptz,
  last_message_direction   text,
  last_message_preview     text,
  unread_count             bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select l.id, l.whatsapp_contact_id, l.stage, l.stage_changed_at, l.desired_specialty,
         l.qualification_summary, l.assigned_professional_id, l.handed_off_at,
         l.closed_reason, l.closed_at, l.needs_attention, l.attention_reason,
         l.staff_last_read_at, l.agent_replying_since, l.created_at,
         c.display_name, c.phone, c.username, c.opted_out_at,
         cv.id, lm.created_at, lm.direction, left(lm.body, 120),
         coalesce(u.n, 0)
    from public.crm_leads l
    join public.whatsapp_contacts c on c.id = l.whatsapp_contact_id
    left join public.whatsapp_conversations cv on cv.contact_id = c.id
    left join lateral (
      select m.created_at, m.direction, m.body
        from public.whatsapp_messages m
       where m.conversation_id = cv.id
       order by m.id desc
       limit 1
    ) lm on true
    left join lateral (
      select count(*) as n
        from public.whatsapp_messages m
       where m.conversation_id = cv.id
         and m.direction = 'in'
         and (l.staff_last_read_at is null or m.created_at > l.staff_last_read_at)
    ) u on true
   order by coalesce(lm.created_at, l.created_at) desc
   limit least(greatest(p_limit, 1), 1000);
$$;

revoke all on function public.crm_ensure_lead(uuid) from public, anon, authenticated;
revoke all on function public.crm_change_stage(uuid, public.crm_lead_stage, public.crm_lead_stage, text, uuid, text, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.crm_staff_move_lead(uuid, public.crm_lead_stage, text) from public, anon, service_role;
revoke all on function public.crm_set_attention(uuid, text) from public, anon;
revoke all on function public.crm_mark_lead_read(uuid) from public, anon, service_role;
revoke all on function public.crm_professional_candidates(text) from public, anon, authenticated;
revoke all on function public.crm_list_leads(integer) from public, anon, service_role;

grant execute on function public.crm_ensure_lead(uuid) to service_role;
grant execute on function public.crm_change_stage(uuid, public.crm_lead_stage, public.crm_lead_stage, text, uuid, text, uuid, text, text, text) to service_role;
grant execute on function public.crm_staff_move_lead(uuid, public.crm_lead_stage, text) to authenticated;
grant execute on function public.crm_set_attention(uuid, text) to authenticated, service_role;
grant execute on function public.crm_mark_lead_read(uuid) to authenticated;
grant execute on function public.crm_professional_candidates(text) to service_role;
grant execute on function public.crm_list_leads(integer) to authenticated;

-- ---------------------------------------------------------------------
-- Backfill: um lead 'new' por contato existente (inclusive fora da allowlist)
-- ---------------------------------------------------------------------
insert into public.crm_leads (whatsapp_contact_id)
select c.id from public.whatsapp_contacts c
on conflict (whatsapp_contact_id) do nothing;

-- ---------------------------------------------------------------------
-- Realtime (idempotente)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['crm_leads', 'whatsapp_messages'] loop
      if not exists (
        select 1 from pg_publication_tables
         where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

commit;
