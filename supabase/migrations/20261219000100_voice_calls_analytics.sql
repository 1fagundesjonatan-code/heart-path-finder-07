-- =====================================================================
-- 0100 (2026-12-19): ligações por voz do Guia (registro permanente + analytics)
-- Depende de: 20261127000100 (ai_agent_versions), is_staff/has_role (0100/0700),
-- set_updated_at.
--
--  * voice_calls: uma linha por ligação (ElevenLabs conversation_id). Quem
--    liga é identificado por nome + telefone (sem login), então é dado pessoal.
--  * voice_call_turns: métricas por resposta do Guia. NUNCA guarda texto.
--  * voice_call_transcripts: o conteúdo da conversa (dado sensível, ADR 0007),
--    em tabela própria, sem grant nem policy para nenhum papel de usuário:
--    só service_role (servidor de voz) e o dono do banco leem. Alimenta o
--    "Ver histórico" do app e a memória entre ligações.
--  * RPCs de leitura (ADR 0005): voice_daily_summary, voice_slow_turns,
--    voice_anomalies (sem conteúdo, sem telefone, sem nome) e
--    voice_recent_turns (com conteúdo, só service_role).
--
-- Acesso: ninguém de anon. Tabelas de métrica/ligação: leitura só admin
-- (telefone e nome são PII); escrita só service_role, por coluna. As RPCs de
-- analytics são SECURITY INVOKER: valem as mesmas regras das tabelas (admin via
-- RLS, service_role e o dono do banco por bypass); um papel sem acesso recebe
-- zero linhas, nunca dado a mais. Sem FK para crm_contacts: ver o ADR/doc
-- docs/agent/voice-analytics.md.
--
-- Idempotente: pode rodar de novo sem erro.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- voice_calls
-- ---------------------------------------------------------------------
create table if not exists public.voice_calls (
  id               uuid primary key default gen_random_uuid(),
  -- id da conversa no ElevenLabs; chave natural e de idempotência (upsert)
  conversation_id  text not null unique check (char_length(conversation_id) between 1 and 200),
  -- mesmo valor de VoiceCaller.key: só dígitos do telefone (10 a 15)
  caller_phone     text not null check (caller_phone ~ '^[0-9]{10,15}$'),
  first_name       text not null check (char_length(first_name) between 1 and 60),
  enneagram_type   smallint check (enneagram_type is null or enneagram_type between 1 and 9),
  -- versão do agente em uso; nula até a primeira resposta carregar a versão ativa
  agent_version_id bigint references public.ai_agent_versions (id) on delete set null,
  platform         text check (platform is null or platform in ('web', 'expo_go', 'ios', 'android')),
  started_at       timestamptz not null default now(),
  ended_at         timestamptz,
  -- completed: encerrada de forma natural; user_hangup: a pessoa desligou;
  -- dropped: conexão caiu; error: falha do servidor/modelo derrubou a ligação
  end_reason       text check (end_reason is null or end_reason in ('completed', 'user_hangup', 'dropped', 'error')),
  error_code       text check (error_code is null or char_length(error_code) <= 60),
  duration_seconds integer generated always as (
                     case when ended_at is not null
                          then round(extract(epoch from (ended_at - started_at)))::integer
                     end
                   ) stored,
  created_at       timestamptz not null default now(),
  constraint voice_calls_end_check check ((ended_at is null) = (end_reason is null)),
  constraint voice_calls_order_check check (ended_at is null or ended_at >= started_at)
);

create index if not exists voice_calls_started_idx
  on public.voice_calls (started_at desc);
create index if not exists voice_calls_phone_idx
  on public.voice_calls (caller_phone, started_at desc);
create index if not exists voice_calls_agent_version_idx
  on public.voice_calls (agent_version_id) where agent_version_id is not null;
create index if not exists voice_calls_bad_end_idx
  on public.voice_calls (started_at desc) where end_reason in ('dropped', 'error');

comment on table public.voice_calls is
  'Ligações por voz do Guia. Contém telefone e nome (PII); leitura só admin e service_role.';

alter table public.voice_calls enable row level security;

revoke all on table public.voice_calls from anon, authenticated, service_role;
grant select on table public.voice_calls to authenticated, service_role;
-- o servidor abre a ligação (ou grava já fechada, se preferir um insert só), depois
-- fecha e carimba a versão do agente
grant insert (conversation_id, caller_phone, first_name, enneagram_type, agent_version_id, platform,
              started_at, ended_at, end_reason, error_code)
  on table public.voice_calls to service_role;
grant update (agent_version_id, ended_at, end_reason, error_code)
  on table public.voice_calls to service_role;
-- exclusão LGPD do titular: apagar a ligação leva turnos e transcrição em cascata
grant delete on table public.voice_calls to service_role;

drop policy if exists voice_calls_select on public.voice_calls;
create policy voice_calls_select on public.voice_calls
  for select to authenticated
  using ((select public.has_role('admin')));

