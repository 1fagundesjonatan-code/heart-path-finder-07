-- =====================================================================
-- 20261222000400: verificação POR ENVIO (fecha o crítico do review da 0300),
-- revogação por token e ajustes do admin.
-- Depende de: 20261222000100..0300, 20261127000500/0510 (admin de clientes).
-- Plano: docs/agent/assessment-persistence-plan.md (seção 5.3.1), docs/agent/voice-otp-plan.md.
--
-- Problema da 0300: verify_contact_consents(contact_id) promovia TUDO o que
-- estava pendente no contato. O ataque: o atacante envia o cartão com o e-mail
-- da vítima e o telefone DELE; ao verificar o próprio telefone, a 0b chamava a
-- função com o contato da vítima e promovia o ai_memory e a avaliação dele (e
-- qualquer outro pendente) nesse contato.
--
--  1. Cada envio fica amarrado ao telefone usado: assessments.submitted_phone_hash
--     (sha256 da phone_match_key; sem telefone cru) e consents.attempt_ref (a
--     tentativa que gravou a linha). save_enneagram_result passa a gravar os dois.
--  2. verify_assessment_submission(p_attempt_ref, p_verified_phone, p_method)
--     substitui verify_contact_consents (removida, sem compatibilidade):
--     promove SÓ as linhas daquele attempt_ref, e só se (a) o telefone verificado
--     tem a mesma phone_match_key do telefone gravado NAQUELE envio e (b) o
--     telefone atual do contato também bate (se o contato já era de outro número
--     verificado, o envio de terceiro nunca se promove). Só service_role.
--  3. assessments.verified_at: default now() -> sem default (null). Fail-closed:
--     quem insere sem declarar a verificação cria pendente.
--  4. Limpeza: user_id das avaliações NÃO verificadas do cartão (a versão da 0200
--     gravava user_id sem prova de posse) é zerado.
--  5. Revogação facilitada: consent_revocation_tokens (só hash do token, validade,
--     uso único), issue_consent_revocation_token e revoke_contact_consent_by_token.
--     A posse do token comprova o canal: a revogação nasce VERIFICADA.
--  6. Admin: admin_client_detail traz verified_at em cada consentimento;
--     admin_list_clients (primary_type) e o bloco enneagram do detalhe só
--     consideram avaliação verificada.
--
-- Idempotente: pode rodar de novo sem erro.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Amarração do envio: telefone (hash) na avaliação e attempt_ref no consentimento
-- ---------------------------------------------------------------------
alter table public.assessments
  add column if not exists submitted_phone_hash text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.assessments'::regclass and conname = 'assessments_submitted_phone_hash_check'
  ) then
    alter table public.assessments
      add constraint assessments_submitted_phone_hash_check
      check (submitted_phone_hash is null or submitted_phone_hash ~ '^[0-9a-f]{64}$');
  end if;
end $$;

comment on column public.assessments.submitted_phone_hash is
  'sha256 (hex) da phone_match_key do telefone informado NESTE envio do cartão. Só serve para verify_assessment_submission conferir que quem verificou o telefone é quem enviou. Sem telefone cru. Null em avaliações que não vieram do cartão.';

alter table public.consents
  add column if not exists attempt_ref uuid;

-- sem FK: o índice único de assessments.attempt_ref é parcial (FK exige constraint única);
-- a RPC é a única escritora e grava os dois lados na mesma transação
create index if not exists consents_attempt_ref_idx
  on public.consents (attempt_ref) where attempt_ref is not null;

comment on column public.consents.attempt_ref is
  'Tentativa do cartão (assessments.attempt_ref) que gravou esta linha. verify_assessment_submission promove só as linhas da tentativa verificada. Null fora do cartão.';

-- Ledger: attempt_ref também é imutável; a única mudança permitida segue sendo
-- pendente -> verificado.
create or replace function public.consents_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.contact_id, new.consent_type, new.document_version, new.granted, new.source, new.created_at, new.attempt_ref)
       is distinct from
     (old.id, old.contact_id, old.consent_type, old.document_version, old.granted, old.source, old.created_at, old.attempt_ref)
     or old.verified_at is not null
     or new.verified_at is null then
    raise exception 'consents_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.consents_guard_update() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. assessments.verified_at sem default (fail-closed)
-- ---------------------------------------------------------------------
alter table public.assessments alter column verified_at drop default;

