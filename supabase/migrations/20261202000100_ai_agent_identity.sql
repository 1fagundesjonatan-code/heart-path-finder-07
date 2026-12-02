-- =====================================================================
-- 0100 (2026-12-02): identidade do agente
-- Depende de: 20261127000100 (ai_agent_versions, guard, grants de coluna).
--
--  * ai_agent_versions.identity: jsonb versionado junto com a persona
--    (nome, papel, tom, o que nunca faz...). Publicar e reverter já são
--    atômicos por versão: a RPC ai_publish_agent_version publica a linha
--    inteira, sem mudança.
--  * Fora de draft a identidade é imutável (guard) e só o rascunho aceita
--    update (RLS + grant de coluna).
--  * Versões existentes ficam com '{}' (o bloco não aparece no prompt).
-- =====================================================================

begin;

alter table public.ai_agent_versions
  add column identity jsonb not null default '{}'::jsonb
  check (
    jsonb_typeof(identity) = 'object'
    and octet_length(identity::text) <= 8000
    and (identity - array['name', 'role', 'does', 'employer', 'audience', 'tone', 'never', 'language', 'greeting', 'signature']) = '{}'::jsonb
  );

grant update (identity) on table public.ai_agent_versions to authenticated;

create or replace function public.ai_agent_versions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' and (
       new.version           is distinct from old.version
    or new.persona           is distinct from old.persona
    or new.type_guides       is distinct from old.type_guides
    or new.identity          is distinct from old.identity
    or new.model             is distinct from old.model
    or new.max_output_tokens is distinct from old.max_output_tokens
    or new.knowledge_enabled is distinct from old.knowledge_enabled
  ) then
    raise exception 'ai_agent_version_immutable' using errcode = '23514';
  end if;

  if new.status is distinct from old.status
     and not (
          (old.status = 'draft'    and new.status = 'active')
       or (old.status = 'active'   and new.status = 'archived')
       or (old.status = 'archived' and new.status = 'active')
     ) then
    raise exception 'ai_agent_version_invalid_transition' using errcode = '23514';
  end if;

  return new;
end;
$$;

commit;