-- ---------------------------------------------------------------------
-- voice_call_turns: métricas por resposta do Guia (sem texto)
-- ---------------------------------------------------------------------
create table if not exists public.voice_call_turns (
  id                  bigint generated always as identity primary key,
  call_id             uuid not null references public.voice_calls (id) on delete cascade,
  -- ordem da resposta dentro da ligação, a partir de 0
  turn_index          integer not null check (turn_index >= 0),
  started_at          timestamptz not null,
  -- do início do turno até o primeiro trecho de texto; nulo se nada foi dito (erro/interrupção cedo)
  first_text_ms       integer check (first_text_ms is null or first_text_ms >= 0),
  total_ms            integer check (total_ms is null or total_ms >= 0),
  steps               smallint check (steps is null or steps >= 0),
  used_knowledge_tool boolean not null default false,
  knowledge_calls     smallint not null default 0 check (knowledge_calls >= 0),
  knowledge_ms        integer not null default 0 check (knowledge_ms >= 0),
  -- a pessoa falou por cima e este turno foi cancelado
  interrupted         boolean not null default false,
  error_code          text check (error_code is null or char_length(error_code) <= 60),
  model               text check (model is null or char_length(model) <= 100),
  created_at          timestamptz not null default now(),
  constraint voice_call_turns_unique unique (call_id, turn_index),
  constraint voice_call_turns_knowledge_check check (used_knowledge_tool = (knowledge_calls > 0))
);

-- o unique (call_id, turn_index) já indexa a FK call_id
create index if not exists voice_call_turns_started_idx
  on public.voice_call_turns (started_at desc);
create index if not exists voice_call_turns_first_text_idx
  on public.voice_call_turns (first_text_ms);
create index if not exists voice_call_turns_error_idx
  on public.voice_call_turns (started_at desc) where error_code is not null;

comment on table public.voice_call_turns is
  'Métricas por resposta do Guia. Sem conteúdo de conversa (ADR 0007); append-only para service_role.';

alter table public.voice_call_turns enable row level security;

revoke all on table public.voice_call_turns from anon, authenticated, service_role;
grant select on table public.voice_call_turns to authenticated, service_role;
-- append-only: sem update nem delete (a exclusão vem em cascata de voice_calls)
grant insert (call_id, turn_index, started_at, first_text_ms, total_ms, steps, used_knowledge_tool,
              knowledge_calls, knowledge_ms, interrupted, error_code, model)
  on table public.voice_call_turns to service_role;

drop policy if exists voice_call_turns_select on public.voice_call_turns;
create policy voice_call_turns_select on public.voice_call_turns
  for select to authenticated
  using ((select public.has_role('admin')));

