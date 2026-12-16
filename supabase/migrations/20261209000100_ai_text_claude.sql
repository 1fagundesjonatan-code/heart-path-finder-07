-- =====================================================================
-- 0100 (2026-12-09): texto do agente em Claude Opus 5.5 (M1, ADR 0010)
-- Depende de: 20261127000100 (ai_agent_versions, ai_agent_versions_guard,
-- audit_ai_agent_versions) e 20261202000100 (guard com identity).
--
--  * Todas as versões (draft, active e archived) passam a ter
--    model = 'claude-opus-5-5'. As arquivadas voltam a ser ativas pela RPC
--    de publicar, então também precisam de um modelo que o código aceite.
--  * max_output_tokens: faixa 1024..16000, padrão 4000. Com o thinking
--    sempre ligado o limite inclui o raciocínio, então 100..4000 não serve.
--    Valores existentes abaixo de 4000 sobem para 4000.
--  * Só o trigger de guarda é desligado (a versão ativa é imutável fora de
--    draft). O audit_ai_agent_versions continua ligado: a migração fica
--    registrada no audit_log. Não usar session_replication_role = replica,
--    que desligaria a auditoria também.
--  * Sem check de lista de modelos: a lista vive em models.ts (Zod na
--    escrita, isTextModelId na leitura). ai_usage.model guarda o modelo
--    realmente usado em cada chamada e não é tocado.
-- Idempotente: reexecutar não muda nada.
-- =====================================================================

begin;

-- 1. libera a edição fora de draft (religado no fim, na mesma transação)
alter table public.ai_agent_versions disable trigger ai_agent_versions_guard;

-- 2. nova faixa de max_output_tokens
--    o check é inline no create table; o nome gerado é
--    ai_agent_versions_max_output_tokens_check, mas buscamos pela definição
--    para não depender do nome
do $$
declare
  v_name text;
  v_dropped integer := 0;
begin
  for v_name in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'public.ai_agent_versions'::regclass
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) ilike '%max_output_tokens%'
  loop
    execute format('alter table public.ai_agent_versions drop constraint %I', v_name);
    v_dropped := v_dropped + 1;
  end loop;
  -- guarda: se a busca não achou o check, o antigo continuaria valendo em silêncio.
  -- Na reexecução o check novo também casa com o filtro (conta 1), então a
  -- idempotência se mantém.
  if v_dropped = 0 then
    raise exception 'check de max_output_tokens nao encontrado em public.ai_agent_versions (filtro por definicao)';
  end if;
end $$;

update public.ai_agent_versions
   set max_output_tokens = 4000
 where max_output_tokens < 4000;

alter table public.ai_agent_versions
  add constraint ai_agent_versions_max_output_tokens_check
  check (max_output_tokens between 1024 and 16000);

alter table public.ai_agent_versions
  alter column max_output_tokens set default 4000;

-- 3. modelo de todas as versões
update public.ai_agent_versions
   set model = 'claude-opus-5-5'
 where model <> 'claude-opus-5-5';

-- 4. guarda de volta, antes do commit
alter table public.ai_agent_versions enable trigger ai_agent_versions_guard;

commit;
