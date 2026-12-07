-- =====================================================================
-- 0100 (2026-12-08): especialidades e campos de agenda do profissional
-- Depende de: 20261127000400 (professionals, admin_register_professional),
-- is_staff, has_role, audit_row_change, set_updated_at.
--
--  * specialties: catálogo gerido pelo admin (slug imutável, label editável).
--  * professional_specialties: N:N com professionals (substitui o text[]).
--  * professional_availability: janelas semanais de atendimento.
--  * professionals ganha whatsapp_phone e weekly_lead_capacity.
--  * service_role (jobs Inngest) recebe select explícito em tudo que o CRM lê.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- specialties
-- ---------------------------------------------------------------------
create table public.specialties (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9-]{1,60}$'),
  label      text not null check (char_length(label) between 1 and 80),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.specialties enable row level security;

revoke all on table public.specialties from anon, authenticated, service_role;
grant select on table public.specialties to authenticated, service_role;
-- slug fora do grant de update: imutável
grant insert (slug, label, active) on table public.specialties to authenticated;
grant update (label, active) on table public.specialties to authenticated;

create policy specialties_select on public.specialties
  for select to authenticated
  using ((select public.is_staff()));

create policy specialties_insert on public.specialties
  for insert to authenticated
  with check ((select public.has_role('admin')));

create policy specialties_update on public.specialties
  for update to authenticated
  using ((select public.has_role('admin')))
  with check ((select public.has_role('admin')));

create trigger audit_specialties
  after insert or update or delete on public.specialties
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------
-- professional_specialties
-- ---------------------------------------------------------------------
create table public.professional_specialties (
  professional_id uuid not null references public.professionals (user_id) on delete cascade,
  specialty_id    uuid not null references public.specialties (id) on delete restrict,
  primary key (professional_id, specialty_id)
);

create index professional_specialties_specialty_idx
  on public.professional_specialties (specialty_id);

alter table public.professional_specialties enable row level security;

revoke all on table public.professional_specialties from anon, authenticated, service_role;
grant select on table public.professional_specialties to authenticated, service_role;
grant insert, delete on table public.professional_specialties to authenticated;

create policy professional_specialties_select on public.professional_specialties
  for select to authenticated
  using (professional_id = (select auth.uid()) or (select public.is_staff()));

create policy professional_specialties_insert on public.professional_specialties
  for insert to authenticated
  with check ((select public.is_staff()));

create policy professional_specialties_delete on public.professional_specialties
  for delete to authenticated
  using ((select public.is_staff()));

-- PK composta: entity_id fica nulo, o diff carrega professional_id e specialty_id
create trigger audit_professional_specialties
  after insert or update or delete on public.professional_specialties
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------
-- professional_availability
-- ---------------------------------------------------------------------
create table public.professional_availability (
  id              bigint generated always as identity primary key,
  professional_id uuid not null references public.professionals (user_id) on delete cascade,
  weekday         smallint not null check (weekday between 0 and 6),
  start_time      time not null,
  end_time        time not null,
  constraint professional_availability_window_check check (end_time > start_time)
);

create index professional_availability_professional_idx
  on public.professional_availability (professional_id, weekday);

alter table public.professional_availability enable row level security;

revoke all on table public.professional_availability from anon, authenticated, service_role;
grant select on table public.professional_availability to authenticated, service_role;
grant insert, update, delete on table public.professional_availability to authenticated;

create policy professional_availability_select on public.professional_availability
  for select to authenticated
  using (professional_id = (select auth.uid()) or (select public.is_staff()));

create policy professional_availability_insert on public.professional_availability
  for insert to authenticated
  with check ((select public.is_staff()));

create policy professional_availability_update on public.professional_availability
  for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy professional_availability_delete on public.professional_availability
  for delete to authenticated
  using ((select public.is_staff()));

-- ---------------------------------------------------------------------
-- professionals: novas colunas; migra e remove o text[] antigo
-- ---------------------------------------------------------------------
alter table public.professionals
  add column whatsapp_phone text check (whatsapp_phone is null or whatsapp_phone ~ '^[0-9]{10,15}$'),
  add column weekly_lead_capacity integer not null default 0
    check (weekly_lead_capacity between 0 and 100);