-- ---------------------------------------------------------------------
-- voice_call_transcripts: conteúdo (dado sensível, ADR 0007)
-- ---------------------------------------------------------------------
create table if not exists public.voice_call_transcripts (
  call_id    uuid primary key references public.voice_calls (id) on delete cascade,
  -- [{"role": "user" | "assistant", "content": "..."}] em ordem; o app valida com zod
  turns      jsonb not null default '[]'::jsonb
               check (jsonb_typeof(turns) = 'array' and jsonb_array_length(turns) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.voice_call_transcripts is
  'Transcrição das ligações (dado sensível, ADR 0007). Sem grant para anon/authenticated: só service_role e dono do banco.';

drop trigger if exists voice_call_transcripts_set_updated_at on public.voice_call_transcripts;
create trigger voice_call_transcripts_set_updated_at
  before update on public.voice_call_transcripts
  for each row execute function public.set_updated_at();

-- RLS ligado e nenhuma policy: o que não é service_role/dono do banco não lê
alter table public.voice_call_transcripts enable row level security;

revoke all on table public.voice_call_transcripts from anon, authenticated, service_role;
grant select, insert on table public.voice_call_transcripts to service_role;
grant update (turns) on table public.voice_call_transcripts to service_role;

-- ---------------------------------------------------------------------
-- RPC: memória entre ligações e "Ver histórico" (devolve conteúdo)
-- Os últimos p_limit turnos do telefone, em ordem cronológica. Cada ligação
-- com turnos contribui com pelo menos 1, então p_limit ligações bastam.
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
-- RPC: resumo diário (fuso America/Sao_Paulo; sem conteúdo)
-- pct_dropped/pct_error: sobre todas as ligações do dia (as abertas contam no denominador)
-- ---------------------------------------------------------------------
create or replace function public.voice_daily_summary(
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
  pct_turns_with_knowledge numeric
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
           round(100.0 * count(*) filter (where t.used_knowledge_tool) / count(*), 1) as knowledge
      from public.voice_call_turns t
     where t.started_at >= p_from and t.started_at < p_to
     group by 1
  )
  select coalesce(c.d, t.d),
         coalesce(c.n_calls, 0),
         c.avg_dur, c.p50_dur, c.p90_dur, c.dropped, c.errored,
         coalesce(t.n_turns, 0),
         t.p50_ft, t.p90_ft, t.p99_ft, t.knowledge
    from call_days c
    full join turn_days t on t.d = c.d
   order by 1 desc;
$$;

revoke all on function public.voice_daily_summary(timestamptz, timestamptz) from public, anon;
grant execute on function public.voice_daily_summary(timestamptz, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- RPC: turnos lentos (first_text_ms acima do limiar; sem conteúdo)
-- ---------------------------------------------------------------------
create or replace function public.voice_slow_turns(
  p_from         timestamptz default now() - interval '7 days',
  p_to           timestamptz default now(),
  p_threshold_ms integer     default 3000,
  p_limit        integer     default 200
)
returns table (
  turn_id             bigint,
  call_id             uuid,
  conversation_id     text,
  turn_index          integer,
  started_at          timestamptz,
  first_text_ms       integer,
  total_ms            integer,
  steps               smallint,
  used_knowledge_tool boolean,
  knowledge_calls     smallint,
  knowledge_ms        integer,
  model               text,
  agent_version_id    bigint
)
language sql
stable
set search_path = ''
as $$
  select t.id, t.call_id, c.conversation_id, t.turn_index, t.started_at, t.first_text_ms,
         t.total_ms, t.steps, t.used_knowledge_tool, t.knowledge_calls, t.knowledge_ms,
         t.model, c.agent_version_id
    from public.voice_call_turns t
    join public.voice_calls c on c.id = t.call_id
   where t.started_at >= p_from and t.started_at < p_to
     and t.first_text_ms > p_threshold_ms
   order by t.first_text_ms desc
   limit least(greatest(p_limit, 1), 1000);
$$;

revoke all on function public.voice_slow_turns(timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.voice_slow_turns(timestamptz, timestamptz, integer, integer)
  to authenticated, service_role;

-- ---------------------------------------------------------------------
-- RPC: anomalias (uma linha por ocorrência; sem conteúdo, telefone ou nome)
--   call_dropped     ligação encerrada como 'dropped'
--   call_error       ligação encerrada como 'error'
--   call_no_turns    ligação fechada sem nenhuma resposta do Guia
--   call_never_closed ligação aberta há mais de 2 h (servidor caiu antes de fechar)
--   turn_error       turno com error_code
--   day_slow_p90     dia com p90 de first_text_ms acima do limiar (mínimo de turnos)
-- ---------------------------------------------------------------------
create or replace function public.voice_anomalies(
  p_from               timestamptz default now() - interval '7 days',
  p_to                 timestamptz default now(),
  p_threshold_ms       integer     default 3000,
  p_min_turns_per_day  integer     default 5,
  p_limit              integer     default 500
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
  error_code      text
)
language sql
stable
set search_path = ''
as $$
  with found as (
    select 'call_dropped'::text as kind, c.started_at as occurred_at, c.id as call_id,
           c.conversation_id, null::integer as turn_index, c.duration_seconds as duration_s,
           null::integer as first_text_ms, c.error_code
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to and c.end_reason = 'dropped'
    union all
    select 'call_error', c.started_at, c.id, c.conversation_id, null, c.duration_seconds, null, c.error_code
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to and c.end_reason = 'error'
    union all
    select 'call_no_turns', c.started_at, c.id, c.conversation_id, null, c.duration_seconds, null, c.error_code
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to
       and c.ended_at is not null
       and not exists (select 1 from public.voice_call_turns t where t.call_id = c.id)
    union all
    select 'call_never_closed', c.started_at, c.id, c.conversation_id, null, null, null, c.error_code
      from public.voice_calls c
     where c.started_at >= p_from and c.started_at < p_to
       and c.ended_at is null and c.started_at < now() - interval '2 hours'
    union all
    select 'turn_error', t.started_at, t.call_id, c.conversation_id, t.turn_index, null,
           t.first_text_ms, t.error_code
      from public.voice_call_turns t
      join public.voice_calls c on c.id = t.call_id
     where t.started_at >= p_from and t.started_at < p_to and t.error_code is not null
    union all
    select 'day_slow_p90', (d.day::timestamp at time zone 'America/Sao_Paulo'), null, null, null, null,
           d.p90_ft, null
      from (
        select (t.started_at at time zone 'America/Sao_Paulo')::date as day,
               round((percentile_cont(0.9) within group (order by t.first_text_ms))::numeric, 0)::integer as p90_ft
          from public.voice_call_turns t
         where t.started_at >= p_from and t.started_at < p_to and t.first_text_ms is not null
         group by 1
        having count(*) >= p_min_turns_per_day
      ) d
     where d.p90_ft > p_threshold_ms
  )
  select f.kind, f.occurred_at, (f.occurred_at at time zone 'America/Sao_Paulo')::date,
         f.call_id, f.conversation_id, f.turn_index, f.duration_s, f.first_text_ms, f.error_code
    from found f
   order by f.occurred_at desc, f.kind
   limit least(greatest(p_limit, 1), 2000);
$$;

revoke all on function public.voice_anomalies(timestamptz, timestamptz, integer, integer, integer) from public, anon;
grant execute on function public.voice_anomalies(timestamptz, timestamptz, integer, integer, integer)
  to authenticated, service_role;

commit;
