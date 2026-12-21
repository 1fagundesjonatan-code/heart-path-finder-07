-- =====================================================================
-- 20261221000100: consentimento, retenção, tentativas de ligação e marcadores de turno
-- Depende de: 20261219000100 (voice_calls, voice_call_turns, voice_call_transcripts, RPCs).
-- Fecha os defeitos D-06 e D-07 de docs/agent/voice-launch-checklist.md.
--
--  1. D-06 consentimento: voice_calls.transcript_consent/consent_version. Sem
--     consentimento a transcrição não é gravada (trigger no banco) e
--     voice_recent_turns não devolve a ligação. Revogar o consentimento apaga
--     a transcrição.
--  2. D-06 retenção: voice_purge_expired(p_retention_days) apaga transcrições
--     e anonimiza telefone/nome (e o hash do telefone das tentativas) depois
--     do prazo, mantendo as métricas. Prazo padrão de 180 dias é PROVISÓRIO,
--     até o jurídico validar (ADR 0007, item 6). Agenda diária com pg_cron
--     só se a extensão já estiver instalada; esta migration NÃO a habilita.
--  3. D-07 voice_call_attempts: tentativas de ligação que podem nunca virar
--     voice_calls (429, drenagem, pausa, erro do token...). Append-only, sem
--     conteúdo, telefone só como HMAC. Entra em voice_daily_summary e
--     voice_anomalies.
--  4. Marcadores de turno: filler, retried e recovered saem de error_code
--     (que só carrega erro de verdade) e ganham colunas próprias.
--
-- voice_daily_summary e voice_anomalies ganham colunas de retorno no fim e
-- (a segunda) parâmetros com default no fim: chamadas atuais seguem válidas.
-- Como o tipo de retorno muda, as duas são recriadas (drop + create).
--
-- Idempotente: pode rodar de novo sem erro.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. voice_calls: consentimento e anonimização
-- ---------------------------------------------------------------------
alter table public.voice_calls
  add column if not exists transcript_consent boolean not null default false,
  add column if not exists consent_version    text,
  add column if not exists anonymized_at      timestamptz;

-- telefone e nome passam a poder ser nulos, mas só em ligação anonimizada
alter table public.voice_calls
  alter column caller_phone drop not null,
  alter column first_name   drop not null;

alter table public.voice_calls drop constraint if exists voice_calls_consent_version_check;
alter table public.voice_calls add constraint voice_calls_consent_version_check
  check (consent_version is null or char_length(consent_version) between 1 and 40);

-- consentir sem registrar a versão do texto aceito não vale
alter table public.voice_calls drop constraint if exists voice_calls_consent_has_version_check;
alter table public.voice_calls add constraint voice_calls_consent_has_version_check
  check (not transcript_consent or consent_version is not null);

alter table public.voice_calls drop constraint if exists voice_calls_identity_check;
alter table public.voice_calls add constraint voice_calls_identity_check
  check (
    (anonymized_at is null     and caller_phone is not null and first_name is not null)
    or
    (anonymized_at is not null and caller_phone is null     and first_name is null)
  );

comment on column public.voice_calls.transcript_consent is
  'A pessoa aceitou a gravação da transcrição (tela de aceite do app). false: nada de texto é gravado (ADR 0007).';
comment on column public.voice_calls.consent_version is
  'Versão do texto de aceite apresentado (ex.: "2026-12-21"). Obrigatória quando transcript_consent = true.';
comment on column public.voice_calls.anonymized_at is
  'Quando telefone e nome foram apagados pela retenção (voice_purge_expired). As métricas permanecem.';

-- o servidor grava o consentimento ao abrir a ligação (upsert por conversation_id pode atualizá-lo)
grant insert (transcript_consent, consent_version) on table public.voice_calls to service_role;
grant update (transcript_consent, consent_version) on table public.voice_calls to service_role;