comment on column public.assessments.verified_at is
  'Quando a posse do contato foi comprovada. Null = pendente (sem default: quem insere precisa declarar): voice_caller_assessment e o admin ignoram. Promovida por verify_assessment_submission.';

-- ---------------------------------------------------------------------
-- 3. Limpeza: user_id de avaliação NÃO verificada do cartão
-- A 0200 gravava o user_id do contato por e-mail sem prova de posse. A 0300 parou,
-- mas não limpou o que já existia.
-- ---------------------------------------------------------------------
do $$
declare
  v_cleaned integer;
begin
  update public.assessments
     set user_id = null
   where attempt_ref is not null
     and verified_at is null
     and user_id is not null;
  get diagnostics v_cleaned = row_count;
  raise notice 'assessments nao verificadas do cartao com user_id limpo: %', v_cleaned;
end $$;

-- ---------------------------------------------------------------------
-- 4. save_enneagram_result: grava submitted_phone_hash e consents.attempt_ref
-- (mesma assinatura da 0300; só as duas colunas novas mudam)
-- ---------------------------------------------------------------------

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
    completed_at, answered_count, answers, attempt_ref, verified_at,
    submitted_phone_hash
  )
  values (
    v_contact_id, null, p_attempt_ref::text, c_instrument, 'completed',
    now(), v_answer_count, p_answers, p_attempt_ref, null,
    v_phone_hash
  )
  returning id into v_assessment_id;

  insert into public.assessment_results (assessment_id, scores, primary_type, scoring_version)
  values (v_assessment_id, p_scores, p_primary_type, p_scoring_version);

  -- 7. Consentimentos: ledger append-only, versão do texto, origem do cartão e
  --    PENDENTES (verified_at null por padrão): só valem após verify_assessment_submission.
  insert into public.consents (contact_id, consent_type, document_version, granted, source, attempt_ref)
  select v_contact_id,
         (e.value ->> 'consent_type')::public.consent_type,
         left(e.value ->> 'document_version', 40),
         (e.value ->> 'granted')::boolean,
         'eneagrama_card',
         p_attempt_ref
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
  'Grava contato, avaliação, resultado, consentimentos e evento result_saved numa transação (só service_role). Idempotente por attempt_ref. Avaliação (com submitted_phone_hash) e consentimentos (com attempt_ref) ficam PENDENTES de verificação (verify_assessment_submission) e a avaliação não vincula user_id. p_ip_hash (HMAC hex do IP, opcional) ativa o limite por IP; sempre há limite por telefone.';

-- ---------------------------------------------------------------------
-- 5. verify_assessment_submission (substitui verify_contact_consents)
-- A fase 0b chama depois de comprovar a posse do telefone (código do WhatsApp).
-- Promove só as linhas do attempt_ref informado. Idempotente: a 2a chamada
-- devolve zeros. Não vincula user_id (posse do telefone não prova a conta).
-- Erros (22023): invalid_attempt_ref, invalid_method, invalid_phone,
-- attempt_not_found, phone_mismatch (telefone verificado != o do envio),
-- contact_phone_mismatch (o contato hoje é de outro número).
-- ---------------------------------------------------------------------
drop function if exists public.verify_contact_consents(bigint, text);
drop function if exists public.verify_assessment_submission(uuid, text, text);

