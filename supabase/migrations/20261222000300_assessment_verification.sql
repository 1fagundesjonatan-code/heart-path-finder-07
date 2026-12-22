-- =====================================================================
-- 20261222000300: consentimento e avaliação só valem depois de verificados
-- (fecha C1 e C2 do review do cartão; M3 e M4 vêm junto)
-- Depende de: 20261222000100 e 20261222000200 (RPC, attempt_ref), 20261124000300
-- (consents, events, track_event), 20261219000200 (phone_match_key,
-- voice_caller_assessment).
-- Plano: docs/agent/assessment-persistence-plan.md (seção 5.3.1). ADR 0007.
--
-- Problema (fase 0a não tem prova de posse): quem soubesse o e-mail de outra
-- pessoa gravava no contato dela ai_memory/marketing com granted = true, o que
-- liberava voice_caller_assessment na ligação da vítima, e vinculava a
-- avaliação ao user_id dela. E 10 envios com o e-mail da vítima a bloqueavam
-- por 24 h.
--
--  1. consents ganha verified_at + verification_method. O ledger continua
--     append-only; a verificação é uma transição única (null -> valor) feita
--     só por verify_contact_consents (trigger barra qualquer outra mudança).
--     Fail-closed: linha sem verified_at NÃO conta. Só sessão autenticada do
--     próprio contato (policy consents_insert_own) nasce verificada
--     ('account_session'); service_role e as RPCs anônimas (capture_lead,
--     save_enneagram_result) gravam pendente.
--  2. has_active_consent considera só linhas verificadas (vale para TODO tipo).
--     Revogação não verificada também não vale: um terceiro não revoga o
--     consentimento da pessoa; revogar exige canal verificado (conta ou 0b).
--  3. assessments ganha verified_at. A RPC grava pendente (null) e SEM user_id.
--     voice_caller_assessment ignora avaliação pendente (o dado de um terceiro
--     não vira "o tipo" da vítima no Guia).
--  4. verify_contact_consents(contact_id, method): a 0b chama depois do código
--     do WhatsApp. Promove, por tipo, o consentimento pendente mais recente e a
--     avaliação concluída pendente mais recente. Só service_role.
--  5. save_enneagram_result v2: novo argumento p_ip_hash (HMAC do IP calculado
--     no servidor; o IP cru nunca chega ao banco). Limites no banco:
--     30 envios por IP-hash por hora e 10 por telefone por 24 h, contados em
--     assessment_submit_log (retenção de 2 dias, expurgo na própria RPC). O
--     limite por contato passa a contar só avaliações verificadas, então
--     terceiros não bloqueiam a vítima. Contato com dado verificado também não
--     troca de telefone por envio não verificado (senão o atacante, com o e-mail
--     da vítima e o número dele, passaria a ser o "telefone" dos dados dela).
--  6. track_event deduplica por (evento, anonymous_id) quando o tipo de evento
--     tem dedupe_by_anonymous (test_completed): o denominador do cartão não
--     infla com reenvio.
--
-- Idempotente: pode rodar de novo sem erro.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. consents: verificação (ledger append-only, transição única null -> valor)
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'consents' and column_name = 'verified_at'
  ) then
    alter table public.consents
      add column verified_at timestamptz,
      add column verification_method text;
    -- Legado: o que veio de sessão/staff era de dono conhecido e segue valendo.
    -- O que veio de formulário anônimo (lead_capture, cartão) nunca foi verificado.
    update public.consents
       set verified_at = created_at,
           verification_method = 'legacy_backfill'
     where source is null or source not in ('lead_capture', 'eneagrama_card');
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.consents'::regclass and conname = 'consents_verification_check'
  ) then
    alter table public.consents
      add constraint consents_verification_check
      check (
        (verified_at is null) = (verification_method is null)
        and (verification_method is null or verification_method ~ '^[a-z][a-z0-9_]{1,39}$')
      );
  end if;
end $$;

comment on column public.consents.verified_at is
  'Quando a posse do contato foi comprovada. Null = pendente: NÃO vale para has_active_consent. Só muda via verify_contact_consents.';
comment on column public.consents.verification_method is
  'Como foi verificado (ex.: whatsapp_otp, account_session, legacy_backfill). Null enquanto pendente.';