-- ---------------------------------------------------------------------
-- 1b. Sem consentimento, sem transcrição (garantia no banco)
-- Trigger, não CHECK: a regra olha outra tabela (voice_calls), e CHECK não
-- enxerga outras linhas. SECURITY DEFINER porque service_role não tem
-- privilégio de lock em voice_calls; FOR SHARE segura a linha contra uma
-- revogação concorrente até o fim da transação.
-- ---------------------------------------------------------------------
create or replace function public.voice_transcript_requires_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1
     from public.voice_calls c
    where c.id = new.call_id and c.transcript_consent
      for share;
  if not found then
    raise exception 'transcricao exige consentimento da ligacao (call_id %)', new.call_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.voice_transcript_requires_consent() from public, anon, authenticated, service_role;

drop trigger if exists voice_call_transcripts_require_consent on public.voice_call_transcripts;
create trigger voice_call_transcripts_require_consent
  before insert or update of call_id, turns on public.voice_call_transcripts
  for each row execute function public.voice_transcript_requires_consent();

-- revogar o consentimento (true -> false) apaga a transcrição já gravada
create or replace function public.voice_calls_consent_revoked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.voice_call_transcripts where call_id = new.id;
  return null;
end;
$$;

revoke all on function public.voice_calls_consent_revoked() from public, anon, authenticated, service_role;

drop trigger if exists voice_calls_consent_revoked on public.voice_calls;
create trigger voice_calls_consent_revoked
  after update of transcript_consent on public.voice_calls
  for each row
  when (old.transcript_consent and not new.transcript_consent)
  execute function public.voice_calls_consent_revoked();

-- ---------------------------------------------------------------------
-- 1c. voice_recent_turns: só ligações com consentimento
-- (mesma assinatura; transcrições antigas sem consentimento ficam ocultas)
-- ---------------------------------------------------------------------
create or replace function public.voice_recent_turns(
  p_phone                 text,
  p_limit                 integer default 40,
  p_exclude_conversation  text    default null
)
returns table (role text, content text)
language sql
stable
set search_path = ''
as $$
  with recent_calls as (
    select c.id, c.started_at, tr.turns
      from public.voice_calls c
      join public.voice_call_transcripts tr on tr.call_id = c.id
     where c.caller_phone = p_phone
       and c.transcript_consent
       and (p_exclude_conversation is null or c.conversation_id <> p_exclude_conversation)
       and jsonb_array_length(tr.turns) > 0
     order by c.started_at desc
     limit least(greatest(p_limit, 1), 200)
  ),
  picked as (
    select e.elem ->> 'role' as role, e.elem ->> 'content' as content, r.started_at, e.ord
      from recent_calls r
     cross join lateral jsonb_array_elements(r.turns) with ordinality as e (elem, ord)
     order by r.started_at desc, e.ord desc
     limit least(greatest(p_limit, 1), 200)
  )
  select p.role, p.content from picked p order by p.started_at, p.ord;
$$;

revoke all on function public.voice_recent_turns(text, integer, text) from public, anon, authenticated;
grant execute on function public.voice_recent_turns(text, integer, text) to service_role;

