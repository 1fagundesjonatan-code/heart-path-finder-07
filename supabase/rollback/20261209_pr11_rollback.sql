-- =====================================================================
-- ROLLBACK das migrations 20261209000100 e 20261209000200 (PR #11).
-- Use SO se for preciso voltar o codigo para antes do PR #11 depois de as migrations
-- ja estarem em producao. Pre-requisito: o backup feito ANTES delas
-- (ops_backup.ai_agent_versions_pr11, ver docs/runbooks/staging-e-deploy-pr11.md).
--
--  * Devolve modelo e max_output_tokens de cada versao do agente ao valor anterior
--    (versoes criadas depois do backup ficam em 'gpt-5.4-mini' e max limitado a 4000,
--    o teto da faixa antiga 100..4000).
--  * Restaura o check antigo de max_output_tokens (100..4000) e o padrao 800.
--  * Limpa leads marcados 'ai_handoff' (o check antigo nao conhece o motivo) e
--    restaura o check e a funcao crm_set_attention de antes.
-- Uma transacao: ou volta tudo ou nada. Idempotente.
-- =====================================================================
begin;

do $$
begin
  if to_regclass('ops_backup.ai_agent_versions_pr11') is null then
    raise exception 'backup ops_backup.ai_agent_versions_pr11 nao existe: nao e seguro reverter';
  end if;
end $$;

alter table public.ai_agent_versions disable trigger ai_agent_versions_guard;

alter table public.ai_agent_versions drop constraint if exists ai_agent_versions_max_output_tokens_check;

update public.ai_agent_versions v
   set model = b.model, max_output_tokens = b.max_output_tokens
  from ops_backup.ai_agent_versions_pr11 b
 where v.id = b.id;

update public.ai_agent_versions
   set model = 'gpt-5.4-mini', max_output_tokens = least(max_output_tokens, 4000)
 where id not in (select id from ops_backup.ai_agent_versions_pr11);

alter table public.ai_agent_versions
  add constraint ai_agent_versions_max_output_tokens_check
  check (max_output_tokens between 100 and 4000);
alter table public.ai_agent_versions alter column max_output_tokens set default 800;

alter table public.ai_agent_versions enable trigger ai_agent_versions_guard;

-- crm: o motivo 'ai_handoff' deixa de existir
update public.crm_leads
   set needs_attention = false, attention_reason = null
 where attention_reason = 'ai_handoff';

alter table public.crm_leads drop constraint if exists crm_leads_attention_reason_check;
alter table public.crm_leads
  add constraint crm_leads_attention_reason_check
  check (attention_reason in ('no_professional_available', 'professional_no_reply', 'crisis'));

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

commit;