-- Sessão autenticada do próprio contato (a policy já restringe) nasce verificada.
-- Qualquer outro inserção (service_role, RPC anônima) fica pendente, salvo se o
-- chamador confiável declarar a verificação.
create or replace function public.consents_set_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    new.verified_at := now();
    new.verification_method := 'account_session';
  end if;
  return new;
end;
$$;

revoke all on function public.consents_set_verification() from public, anon, authenticated, service_role;

drop trigger if exists consents_set_verification on public.consents;
create trigger consents_set_verification
  before insert on public.consents
  for each row execute function public.consents_set_verification();

-- Ledger: a única mudança permitida é verificar uma linha pendente.
create or replace function public.consents_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.contact_id, new.consent_type, new.document_version, new.granted, new.source, new.created_at)
       is distinct from
     (old.id, old.contact_id, old.consent_type, old.document_version, old.granted, old.source, old.created_at)
     or old.verified_at is not null
     or new.verified_at is null then
    raise exception 'consents_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.consents_guard_update() from public, anon, authenticated, service_role;

drop trigger if exists consents_guard_update on public.consents;
create trigger consents_guard_update
  before update on public.consents
  for each row execute function public.consents_guard_update();

-- ---------------------------------------------------------------------
-- 2. has_active_consent: só consentimento verificado
-- ---------------------------------------------------------------------
create or replace function public.has_active_consent(
  p_contact_id bigint,
  p_type public.consent_type
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select c.granted
    from public.consents c
    where c.contact_id = p_contact_id
      and c.consent_type = p_type
      and c.verified_at is not null
    order by c.created_at desc, c.id desc
    limit 1
  ), false);
$$;

-- ---------------------------------------------------------------------
-- 3. assessments: verified_at (a RPC do cartão grava pendente)
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'assessments' and column_name = 'verified_at'
  ) then
    alter table public.assessments add column verified_at timestamptz;
    -- Tudo que existe e não veio do cartão (attempt_ref nulo) já é de dono conhecido.
    update public.assessments
       set verified_at = coalesce(completed_at, created_at)
     where attempt_ref is null;
  end if;
end $$;

-- Escritor da aplicação é só a RPC do cartão (service_role não tem INSERT), que
-- passa null explicitamente. Quem insere direto (dono do banco) é de confiança.
alter table public.assessments alter column verified_at set default now();

comment on column public.assessments.verified_at is
  'Quando a posse do contato foi comprovada. Null = pendente (gravada pelo cartão sem verificação): voice_caller_assessment ignora. Promovida por verify_contact_consents.';

-- ---------------------------------------------------------------------
-- 4. event_types.dedupe_by_anonymous + track_event
-- ---------------------------------------------------------------------
alter table public.event_types
  add column if not exists dedupe_by_anonymous boolean not null default false;

comment on column public.event_types.dedupe_by_anonymous is
  'true: track_event grava no máximo um evento por anonymous_id (reenvios devolvem o id existente).';

update public.event_types set dedupe_by_anonymous = true
 where name = 'test_completed' and not dedupe_by_anonymous;