-- ---------------------------------------------------------------------
-- 3. voice_call_attempts: tentativas sem conteúdo (D-07)
-- Uma linha por tentativa de ligação vista pelo servidor, tenha virado
-- voice_calls ou não. Sem FK para voice_calls (a maioria nunca vira ligação).
-- phone_hash: HMAC-SHA256 em hex (64 caracteres), calculado no servidor com
-- uma chave secreta que NÃO fica no banco. SHA-256 puro (mesmo com sal
-- público ou por linha) não protege: o espaço de telefones brasileiros é
-- pequeno e qualquer um enumera. Com chave só do servidor, quem lê o banco
-- não reverte o hash, e o mesmo telefone continua gerando o mesmo valor, o
-- que permite ver "a mesma pessoa falhando 5 vezes". Segue sendo dado pessoal
-- pseudonimizado (LGPD): vai a null na retenção. Trocar a chave quebra a
-- ligação entre períodos, o que é aceitável.
-- ---------------------------------------------------------------------
create table if not exists public.voice_call_attempts (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  platform        text check (platform is null or platform in ('web', 'expo_go', 'ios', 'android')),
  -- session_created: POST /session devolveu token; rate_limited: 429; draining: 503 de drenagem;
  -- paused: novas ligações pausadas; token_error: o ElevenLabs falhou ao gerar o token;
  -- invalid_request: corpo inválido; bind_not_found: /bind sem sessão pendente (servidor reiniciou ou expirou)
  outcome         text not null check (outcome in (
                    'session_created', 'rate_limited', 'draining', 'paused',
                    'token_error', 'invalid_request', 'bind_not_found')),
  error_code      text check (error_code is null or char_length(error_code) <= 60),
  conversation_id text check (conversation_id is null or char_length(conversation_id) between 1 and 200),
  phone_hash      text check (phone_hash is null or phone_hash ~ '^[0-9a-f]{64}$')
);

create index if not exists voice_call_attempts_created_idx
  on public.voice_call_attempts (created_at desc);
create index if not exists voice_call_attempts_failed_idx
  on public.voice_call_attempts (created_at desc) where outcome <> 'session_created';

comment on table public.voice_call_attempts is
  'Tentativas de ligação (inclui as que nunca viram voice_calls). Append-only, sem conteúdo; phone_hash é HMAC com chave só do servidor.';

alter table public.voice_call_attempts enable row level security;

revoke all on table public.voice_call_attempts from anon, authenticated, service_role;
grant select on table public.voice_call_attempts to authenticated, service_role;
-- append-only: sem update nem delete (a retenção anula phone_hash por voice_purge_expired)
grant insert (platform, outcome, error_code, conversation_id, phone_hash)
  on table public.voice_call_attempts to service_role;

drop policy if exists voice_call_attempts_select on public.voice_call_attempts;
create policy voice_call_attempts_select on public.voice_call_attempts
  for select to authenticated
  using ((select public.has_role('admin')));

-- ---------------------------------------------------------------------
-- 4. voice_call_turns: marcadores próprios (saem de error_code)
-- error_code passa a carregar só erro de verdade. recovered é falha de verdade
-- (a pessoa ouviu a frase de recuperação); filler e retried são degradação.
-- ---------------------------------------------------------------------
alter table public.voice_call_turns
  add column if not exists filler    boolean not null default false,
  add column if not exists retried   boolean not null default false,
  add column if not exists recovered text;

alter table public.voice_call_turns drop constraint if exists voice_call_turns_recovered_check;
alter table public.voice_call_turns add constraint voice_call_turns_recovered_check
  check (recovered is null or recovered in ('timeout', 'model_error'));

create index if not exists voice_call_turns_recovered_idx
  on public.voice_call_turns (started_at desc) where recovered is not null;

comment on column public.voice_call_turns.filler is
  'O Guia falou a frase de espera (turno lento, mas respondido). Não é erro.';
comment on column public.voice_call_turns.retried is
  'A primeira chamada ao modelo falhou e a segunda respondeu. Não é erro.';
comment on column public.voice_call_turns.recovered is
  'timeout | model_error: o Guia falou a frase de recuperação em vez da resposta. É falha de verdade.';

grant insert (filler, retried, recovered) on table public.voice_call_turns to service_role;

-- ---------------------------------------------------------------------
-- RPC: resumo diário. Mesmos argumentos; colunas novas no fim:
--   pct_turns_error     turnos com error_code ou recovered (erro de verdade)
--   pct_turns_recovered turnos que terminaram na frase de recuperação
--   pct_turns_filler    turnos com frase de espera
--   attempts            tentativas de abrir sessão (exclui bind_not_found)
--   pct_attempt_success session_created / attempts
--   bind_not_found      /bind sem sessão pendente (contado à parte)
-- pct_error continua sendo o % de LIGAÇÕES encerradas com end_reason = 'error'.
-- ---------------------------------------------------------------------
drop function if exists public.voice_daily_summary(timestamptz, timestamptz);

