-- =====================================================================
-- 0200 (2026-12-19): resultado do Eneagrama de quem liga (servidor de voz)
-- Depende de: 20261124000200 (crm_contacts), 20261124000300 (assessments,
-- assessment_results, consents, has_active_consent).
--
--  * phone_match_key(text): chave de comparação de telefone (só dígitos,
--    sem 55, sem o 9o dígito de celular antigo). Imutável, usada em índice.
--  * voice_caller_assessment(p_phone): RPC só service_role. Acha os contatos
--    cujo telefone casa com o de quem liga e devolve, no máximo, 1 linha: o
--    resultado concluído mais recente do Eneagrama desses contatos.
--
-- service_role NÃO ganha grant em crm_contacts (nem em nada novo): a RPC é
-- SECURITY DEFINER e devolve só o mínimo.
--
-- Consentimento (ADR 0007): o tipo vai para o prompt do Guia (IA), então a
-- RPC exige consentimento vigente 'ai_memory' do contato. 'enneagram_profile_share'
-- é "compartilhar com a equipe" e não se aplica aqui.
--
-- Regra do telefone (BR, ver doc docs/agent/voice-analytics.md):
--   1. só dígitos; remove zeros à esquerda (00 internacional, 0 de tronco);
--   2. com 12 ou 13 dígitos começando em 55, remove o 55;
--   3. celular antigo: DDD + 9 + [6-9] + 7 dígitos (11 dígitos) vira
--      DDD + 8 dígitos (remove o 9o dígito), para casar "48991234567" com
--      "4891234567". Só quando o dígito depois do 9 é 6-9 (faixa dos números
--      que existiam com 8 dígitos); fixos (2-5) não são dobrados;
--   4. menos de 10 dígitos no fim => sem chave (nunca casa).
--
-- Idempotente: pode rodar de novo sem erro.
-- =====================================================================

begin;

create or replace function public.phone_match_key(p_phone text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
           when length(n.nat) < 10 then null
           when n.nat ~ '^[1-9][1-9]9[6-9][0-9]{7}$' then substr(n.nat, 1, 2) || substr(n.nat, 4)
           else n.nat
         end
    from (
      select case
               when length(x.d) in (12, 13) and x.d like '55%' then substr(x.d, 3)
               else x.d
             end as nat
        from (
          select regexp_replace(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '^0+', '') as d
        ) x
    ) n;
$$;

-- Execute fica aberto de propósito: o índice por expressão abaixo chama a função
-- com o privilégio de quem grava em crm_contacts (staff/authenticated). É função
-- pura sobre texto, sem acesso a tabela: não expõe nada.

-- Tabela pequena e a migration roda em transação: CREATE INDEX comum (lock
-- curto). CONCURRENTLY não roda dentro de transação.
create index if not exists crm_contacts_phone_match_key_idx
  on public.crm_contacts (public.phone_match_key(phone))
  where phone is not null;

create or replace function public.voice_caller_assessment(p_phone text)
returns table (
  primary_type       smallint,
  scores             jsonb,
  wing               smallint,
  completed_at       timestamptz,
  scoring_version    text,
  contact_first_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  with k as (
    select public.phone_match_key(p_phone) as key
  ),
  caller as (
    select c.id, c.user_id, c.full_name
      from public.crm_contacts c
      cross join k
     where k.key is not null
       and c.phone is not null
       and public.phone_match_key(c.phone) = k.key
       and public.has_active_consent(c.id, 'ai_memory')
  ),
  cand as (
    select a.id, a.completed_at, cl.full_name
      from caller cl
      join public.assessments a on a.contact_id = cl.id
     where a.status = 'completed' and a.instrument like 'enneagram\_%'
    union all
    select a.id, a.completed_at, cl.full_name
      from caller cl
      join public.assessments a on a.user_id = cl.user_id
     where a.status = 'completed' and a.instrument like 'enneagram\_%'
  ),
  latest as (
    select x.completed_at, x.full_name, r.primary_type as raw_type, r.scores, r.scoring_version
      from cand x
      join public.assessment_results r on r.assessment_id = x.id
     order by x.completed_at desc, x.id desc
     limit 1
  )
  select t.t,
         l.scores,
         case
           when t.t is null or w.lo_s is null or w.hi_s is null or w.lo_s = w.hi_s then null
           when w.lo_s > w.hi_s then w.lo
           else w.hi
         end::smallint,
         l.completed_at,
         l.scoring_version,
         nullif(split_part(btrim(coalesce(l.full_name, '')), ' ', 1), '')
    from latest l
   cross join lateral (
     select case when l.raw_type ~ '^[1-9]$' then l.raw_type::smallint end as t
   ) t
   cross join lateral (
     select ((t.t + 7) % 9) + 1 as lo,
            (t.t % 9) + 1       as hi,
            case when jsonb_typeof(l.scores -> (((t.t + 7) % 9) + 1)::text) = 'number'
                 then (l.scores ->> (((t.t + 7) % 9) + 1)::text)::numeric end as lo_s,
            case when jsonb_typeof(l.scores -> ((t.t % 9) + 1)::text) = 'number'
                 then (l.scores ->> ((t.t % 9) + 1)::text)::numeric end as hi_s
   ) w;
$$;

revoke all on function public.voice_caller_assessment(text) from public, anon, authenticated;
grant execute on function public.voice_caller_assessment(text) to service_role;

comment on function public.voice_caller_assessment(text) is
  'Resultado concluído mais recente do Eneagrama do telefone (só service_role). Exige consentimento ai_memory.';

commit;