create or replace function public.track_event(
  p_event_name    text,
  p_anonymous_id  text    default null,
  p_session_id    text    default null,
  p_contact_id    bigint  default null,
  p_user_id       uuid    default null,
  p_landing_slug  text    default null,
  p_utm           jsonb   default '{}'::jsonb,
  p_properties    jsonb   default '{}'::jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active   boolean;
  v_dedupe   boolean;
  v_utm      jsonb := coalesce(p_utm, '{}'::jsonb);
  v_props    jsonb := coalesce(p_properties, '{}'::jsonb);
  v_contact  bigint := p_contact_id;
  v_channel  bigint;
  v_camp     bigint;
  v_landing  bigint;
  v_id       bigint;
begin
  select t.is_active, t.dedupe_by_anonymous
    into v_active, v_dedupe
    from public.event_types t
   where t.name = p_event_name;
  if not found then
    raise exception 'unknown_event' using errcode = '22023';
  end if;
  if not v_active then
    raise exception 'inactive_event' using errcode = '22023';
  end if;

  if p_anonymous_id is not null and p_anonymous_id !~ '^[A-Za-z0-9_.:-]{8,64}$' then
    raise exception 'invalid_anonymous_id' using errcode = '22023';
  end if;
  if p_session_id is not null and p_session_id !~ '^[A-Za-z0-9_.:-]{8,64}$' then
    raise exception 'invalid_session_id' using errcode = '22023';
  end if;
  perform public.assert_json_object(v_utm, 2000, 'utm');
  perform public.assert_json_object(v_props, 4096, 'properties');

  if v_contact is null and p_user_id is not null then
    select c.id into v_contact from public.crm_contacts c where c.user_id = p_user_id;
  end if;
  if v_contact is null and p_user_id is null and p_anonymous_id is null then
    raise exception 'missing_actor' using errcode = '22023';
  end if;

  -- tipos com dedupe: um evento por anonymous_id (serializa a corrida; o reenvio
  -- devolve o id já gravado, sem inserir)
  if v_dedupe and p_anonymous_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('track_event:' || p_event_name || ':' || p_anonymous_id, 0));
    select e.id into v_id
      from public.events e
     where e.event_name = p_event_name
       and e.anonymous_id = p_anonymous_id
     order by e.id
     limit 1;
    if found then
      return v_id;
    end if;
  end if;

  select r.o_channel_id, r.o_campaign_id, r.o_landing_page_id
    into v_channel, v_camp, v_landing
    from public.resolve_acquisition(v_utm, p_landing_slug) r;

  insert into public.events (
    event_name, contact_id, user_id, anonymous_id, session_id,
    channel_id, campaign_id, landing_page_id,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term, properties
  )
  values (
    p_event_name, v_contact, p_user_id, p_anonymous_id, p_session_id,
    v_channel, v_camp, v_landing,
    left(nullif(btrim(v_utm ->> 'utm_source'), ''), 200),
    left(nullif(btrim(v_utm ->> 'utm_medium'), ''), 200),
    left(nullif(btrim(v_utm ->> 'utm_campaign'), ''), 200),
    left(nullif(btrim(v_utm ->> 'utm_content'), ''), 200),
    left(nullif(btrim(v_utm ->> 'utm_term'), ''), 200),
    v_props
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.track_event(text, text, text, bigint, uuid, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.track_event(text, text, text, bigint, uuid, text, jsonb, jsonb)
  to service_role;

-- ---------------------------------------------------------------------
-- 5. Log de envios do cartão (limite por IP-hash e por telefone)
-- Sem IP cru, sem telefone em claro: só hashes. Retenção de 2 dias (a RPC
-- expurga a cada chamada). Ninguém lê nem escreve fora da RPC (definer).
-- ---------------------------------------------------------------------
create table if not exists public.assessment_submit_log (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  ip_hash     text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
  phone_hash  text not null check (phone_hash ~ '^[0-9a-f]{64}$')
);

create index if not exists assessment_submit_log_ip_idx
  on public.assessment_submit_log (ip_hash, created_at) where ip_hash is not null;
create index if not exists assessment_submit_log_phone_idx
  on public.assessment_submit_log (phone_hash, created_at);
-- expurgo por idade
create index if not exists assessment_submit_log_created_idx
  on public.assessment_submit_log (created_at);

alter table public.assessment_submit_log enable row level security;
revoke all on table public.assessment_submit_log from anon, authenticated, service_role;

comment on table public.assessment_submit_log is
  'Envios aceitos do cartão do Eneagrama: hash do IP (HMAC do servidor) e hash do telefone. Base dos limites de save_enneagram_result. Retenção 2 dias.';

-- ---------------------------------------------------------------------
-- 6. save_enneagram_result v2 (p_ip_hash; pendente de verificação; sem user_id)
-- ---------------------------------------------------------------------
drop function if exists public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb);

create or replace function public.save_enneagram_result(
  p_attempt_ref      uuid,
  p_email            text,
  p_full_name        text,
  p_phone            text,
  p_answers          jsonb,   -- [[questionId, valor 1..5], ...]
  p_scores           jsonb,   -- {"1": 62.5, ..., "9": 48.0}
  p_primary_type     text,    -- '1'..'9'
  p_scoring_version  text,
  p_utm              jsonb default '{}'::jsonb,
  p_consents         jsonb default '[]'::jsonb,   -- [{consent_type, document_version, granted}]
  p_properties       jsonb default '{}'::jsonb,
  p_ip_hash          text  default null           -- HMAC-SHA256 hex (64) do IP, calculado no servidor
)
returns table (contact_id bigint, assessment_id bigint)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  c_instrument     constant text    := 'enneagram_v1';   -- a regex de instrument não aceita hífen
  c_contact_limit  constant integer := 10;   -- avaliações VERIFICADAS por contato em 24 h
  c_phone_limit    constant integer := 10;   -- envios por telefone em 24 h
  c_ip_limit       constant integer := 30;   -- envios por IP-hash em 1 h (CGNAT: não apertar)
  c_allowed        constant text[]  := array['terms', 'privacy', 'assessment_storage', 'whatsapp_messages', 'ai_memory', 'marketing'];
  c_required       constant text[]  := array['terms', 'privacy', 'assessment_storage'];

  v_email        text  := lower(btrim(coalesce(p_email, '')));
  v_name         text  := left(nullif(btrim(regexp_replace(coalesce(p_full_name, ''), '[[:cntrl:]]+', ' ', 'g')), ''), 120);
  v_phone        text  := nullif(btrim(coalesce(p_phone, '')), '');
  v_utm          jsonb := coalesce(p_utm, '{}'::jsonb);
  v_props        jsonb := coalesce(p_properties, '{}'::jsonb);
  v_consents     jsonb := coalesce(p_consents, '[]'::jsonb);

  v_answer_count integer;
  v_expected     text;
  v_item         jsonb;
  v_type         text;
  v_seen         text[] := '{}';
  v_granted      text[] := '{}';

  v_existing_id      bigint;
  v_existing_contact bigint;

  v_phone_hash    text;
  v_contact_id    bigint;
  v_is_new        boolean;
  v_old_phone     text;
  v_phone_changed boolean := false;
  v_recent        integer;
  v_assessment_id bigint;
begin
  -- 1. Validação (tudo antes de qualquer escrita) --------------------
  if p_attempt_ref is null then
    raise exception 'invalid_attempt_ref' using errcode = '22023';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if v_name is null or char_length(v_name) < 2 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  -- mesma regra do capture_lead, e o telefone precisa ter chave de comparação (>= 10 dígitos)
  if v_phone is null or v_phone !~ '^[-0-9+() .]{6,32}$' or public.phone_match_key(v_phone) is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  if p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_ip_hash' using errcode = '22023';
  end if;

  -- respostas: 1..400 pares [id, valor], id inteiro único, valor 1..5
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    raise exception 'invalid_answers' using errcode = '22023';
  end if;
  v_answer_count := jsonb_array_length(p_answers);
  if v_answer_count not between 1 and 400 then
    raise exception 'invalid_answers' using errcode = '22023';
  end if;
  if exists (
       select 1
         from jsonb_array_elements(p_answers) e
        where case
                when jsonb_typeof(e.value) <> 'array' then true
                when jsonb_array_length(e.value) <> 2 then true
                else not (
                  jsonb_typeof(e.value -> 0) = 'number'
                  and jsonb_typeof(e.value -> 1) = 'number'
                  and (e.value ->> 0) ~ '^[0-9]{1,6}$'
                  and (e.value ->> 1) ~ '^[1-5]$'
                )
              end
     ) then
    raise exception 'invalid_answers' using errcode = '22023';
  end if;
  if (select count(distinct e.value -> 0) from jsonb_array_elements(p_answers) e) <> v_answer_count then
    raise exception 'invalid_answers' using errcode = '22023';
  end if;

  -- notas: objeto com exatamente as 9 chaves '1'..'9', números entre 0 e 100
  if p_scores is null or jsonb_typeof(p_scores) <> 'object' then
    raise exception 'invalid_scores' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_object_keys(p_scores)) <> 9
     or exists (
          select 1
            from generate_series(1, 9) t
           where case
                   when jsonb_typeof(p_scores -> t::text) is distinct from 'number' then true
                   else (p_scores ->> t::text)::numeric not between 0 and 100
                 end
        ) then
    raise exception 'invalid_scores' using errcode = '22023';
  end if;

  -- tipo principal = maior nota; empate pelo menor número (regra do computeScores)
  select t::text
    into v_expected
    from generate_series(1, 9) t
   order by (p_scores ->> t::text)::numeric desc, t asc
   limit 1;
  if p_primary_type is distinct from v_expected then
    raise exception 'invalid_primary_type' using errcode = '22023';
  end if;

  if p_scoring_version is null or char_length(p_scoring_version) not between 1 and 40 then
    raise exception 'invalid_scoring_version' using errcode = '22023';
  end if;

  perform public.assert_json_object(v_utm, 2000, 'utm');
  perform public.assert_json_object(v_props, 2048, 'properties');

  -- consentimentos: lista fechada, sem repetir tipo, versão obrigatória, granted booleano.
  -- terms, privacy e assessment_storage precisam vir concedidos (a RPC garante a regra,
  -- não só o formulário). enneagram_profile_share NÃO é aceito aqui.
  if jsonb_typeof(v_consents) <> 'array' or jsonb_array_length(v_consents) > 10 then
    raise exception 'invalid_consents' using errcode = '22023';
  end if;
  for v_item in select e.value from jsonb_array_elements(v_consents) e loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'granted') is distinct from 'boolean'
       or coalesce(v_item ->> 'document_version', '') = ''
       or char_length(v_item ->> 'document_version') > 40
       or v_item ->> 'consent_type' is null
       or (v_item ->> 'consent_type') <> all (c_allowed) then
      raise exception 'invalid_consent' using errcode = '22023';
    end if;
    v_type := v_item ->> 'consent_type';
    if v_type = any (v_seen) then
      raise exception 'invalid_consents' using errcode = '22023';
    end if;
    v_seen := v_seen || v_type;
    if (v_item ->> 'granted')::boolean then
      v_granted := v_granted || v_type;
    end if;
  end loop;
  if not (c_required <@ v_granted) then
    raise exception 'consent_required' using errcode = '22023';
  end if;

  -- 2. Idempotência: serializa a mesma tentativa e devolve a existente --
  perform pg_advisory_xact_lock(hashtextextended('save_enneagram_result:' || p_attempt_ref::text, 0));

  select a.id, a.contact_id
    into v_existing_id, v_existing_contact
    from public.assessments a
   where a.attempt_ref = p_attempt_ref;

  if found then
    -- mesma pessoa (mesmo e-mail): reenvio por rede ou duplo clique é sucesso, sem escrever nada.
    -- Outra pessoa: erro genérico (não revela de quem é a tentativa).
    if exists (
         select 1 from public.crm_contacts c
          where c.id = v_existing_contact and c.email = v_email
       ) then
      return query select v_existing_contact, v_existing_id;
      return;
    end if;
    raise exception 'invalid_attempt' using errcode = '22023';
  end if;

  -- 3. Limites por IP-hash e por telefone (contra abuso anônimo; no banco porque
  --    a memória por instância serverless não segura). Não dependem do e-mail
  --    informado, então um terceiro só consome o PRÓPRIO IP e o telefone que digitou.
  --    Locks sempre na mesma ordem (ip, telefone) para não dar deadlock.
  v_phone_hash := encode(sha256(convert_to(public.phone_match_key(v_phone), 'UTF8')), 'hex');

  delete from public.assessment_submit_log l where l.created_at < now() - interval '2 days';

  if p_ip_hash is not null then
    perform pg_advisory_xact_lock(hashtextextended('assessment_submit_ip:' || p_ip_hash, 0));
    select count(*) into v_recent
      from public.assessment_submit_log l
     where l.ip_hash = p_ip_hash and l.created_at > now() - interval '1 hour';
    if v_recent >= c_ip_limit then
      raise exception 'rate_limited' using errcode = '54000', detail = 'ip';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('assessment_submit_phone:' || v_phone_hash, 0));
  select count(*) into v_recent
    from public.assessment_submit_log l
   where l.phone_hash = v_phone_hash and l.created_at > now() - interval '24 hours';
  if v_recent >= c_phone_limit then
    raise exception 'rate_limited' using errcode = '54000', detail = 'phone';
  end if;

  insert into public.assessment_submit_log (ip_hash, phone_hash) values (p_ip_hash, v_phone_hash);

  -- 4. Contato (upsert por e-mail, UTM, evento lead_captured) --------
  -- Consentimentos NÃO vão por aqui: capture_lead fixa a origem em 'lead_capture'
  -- e queremos 'eneagrama_card'.
  select r.contact_id, r.is_new
    into v_contact_id, v_is_new
    from public.capture_lead(
           v_email, v_name, v_phone,
           p_attempt_ref::text, null, null,
           v_utm, '[]'::jsonb, v_props
         ) r;

  -- Trava a linha do contato: serializa o limite abaixo contra chamadas
  -- concorrentes de tentativas diferentes do mesmo contato.
  select c.phone
    into v_old_phone
    from public.crm_contacts c
   where c.id = v_contact_id
     for update;

  -- O telefone informado agora vence (é o que a pessoa usará para entrar no Guia),
  -- EXCETO se o contato já tem dado verificado (avaliação ou consentimento): aí um
  -- envio não verificado não redireciona o número (senão o atacante, com o e-mail
  -- da vítima e o telefone dele, passaria a "ser" o telefone dos dados verificados).
  -- A troca de número de quem já verificou é da fase 0b (verificar o número novo).
  -- Só troca se a chave de comparação difere: mudar só a formatação não é troca.
  -- A troca fica no audit_log (trigger de crm_contacts, valor redigido) e no evento.
  if public.phone_match_key(v_old_phone) is distinct from public.phone_match_key(v_phone)
     and not exists (select 1 from public.assessments a where a.contact_id = v_contact_id and a.verified_at is not null)
     and not exists (select 1 from public.consents k where k.contact_id = v_contact_id and k.verified_at is not null) then
    update public.crm_contacts c set phone = v_phone where c.id = v_contact_id;
    v_phone_changed := true;
  end if;

  -- 5. Limite por contato: só avaliações VERIFICADAS contam. Envio pendente de
  --    terceiro não consome a cota da pessoa de verdade (C2).
  select count(*)
    into v_recent
    from public.assessments a
   where a.contact_id = v_contact_id
     and a.instrument = c_instrument
     and a.verified_at is not null
     and a.created_at > now() - interval '24 hours';
  if v_recent >= c_contact_limit then
    raise exception 'rate_limited' using errcode = '54000', detail = 'contact';
  end if;

  -- 6. Avaliação e resultado ----------------------------------------
  -- Pendente de verificação (verified_at null) e SEM user_id: sem prova de posse
  -- do e-mail, não se vincula à conta de ninguém (C1). A policy do dono
  -- (user_id = auth.uid()) só enxerga o que for vinculado por fluxo verificado.
  insert into public.assessments (
    contact_id, user_id, anonymous_id, instrument, status,
    completed_at, answered_count, answers, attempt_ref, verified_at
  )
  values (
    v_contact_id, null, p_attempt_ref::text, c_instrument, 'completed',
    now(), v_answer_count, p_answers, p_attempt_ref, null
  )
  returning id into v_assessment_id;

  insert into public.assessment_results (assessment_id, scores, primary_type, scoring_version)
  values (v_assessment_id, p_scores, p_primary_type, p_scoring_version);

  -- 7. Consentimentos: ledger append-only, versão do texto, origem do cartão e
  --    PENDENTES (verified_at null por padrão): só valem após verify_contact_consents.
  insert into public.consents (contact_id, consent_type, document_version, granted, source)
  select v_contact_id,
         (e.value ->> 'consent_type')::public.consent_type,
         left(e.value ->> 'document_version', 40),
         (e.value ->> 'granted')::boolean,
         'eneagrama_card'
    from jsonb_array_elements(v_consents) e;

  -- 8. Evento result_saved (o trigger events_after_insert sobe o estágio a test_completed) --
  perform public.track_event(
    'result_saved',
    p_anonymous_id => p_attempt_ref::text,
    p_contact_id   => v_contact_id,
    p_utm          => v_utm,
    p_properties   => v_props || jsonb_build_object(
                        'assessment_id', v_assessment_id,
                        'instrument', c_instrument,
                        'phone_changed', v_phone_changed,
                        'is_new_contact', v_is_new
                      )
  );

  return query select v_contact_id, v_assessment_id;