create function public.voice_daily_summary(
  p_from timestamptz default now() - interval '7 days',
  p_to   timestamptz default now()
)
returns table (
  day                      date,
  calls                    bigint,
  avg_duration_s           numeric,
  duration_p50_s           numeric,
  duration_p90_s           numeric,
  pct_dropped              numeric,
  pct_error                numeric,
  turns                    bigint,
  first_text_p50_ms        numeric,
  first_text_p90_ms        numeric,
  first_text_p99_ms        numeric,
  pct_turns_with_knowledge numeric,
  pct_turns_error          numeric,
  pct_turns_recovered      numeric,
  pct_turns_filler         numeric,
  attempts                 bigint,
  pct_attempt_success      numeric,
  bind_not_found           bigint
)
language sql
stable
set search_path = ''
as $$
  with call_days as (
    select (c.started_at at time zone 'America/Sao_Paulo')::date as d,
           count(*) as n_calls,
           round(avg(c.duration_seconds), 1) as avg_dur,
           round((percentile_cont(0.5) within group (order by c.duration_seconds))::numeric, 1) as p50_dur,
           round((percentile_cont(0.9) within group (order by c.duration_seconds))::numeric, 1) as p90_dur,
           round(100.0 * count(*) filter (where c.end_reason = 'dropped') / count(*), 1) as dropped,
           round(100.0 * count(*) filter (where c.end_reason = 'error') / count(*), 1) as errored
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to
     group by 1
  ),
  turn_days as (
    select (t.started_at at time zone 'America/Sao_Paulo')::date as d,
           count(*) as n_turns,
           round((percentile_cont(0.5) within group (order by t.first_text_ms))::numeric, 0) as p50_ft,
           round((percentile_cont(0.9) within group (order by t.first_text_ms))::numeric, 0) as p90_ft,
           round((percentile_cont(0.99) within group (order by t.first_text_ms))::numeric, 0) as p99_ft,
           round(100.0 * count(*) filter (where t.used_knowledge_tool) / count(*), 1) as knowledge,
           round(100.0 * count(*) filter (where t.error_code is not null or t.recovered is not null) / count(*), 1) as turn_err,
           round(100.0 * count(*) filter (where t.recovered is not null) / count(*), 1) as turn_rec,
           round(100.0 * count(*) filter (where t.filler) / count(*), 1) as turn_fill
      from public.voice_call_turns t
     where t.started_at >= p_from and t.started_at < p_to
     group by 1
  ),
  attempt_days as (
    select (a.created_at at time zone 'America/Sao_Paulo')::date as d,
           count(*) filter (where a.outcome <> 'bind_not_found') as n_attempts,
           round(100.0 * count(*) filter (where a.outcome = 'session_created')
                 / nullif(count(*) filter (where a.outcome <> 'bind_not_found'), 0), 1) as success,
           count(*) filter (where a.outcome = 'bind_not_found') as n_bind_missing
      from public.voice_call_attempts a
     where a.created_at >= p_from and a.created_at < p_to
     group by 1
  )
  select coalesce(c.d, t.d, a.d),
         coalesce(c.n_calls, 0),
         c.avg_dur, c.p50_dur, c.p90_dur, c.dropped, c.errored,
         coalesce(t.n_turns, 0),
         t.p50_ft, t.p90_ft, t.p99_ft, t.knowledge,
         t.turn_err, t.turn_rec, t.turn_fill,
         coalesce(a.n_attempts, 0), a.success, coalesce(a.n_bind_missing, 0)
    from call_days c
    full join turn_days t on t.d = c.d
    full join attempt_days a on a.d = coalesce(c.d, t.d)
   order by 1 desc;
$$;