create function pg_temp.slugify(p_value text) returns text
language sql immutable as $$
  select left(
    btrim(
      regexp_replace(
        translate(lower(btrim(p_value)),
                  'áàâãäéèêëíìîïóòôõöúùûüçñ',
                  'aaaaaeeeeiiiiooooouuuucn'),
        '[^a-z0-9]+', '-', 'g'),
      '-'),
    60)
$$;

insert into public.specialties (slug, label)
select pg_temp.slugify(v), min(v)
  from (select distinct btrim(s) as v
          from public.professionals p, unnest(p.specialties) s) t
 where pg_temp.slugify(v) <> ''
 group by pg_temp.slugify(v)
on conflict (slug) do nothing;

insert into public.professional_specialties (professional_id, specialty_id)
select distinct p.user_id, sp.id
  from public.professionals p
  cross join lateral unnest(p.specialties) s
  join public.specialties sp on sp.slug = pg_temp.slugify(s)
on conflict do nothing;

alter table public.professionals drop column specialties;

insert into public.specialties (slug, label) values
  ('anxiety', 'Ansiedade'),
  ('relationships', 'Relacionamentos'),
  ('self-knowledge', 'Autoconhecimento'),
  ('career-purpose', 'Carreira e propósito'),
  ('grief', 'Luto'),
  ('self-esteem', 'Autoestima'),
  ('family-parenting', 'Família e parentalidade')
on conflict (slug) do nothing;

grant select on table public.professionals to service_role;
grant update (whatsapp_phone, weekly_lead_capacity) on table public.professionals to authenticated;

-- ---------------------------------------------------------------------
-- admin_register_professional: p_specialties text[] vira p_specialty_ids uuid[]
-- ---------------------------------------------------------------------
drop function public.admin_register_professional(uuid, text, text, text, text, text[], text);

create function public.admin_register_professional(
  p_user_id          uuid,
  p_full_name        text,
  p_registry_council text,
  p_registry_number  text,
  p_registry_state   text,
  p_specialty_ids    uuid[] default '{}',
  p_bio              text   default null
)
returns public.professionals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_confirmed_at timestamptz;
  v_ids          uuid[];
  v_result       public.professionals;
begin
  if not public.has_role('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select u.email_confirmed_at into v_confirmed_at
    from auth.users u
   where u.id = p_user_id;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.user_roles ur
     where ur.user_id = p_user_id and ur.role in ('admin', 'collaborator')
  ) then
    raise exception 'user_is_staff' using errcode = '22023';
  end if;

  if exists (select 1 from public.professionals p where p.user_id = p_user_id) then
    raise exception 'already_professional' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct i), '{}') into v_ids
    from unnest(coalesce(p_specialty_ids, '{}')) i;
  if cardinality(v_ids) > 10 then
    raise exception 'too_many_specialties' using errcode = '22023';
  end if;
  if (select count(*) from public.specialties s where s.id = any (v_ids) and s.active)
     <> cardinality(v_ids) then
    raise exception 'invalid_specialty' using errcode = '22023';
  end if;

  insert into public.user_roles (user_id, role)
  values (p_user_id, 'partner')
  on conflict (user_id, role) do nothing;

  insert into public.professionals (
    user_id, full_name, registry_council, registry_number, registry_state,
    bio, invited_by, invite_accepted_at
  )
  values (
    p_user_id, p_full_name, p_registry_council, p_registry_number, p_registry_state,
    p_bio, auth.uid(), v_confirmed_at
  )
  returning * into v_result;

  insert into public.professional_specialties (professional_id, specialty_id)
  select p_user_id, i from unnest(v_ids) i;

  return v_result;
end;
$$;

revoke all on function public.admin_register_professional(uuid, text, text, text, text, uuid[], text)
  from public, anon, service_role;
grant execute on function public.admin_register_professional(uuid, text, text, text, text, uuid[], text)
  to authenticated;

commit;