end;
$$;

revoke all on function public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text)
  to service_role;

comment on function public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text) is
  'Grava contato, avaliação, resultado, consentimentos e evento result_saved numa transação (só service_role). Idempotente por attempt_ref. Avaliação e consentimentos ficam PENDENTES de verificação (verify_contact_consents) e a avaliação não vincula user_id. p_ip_hash (HMAC hex do IP, opcional) ativa o limite por IP; sempre há limite por telefone.';

-- ---------------------------------------------------------------------
-- 7. verify_contact_consents: a fase 0b chama depois de comprovar a posse do telefone
-- Promove, por tipo, o consentimento pendente MAIS RECENTE e a avaliação
-- concluída pendente MAIS RECENTE do contato (só se ainda não houver verificado
-- mais novo do mesmo tipo). Pendentes mais antigos ficam como histórico não verificado. NÃO vincula user_id (posse do telefone não prova a conta).
-- ---------------------------------------------------------------------
create or replace function public.verify_contact_consents(
  p_contact_id bigint,
  p_method     text
)
returns table (consents_verified integer, assessments_verified integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consents    integer;
  v_assessments integer;
begin
  if p_contact_id is null or p_method is null or p_method !~ '^[a-z][a-z0-9_]{1,39}$' then
    raise exception 'invalid_method' using errcode = '22023';
  end if;

  -- mesma trava do save_enneagram_result: não corre com um envio em andamento
  perform 1 from public.crm_contacts c where c.id = p_contact_id for update;
  if not found then
    raise exception 'contact_not_found' using errcode = '22023';
  end if;

  -- só vale promover o pendente que ainda é o mais recente do tipo: um pendente
  -- mais antigo que um verificado fica sombreado e segue como histórico
  with latest as (
    select distinct on (k.consent_type) k.id, k.consent_type, k.created_at
      from public.consents k
     where k.contact_id = p_contact_id and k.verified_at is null
     order by k.consent_type, k.created_at desc, k.id desc
  )
  update public.consents k
     set verified_at = now(), verification_method = p_method
    from latest
   where k.id = latest.id
     and not exists (
           select 1 from public.consents v
            where v.contact_id = p_contact_id and v.consent_type = latest.consent_type
              and v.verified_at is not null
              and (v.created_at, v.id) > (latest.created_at, latest.id)
         );
  get diagnostics v_consents = row_count;

  update public.assessments a
     set verified_at = now()
   where a.id = (
           select x.id
             from public.assessments x
            where x.contact_id = p_contact_id and x.verified_at is null and x.status = 'completed'
              and not exists (
                    select 1 from public.assessments v
                     where v.contact_id = p_contact_id and v.verified_at is not null and v.status = 'completed'
                       and (coalesce(v.completed_at, v.created_at), v.id) > (coalesce(x.completed_at, x.created_at), x.id)
                  )
            order by coalesce(x.completed_at, x.created_at) desc, x.id desc
            limit 1
         );
  get diagnostics v_assessments = row_count;

  return query select v_consents, v_assessments;
end;
$$;

revoke all on function public.verify_contact_consents(bigint, text) from public, anon, authenticated;
grant execute on function public.verify_contact_consents(bigint, text) to service_role;

comment on function public.verify_contact_consents(bigint, text) is
  'Fase 0b: promove a verificados o consentimento pendente mais recente de cada tipo e a avaliação concluída pendente mais recente do contato (só service_role). Chamar logo após validar o código enviado ao telefone do envio.';

-- ---------------------------------------------------------------------
-- 8. voice_caller_assessment: só avaliação verificada (consentimento já vem
--    verificado de has_active_consent)
-- ---------------------------------------------------------------------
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
       and a.verified_at is not null
    union all
    select a.id, a.completed_at, cl.full_name
      from caller cl
      join public.assessments a on a.user_id = cl.user_id
     where a.status = 'completed' and a.instrument like 'enneagram\_%'
       and a.verified_at is not null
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
  'Resultado concluído e VERIFICADO mais recente do Eneagrama do telefone (só service_role). Exige consentimento ai_memory verificado.';

commit;