revoke all on function public.voice_daily_summary(timestamptz, timestamptz) from public, anon;
grant execute on function public.voice_daily_summary(timestamptz, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- RPC: anomalias. Os 5 argumentos antigos seguem iguais e na mesma ordem;
-- os 2 novos têm default e ficam no fim. Colunas novas no fim: outcome,
-- platform, rate_pct. Tipos novos de kind:
--   attempt_failed        tentativa que não virou sessão (outcome <> session_created)
--   day_attempts_failing  dia com taxa de falha das tentativas acima de
--                         p_attempt_failure_pct e ao menos p_min_attempts_per_day
--                         tentativas (a taxa vem em rate_pct; bind_not_found fica de fora)
-- turn_error agora é error_code OU recovered (filler e retried não contam);
-- quando só há recovered, error_code vem como 'timeout_recovered' ou 'model_error_recovered'.
-- ---------------------------------------------------------------------
drop function if exists public.voice_anomalies(timestamptz, timestamptz, integer, integer, integer);
drop function if exists public.voice_anomalies(timestamptz, timestamptz, integer, integer, integer, numeric, integer);

create function public.voice_anomalies(
  p_from                 timestamptz default now() - interval '7 days',
  p_to                   timestamptz default now(),
  p_threshold_ms         integer     default 3000,
  p_min_turns_per_day    integer     default 5,
  p_limit                integer     default 500,
  p_attempt_failure_pct  numeric     default 20,
  p_min_attempts_per_day integer     default 10
)
returns table (
  kind            text,
  occurred_at     timestamptz,
  day             date,
  call_id         uuid,
  conversation_id text,
  turn_index      integer,
  duration_s      integer,
  first_text_ms   integer,
  error_code      text,
  outcome         text,
  platform        text,
  rate_pct        numeric
)
language sql
stable
set search_path = ''
as $$
  with found as (
    select 'call_dropped'::text as kind, c.started_at as occurred_at, c.id as call_id,
           c.conversation_id, null::integer as turn_index, c.duration_seconds as duration_s,
           null::integer as first_text_ms, c.error_code,
           null::text as outcome, c.platform, null::numeric as rate_pct
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to and c.end_reason = 'dropped'
    union all
    select 'call_error', c.started_at, c.id, c.conversation_id, null, c.duration_seconds, null, c.error_code,
           null, c.platform, null
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to and c.end_reason = 'error'
    union all
    select 'call_no_turns', c.started_at, c.id, c.conversation_id, null, c.duration_seconds, null, c.error_code,
           null, c.platform, null
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to
       and c.ended_at is not null
       and not exists (select 1 from public.voice_call_turns t where t.call_id = c.id)
    union all
    select 'call_never_closed', c.started_at, c.id, c.conversation_id, null, null, null, c.error_code,
           null, c.platform, null
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to
       and c.ended_at is null and c.started_at < now() - interval '2 hours'
    union all
    select 'turn_error', t.started_at, t.call_id, c.conversation_id, t.turn_index, null,
           t.first_text_ms, coalesce(t.error_code, t.recovered || '_recovered'),
           null, c.platform, null
      from public.voice_call_turns t
      join public.voice_calls c on c.id = t.call_id
     where t.started_at >= p_from and t.started_at < p_to
       and (t.error_code is not null or t.recovered is not null)
    union all
    select 'day_slow_p90', (d.day::timestamp at time zone 'America/Sao_Paulo'), null, null, null, null,
           d.p90_ft, null, null, null, null
      from (
        select (t.started_at at time zone 'America/Sao_Paulo')::date as day,
               round((percentile_cont(0.9) within group (order by t.first_text_ms))::numeric, 0)::integer as p90_ft
          from public.voice_call_turns t
         where t.started_at >= p_from and t.started_at < p_to and t.first_text_ms is not null
         group by 1
        having count(*) >= p_min_turns_per_day
      ) d
     where d.p90_ft > p_threshold_ms
    union all
    select 'attempt_failed', a.created_at, null, a.conversation_id, null, null, null, a.error_code,
           a.outcome, a.platform, null
      from public.voice_call_attempts a
     where a.created_at >= p_from and a.created_at < p_to and a.outcome <> 'session_created'
    union all
    select 'day_attempts_failing', (f.day::timestamp at time zone 'America/Sao_Paulo'), null, null, null, null,
           null, null, null, null, f.fail_pct
      from (
        select (a.created_at at time zone 'America/Sao_Paulo')::date as day,
               round(100.0 * count(*) filter (where a.outcome <> 'session_created') / count(*), 1) as fail_pct
          from public.voice_call_attempts a
         where a.created_at >= p_from and a.created_at < p_to and a.outcome <> 'bind_not_found'
         group by 1
        having count(*) >= p_min_attempts_per_day
      ) f
     where f.fail_pct > p_attempt_failure_pct
  )
  select f.kind, f.occurred_at, (f.occurred_at at time zone 'America/Sao_Paulo')::date,
         f.call_id, f.conversation_id, f.turn_index, f.duration_s, f.first_text_ms, f.error_code,
         f.outcome, f.platform, f.rate_pct
    from found f
   order by f.occurred_at desc, f.kind
   limit least(greatest(p_limit, 1), 2000);
$$;

revoke all on function public.voice_anomalies(timestamptz, timestamptz, integer, integer, integer, numeric, integer)
  from public, anon;
grant execute on function public.voice_anomalies(timestamptz, timestamptz, integer, integer, integer, numeric, integer)
  to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. Retenção (D-06). SECURITY DEFINER: precisa apagar transcrições e anular
-- telefone/nome, o que service_role não pode por grant. Só service_role (e o
-- dono do banco, via pg_cron) executa. Piso de 7 dias contra um argumento
-- errado apagar tudo. O prazo é medido por voice_calls.started_at.
-- ---------------------------------------------------------------------
create or replace function public.voice_purge_expired(p_retention_days integer default 180)
returns table (transcripts_deleted bigint, calls_anonymized bigint, attempts_anonymized bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cutoff     timestamptz;
  v_transcripts bigint;
  v_calls       bigint;
  v_attempts    bigint;
begin
  if p_retention_days is null or p_retention_days < 7 then
    raise exception 'p_retention_days deve ser >= 7 (recebido %)', p_retention_days
      using errcode = '22023';
  end if;
  v_cutoff := now() - make_interval(days => p_retention_days);

  delete from public.voice_call_transcripts tr
   using public.voice_calls c
   where c.id = tr.call_id and c.started_at < v_cutoff;
  get diagnostics v_transcripts = row_count;

  update public.voice_calls
     set caller_phone = null, first_name = null, anonymized_at = now()
   where started_at < v_cutoff and anonymized_at is null;
  get diagnostics v_calls = row_count;

  update public.voice_call_attempts
     set phone_hash = null
   where created_at < v_cutoff and phone_hash is not null;
  get diagnostics v_attempts = row_count;

  return query select v_transcripts, v_calls, v_attempts;
end;
$$;

comment on function public.voice_purge_expired(integer) is
  'Retenção das ligações de voz: apaga transcrições e anonimiza telefone/nome/hash depois de p_retention_days. Padrão de 180 dias PROVISÓRIO (validar com o jurídico).';

revoke all on function public.voice_purge_expired(integer) from public, anon, authenticated;
grant execute on function public.voice_purge_expired(integer) to service_role;

-- Agenda diária (03:15 em São Paulo = 06:15 UTC, o fuso do pg_cron). Só se a
-- extensão já estiver instalada: habilitar pg_cron é decisão do dono do projeto.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'voice_purge_expired';
    perform cron.schedule('voice_purge_expired', '15 6 * * *', 'select public.voice_purge_expired()');
  else
    raise notice 'pg_cron nao instalado: voice_purge_expired NAO esta agendada (ver docs/agent/voice-analytics.md)';
  end if;
end $$;

commit;