create function public.verify_assessment_submission(
  p_attempt_ref     uuid,
  p_verified_phone  text,
  p_method          text
)
returns table (consents_verified integer, assessments_verified integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key          text;
  v_hash         text;
  v_assessment   bigint;
  v_contact      bigint;
  v_sub_hash     text;
  v_contact_phone text;
  v_consents     integer;
  v_assessments  integer;
begin
  if p_attempt_ref is null then
    raise exception 'invalid_attempt_ref' using errcode = '22023';
  end if;
  if p_method is null or p_method !~ '^[a-z][a-z0-9_]{1,39}$' then
    raise exception 'invalid_method' using errcode = '22023';
  end if;
  v_key := public.phone_match_key(p_verified_phone);
  if v_key is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_hash := encode(sha256(convert_to(v_key, 'UTF8')), 'hex');

  -- mesma trava do save_enneagram_result (mesma tentativa, mesma ordem de locks)
  perform pg_advisory_xact_lock(hashtextextended('save_enneagram_result:' || p_attempt_ref::text, 0));

  select a.id, a.contact_id, a.submitted_phone_hash
    into v_assessment, v_contact, v_sub_hash
    from public.assessments a
   where a.attempt_ref = p_attempt_ref;
  if not found or v_contact is null then
    raise exception 'attempt_not_found' using errcode = '22023';
  end if;

  -- (a) o telefone verificado é o do envio. Envio antigo sem hash nunca confere.
  if v_sub_hash is distinct from v_hash then
    raise exception 'phone_mismatch' using errcode = '22023';
  end if;

  -- (b) o contato hoje pertence a esse número: se já tem dado verificado de outro
  --     telefone, o envio de terceiro (e-mail da vítima, telefone do atacante) não
  --     chega a ser promovido, mesmo com o telefone do atacante verificado.
  select c.phone into v_contact_phone
    from public.crm_contacts c
   where c.id = v_contact
     for update;
  if not found
     or public.phone_match_key(v_contact_phone) is distinct from v_key then
    raise exception 'contact_phone_mismatch' using errcode = '22023';
  end if;

  update public.consents k
     set verified_at = now(), verification_method = p_method
   where k.attempt_ref = p_attempt_ref
     and k.contact_id = v_contact
     and k.verified_at is null;
  get diagnostics v_consents = row_count;

  update public.assessments a
     set verified_at = now()
   where a.id = v_assessment
     and a.verified_at is null
     and a.status = 'completed';
  get diagnostics v_assessments = row_count;

  return query select v_consents, v_assessments;
end;
$$;

revoke all on function public.verify_assessment_submission(uuid, text, text) from public, anon, authenticated;
grant execute on function public.verify_assessment_submission(uuid, text, text) to service_role;

comment on function public.verify_assessment_submission(uuid, text, text) is
  'Fase 0b: promove a verificados os consentimentos e a avaliação de UM envio do cartão (attempt_ref), só se o telefone verificado bate com o do envio e com o do contato (só service_role). Chamar logo após validar o código enviado a esse telefone. Idempotente.';

-- ---------------------------------------------------------------------
-- 6. Revogação por token (link de descadastro no e-mail/WhatsApp)
-- Desenho: o servidor pede um token ao banco (issue_...), manda o link ao canal
-- JÁ verificado do contato e, quando a pessoa confirma na página, chama
-- revoke_... . O token tem 244 bits (2 UUID v4 do gerador do Postgres), só o
-- sha256 fica no banco (vazamento do banco não revela links), vale até
-- expires_at (padrão 90 dias, máx. 365) e é de uso único (used_at). A revogação
-- nasce VERIFICADA ('revocation_token'): a posse do token comprova o canal.
-- Só tipos revogáveis por link: ai_memory, marketing, whatsapp_messages,
-- enneagram_profile_share (terms/privacy/assessment_storage exigem exclusão de
-- dados, que é outro fluxo). Nenhum papel de aplicação lê a tabela.
-- ---------------------------------------------------------------------
create table if not exists public.consent_revocation_tokens (
  id             bigint generated always as identity primary key,
  token_hash     text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  contact_id     bigint not null references public.crm_contacts (id) on delete cascade,
  consent_types  public.consent_type[] not null
                   check (
                     cardinality(consent_types) between 1 and 4
                     and consent_types <@ array['ai_memory', 'marketing', 'whatsapp_messages', 'enneagram_profile_share']::public.consent_type[]
                   ),
  created_at     timestamptz not null default now(),
  expires_at     timestamptz not null,
  used_at        timestamptz,
  check (expires_at > created_at)
);

create index if not exists consent_revocation_tokens_contact_idx
  on public.consent_revocation_tokens (contact_id);
create index if not exists consent_revocation_tokens_expires_idx
  on public.consent_revocation_tokens (expires_at);

alter table public.consent_revocation_tokens enable row level security;
revoke all on table public.consent_revocation_tokens from anon, authenticated, service_role;

comment on table public.consent_revocation_tokens is
  'Tokens de descadastro de uso único. Só o sha256 do token; o valor em claro sai uma vez de issue_consent_revocation_token. Sem acesso para papéis de aplicação (só as RPCs definer).';

drop function if exists public.issue_consent_revocation_token(bigint, public.consent_type[], interval);

create function public.issue_consent_revocation_token(
  p_contact_id     bigint,
  p_consent_types  public.consent_type[],
  p_ttl            interval default interval '90 days'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_allowed constant public.consent_type[] :=
    array['ai_memory', 'marketing', 'whatsapp_messages', 'enneagram_profile_share']::public.consent_type[];
  c_max_active constant integer := 20;
  v_token  text;
  v_active integer;
begin
  if p_consent_types is null or cardinality(p_consent_types) not between 1 and 4
     or not (p_consent_types <@ c_allowed)
     or (select count(distinct t) from unnest(p_consent_types) t) <> cardinality(p_consent_types) then
    raise exception 'invalid_consent_types' using errcode = '22023';
  end if;
  if p_ttl is null or p_ttl < interval '1 hour' or p_ttl > interval '365 days' then
    raise exception 'invalid_ttl' using errcode = '22023';
  end if;

  perform 1 from public.crm_contacts c where c.id = p_contact_id for update;
  if not found then
    raise exception 'contact_not_found' using errcode = '22023';
  end if;

  -- expurgo: vencidos ou usados há mais de 30 dias
  delete from public.consent_revocation_tokens t
   where t.expires_at < now() - interval '30 days'
      or t.used_at < now() - interval '30 days';

  select count(*) into v_active
    from public.consent_revocation_tokens t
   where t.contact_id = p_contact_id and t.used_at is null and t.expires_at > now();
  if v_active >= c_max_active then
    raise exception 'too_many_tokens' using errcode = '54000';
  end if;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.consent_revocation_tokens (token_hash, contact_id, consent_types, expires_at)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), p_contact_id, p_consent_types, now() + p_ttl);

  return v_token;
