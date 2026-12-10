-- =====================================================================
-- 0200 (2026-12-09): motivo de atenção 'ai_handoff' no CRM
-- Depende de: 20261208000200 (crm_leads, crm_set_attention).
--
-- Caso de uso: o Mentor IA (agente no WhatsApp) recusou ou não conseguiu
-- gerar resposta, então o lead é marcado para atendimento humano.
--
--  * O check de attention_reason é inline no create table (nome gerado:
--    crm_leads_attention_reason_check). Buscamos pela definição para não
--    depender do nome e recriamos com o nome canônico.
--  * crm_leads_attention_check (needs_attention = (attention_reason is not
--    null)) não menciona valores: continua valendo e não é tocado.
--  * crm_set_attention repete a lista de motivos na validação: recriada com
--    o novo valor. Corpo idêntico ao original; create or replace preserva
--    os grants (revoke de public/anon, execute para authenticated e
--    service_role).
--  * Nenhum dado muda: as linhas existentes já cabem na lista maior.
-- Idempotente: reexecutar deixa o mesmo estado.
-- =====================================================================

begin;

-- 1. check de attention_reason
do $$
declare
  v_name text;
  v_dropped integer := 0;
begin
  for v_name in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'public.crm_leads'::regclass
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) ilike '%attention_reason = ANY%'
  loop
    execute format('alter table public.crm_leads drop constraint %I', v_name);
    v_dropped := v_dropped + 1;
  end loop;
  -- guarda: se a busca não achou o check, o antigo continuaria valendo em silêncio.
  -- Na reexecução o check novo também casa com o filtro (conta 1), então a
  -- idempotência se mantém.
  if v_dropped = 0 then
    raise exception 'check de attention_reason nao encontrado em public.crm_leads (filtro por definicao)';
  end if;
end $$;

alter table public.crm_leads
  add constraint crm_leads_attention_reason_check
  check (attention_reason in
    ('no_professional_available', 'professional_no_reply', 'crisis', 'ai_handoff'));

-- 2. validação do motivo na RPC (p_reason null limpa)
create or replace function public.crm_set_attention(p_lead_id uuid, p_reason text)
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
     and p_reason not in ('no_professional_available', 'professional_no_reply', 'crisis', 'ai_handoff') then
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

commit;