end;
$$;

revoke all on function public.issue_consent_revocation_token(bigint, public.consent_type[], interval) from public, anon, authenticated;
grant execute on function public.issue_consent_revocation_token(bigint, public.consent_type[], interval) to service_role;

comment on function public.issue_consent_revocation_token(bigint, public.consent_type[], interval) is
  'Gera token de descadastro (64 hex, uso único, validade p_ttl, padrão 90 dias) e devolve o valor em claro UMA vez; só o sha256 é guardado. Só service_role. Enviar apenas ao canal já verificado do contato.';

drop function if exists public.revoke_contact_consent_by_token(text);

create function public.revoke_contact_consent_by_token(p_token text)
returns table (contact_id bigint, revoked public.consent_type[])
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_contact bigint;
  v_types   public.consent_type[];
  v_type    public.consent_type;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;

  -- consumo atômico: duas chamadas concorrentes com o mesmo token, só uma passa
  update public.consent_revocation_tokens t
     set used_at = now()
   where t.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     and t.used_at is null
     and t.expires_at > now()
  returning t.contact_id, t.consent_types into v_contact, v_types;
  if not found then
    -- inexistente, vencido ou já usado: mesma resposta (não revela qual)
    raise exception 'invalid_token' using errcode = '22023';
  end if;

  -- sempre grava a revogação (ledger append-only), mesmo sem consentimento vigente:
  -- ela sombreia um pendente mais antigo que venha a ser promovido depois
  foreach v_type in array v_types loop
    insert into public.consents (contact_id, consent_type, document_version, granted, source, verified_at, verification_method)
    values (v_contact, v_type, 'revoked_by_token', false, 'revocation_token', now(), 'revocation_token');
  end loop;

  return query select v_contact, v_types;
end;
$$;

revoke all on function public.revoke_contact_consent_by_token(text) from public, anon, authenticated;
grant execute on function public.revoke_contact_consent_by_token(text) to service_role;

comment on function public.revoke_contact_consent_by_token(text) is
  'Descadastro por link: consome o token (uso único, validade) e grava a revogação como VERIFICADA (revocation_token) para cada tipo do token. invalid_token (22023) para token inexistente, vencido ou já usado. Só service_role. Chamar só no POST de uma página de confirmação (prefetch de link não pode queimar o token).';

-- ---------------------------------------------------------------------
-- 7. Admin: só avaliação verificada e verified_at nos consentimentos
-- ---------------------------------------------------------------------

create or replace function public.admin_list_clients(
  p_search text    default null,
  p_after  bigint  default null,
  p_limit  integer default 50
)
returns table (
  contact_id              bigint,
  user_id                 uuid,
  full_name               text,
  email                   text,
  phone                   text,
  stage                   public.crm_stage,
  created_at              timestamptz,
  primary_type            text,
  assessment_completed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_limit  constant integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_search constant text    := nullif(lower(btrim(left(coalesce(p_search, ''), 100))), '');
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select c.id,
         c.user_id,
         coalesce(c.full_name, p.full_name),
         c.email,
         c.phone,
         c.stage,
         c.created_at,
         r.primary_type,
         r.completed_at
    from public.crm_contacts c
    left join public.profiles p on p.id = c.user_id
    left join lateral (
      select ar.primary_type, a.completed_at
        from public.assessments a
        join public.assessment_results ar on ar.assessment_id = a.id
       where a.contact_id = c.id
         and a.status = 'completed'
         and a.instrument like 'enneagram%'
         and a.verified_at is not null
         and public.has_active_consent(c.id, 'enneagram_profile_share')
       order by a.completed_at desc, a.id desc
       limit 1
    ) r on true
   where c.user_id is not null
     and not exists (
       select 1 from public.user_roles ur
        where ur.user_id = c.user_id
          and ur.role in ('admin', 'collaborator', 'partner')
     )
     and (p_after is null or c.id < p_after)
     and (
       v_search is null
       or position(v_search in lower(coalesce(c.full_name, p.full_name, ''))) > 0
       or position(v_search in lower(coalesce(c.email, ''))) > 0
     )
   order by c.id desc
   limit v_limit;
end;
$$;

create or replace function public.admin_client_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_contact public.crm_contacts;
  v_name    text;
  v_shared  boolean;
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select c.* into v_contact
    from public.crm_contacts c
   where c.user_id = p_user_id
     and not exists (
       select 1 from public.user_roles ur
        where ur.user_id = c.user_id
          and ur.role in ('admin', 'collaborator', 'partner')
     );
  if not found then
    raise exception 'client_not_found' using errcode = 'P0002';
  end if;

  select p.full_name into v_name from public.profiles p where p.id = p_user_id;
  v_shared := public.has_active_consent(v_contact.id, 'enneagram_profile_share');

  return jsonb_build_object(
    'contact', jsonb_build_object(
      'id', v_contact.id,
      'user_id', v_contact.user_id,
      'full_name', coalesce(v_contact.full_name, v_name),
      'email', v_contact.email,
      'phone', v_contact.phone,
      'stage', v_contact.stage,
      'notes', v_contact.notes,
      'created_at', v_contact.created_at,
      'last_interaction_at', v_contact.last_interaction_at
    ),
    'enneagram_shared', v_shared,
    'enneagram', case when v_shared then (
      select jsonb_build_object(
               'primary_type', ar.primary_type,
               'scores', ar.scores,
               'scoring_version', ar.scoring_version,
               'completed_at', a.completed_at
             )
        from public.assessments a
        join public.assessment_results ar on ar.assessment_id = a.id
       where a.contact_id = v_contact.id
         and a.status = 'completed'
         and a.instrument like 'enneagram%'
         and a.verified_at is not null
       order by a.completed_at desc, a.id desc
       limit 1
    ) end,
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object(
               'consent_type', l.consent_type,
               'granted', l.granted,
               'document_version', l.document_version,
               'at', l.created_at,
               'verified_at', l.verified_at
             ) order by l.consent_type)
        from (
          select distinct on (k.consent_type) k.consent_type, k.granted, k.document_version, k.created_at, k.verified_at
            from public.consents k
           where k.contact_id = v_contact.id
           order by k.consent_type, k.created_at desc, k.id desc
        ) l
    ), '[]'::jsonb),
    -- só nome e data: properties podem carregar dado livre
    'activity', coalesce((
      select jsonb_agg(jsonb_build_object('event_name', e.event_name, 'occurred_at', e.occurred_at)
                       order by e.occurred_at desc, e.id desc)
        from (
          select ev.id, ev.event_name, ev.occurred_at
            from public.events ev
           where ev.contact_id = v_contact.id
           order by ev.occurred_at desc, ev.id desc
           limit 20
        ) e
    ), '[]'::jsonb),
    'ai', (select to_jsonb(s) from public.admin_client_ai_summary(p_user_id) s)
  );
end;
$$;

revoke all on function public.admin_list_clients(text, bigint, integer) from public, anon, service_role;
revoke all on function public.admin_client_detail(uuid) from public, anon, service_role;
grant execute on function public.admin_list_clients(text, bigint, integer) to authenticated;
grant execute on function public.admin_client_detail(uuid) to authenticated;

commit;
