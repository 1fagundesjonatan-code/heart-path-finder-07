-- =====================================================================
-- 20261222000200: o teste do Eneagrama do site passa a gravar o resultado (fase 0a)
-- Depende de: 20261222000100 (valores assessment_storage e whatsapp_messages do
-- enum consent_type, que precisam estar confirmados), 20261124000200/0300/0600
-- (crm_contacts, capture_lead, track_event, events, event_types, consents,
-- assessments, assessment_results), 20261219000200 (phone_match_key).
-- Plano: docs/agent/assessment-persistence-plan.md (seção 5.3).
--
--  1. assessments.attempt_ref: UUID da tentativa (gerado no navegador). Índice
--     único parcial = idempotência: reenviar a mesma tentativa não duplica.
--  2. Tipo de evento result_saved: promove o contato a test_completed e marca
--     "resultado gravado" (numerador da taxa do cartão; o denominador é o
--     test_completed anônimo que o site já registra com track_event).
--  3. RPC save_enneagram_result(): ÚNICO caminho de escrita do resultado.
--     SECURITY DEFINER, só service_role. Numa transação: valida, resolve o
--     contato (capture_lead), grava avaliação, resultado, consentimentos (com
--     versão) e o evento. As notas são recalculadas e conferidas pelo
--     servidor do site; aqui o banco só confere a COERÊNCIA (tipo principal =
--     maior nota, empate pelo menor número, mesma regra do computeScores).
--  4. Menor privilégio: service_role perde INSERT/UPDATE em assessments e
--     INSERT em assessment_results (a 0700 os concedia "para o servidor").
--     Nenhum código os usa e, com a RPC, a escrita é só por ela.
--
-- O resultado gravado é HIPÓTESE (padrão calculado). O tipo que a pessoa
-- reconhece é outro campo, na jornada, e nunca altera assessment_results.
--
-- Fora desta migration, de propósito: voice_phone_eligible (fase 1 do OTP) e
-- phone_verified_at (fase 0b). O consentimento journey_records é da fase 0c.
--
-- Erros (SQLSTATE 22023 salvo indicação): invalid_attempt_ref, invalid_email,
-- invalid_name, invalid_phone, invalid_answers, invalid_scores,
-- invalid_primary_type, invalid_scoring_version, invalid_utm,
-- invalid_properties, invalid_consents, invalid_consent, consent_required,
-- invalid_attempt (a tentativa já pertence a outra pessoa);
-- rate_limited (54000): 10 avaliações por contato em 24 h.
--
-- Idempotente: pode rodar de novo sem erro.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. attempt_ref
-- ---------------------------------------------------------------------
alter table public.assessments
  add column if not exists attempt_ref uuid;

-- Tabela pequena e a migration roda em transação: CREATE INDEX comum.
create unique index if not exists assessments_attempt_ref_key
  on public.assessments (attempt_ref) where attempt_ref is not null;

comment on column public.assessments.attempt_ref is
  'UUID da tentativa, gerado no navegador ao chegar no resultado. Único: reenviar a mesma tentativa não duplica (save_enneagram_result).';

-- ---------------------------------------------------------------------
-- 2. Evento result_saved (promove o contato a test_completed; não é etapa do funil)
-- ---------------------------------------------------------------------
insert into public.event_types (name, description, funnel_stage, funnel_order, touches_contact) values
  ('result_saved', 'Resultado do teste gravado no banco (cartão preenchido, com consentimento)', 'test_completed', null, true)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------
-- 3. RPC save_enneagram_result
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
  p_properties       jsonb default '{}'::jsonb
)
returns table (contact_id bigint, assessment_id bigint)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  c_instrument   constant text    := 'enneagram_v1';   -- a regex de instrument não aceita hífen
  c_daily_limit  constant integer := 10;
  c_allowed      constant text[]  := array['terms', 'privacy', 'assessment_storage', 'whatsapp_messages', 'ai_memory', 'marketing'];
  c_required     constant text[]  := array['terms', 'privacy', 'assessment_storage'];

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

  v_contact_id    bigint;
  v_is_new        boolean;
  v_old_phone     text;
  v_user_id       uuid;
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

  -- 3. Contato (upsert por e-mail, UTM, evento lead_captured) --------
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
  select c.phone, c.user_id
    into v_old_phone, v_user_id
    from public.crm_contacts c
   where c.id = v_contact_id
     for update;

  -- O telefone informado agora vence (é o que a pessoa usará para entrar no Guia).
  -- Só troca se a chave de comparação difere: mudar só a formatação não é troca.
  -- A troca fica no audit_log (trigger de crm_contacts, valor redigido) e no evento.
  if public.phone_match_key(v_old_phone) is distinct from public.phone_match_key(v_phone) then
    update public.crm_contacts c set phone = v_phone where c.id = v_contact_id;
    v_phone_changed := true;
  end if;

  -- 4. Limite por contato (contenção real contra abuso; o limite por IP é fraco) --
  select count(*)
    into v_recent
    from public.assessments a
   where a.contact_id = v_contact_id
     and a.instrument = c_instrument
     and a.created_at > now() - interval '24 hours';
  if v_recent >= c_daily_limit then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  -- 5. Avaliação e resultado ----------------------------------------
  -- user_id preenchido quando o contato já tem conta: a policy assessments_select_own
  -- (user_id = auth.uid()) deixa o cliente ver o próprio resultado.
  insert into public.assessments (
    contact_id, user_id, anonymous_id, instrument, status,
    completed_at, answered_count, answers, attempt_ref
  )
  values (
    v_contact_id, v_user_id, p_attempt_ref::text, c_instrument, 'completed',
    now(), v_answer_count, p_answers, p_attempt_ref
  )
  returning id into v_assessment_id;

  insert into public.assessment_results (assessment_id, scores, primary_type, scoring_version)
  values (v_assessment_id, p_scores, p_primary_type, p_scoring_version);

  -- 6. Consentimentos (ledger append-only, versão do texto, origem do cartão) --
  insert into public.consents (contact_id, consent_type, document_version, granted, source)
  select v_contact_id,
         (e.value ->> 'consent_type')::public.consent_type,
         left(e.value ->> 'document_version', 40),
         (e.value ->> 'granted')::boolean,
         'eneagrama_card'
    from jsonb_array_elements(v_consents) e;

  -- 7. Evento result_saved (o trigger events_after_insert sobe o estágio a test_completed) --
  perform public.track_event(
    'result_saved',
    p_anonymous_id => p_attempt_ref::text,
    p_contact_id   => v_contact_id,
    p_user_id      => v_user_id,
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

revoke all on function public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb)
  to service_role;

comment on function public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb) is
  'Grava contato, avaliação, resultado, consentimentos e evento result_saved numa transação (só service_role). Idempotente por attempt_ref. Exige terms, privacy e assessment_storage concedidos.';

-- ---------------------------------------------------------------------
-- 4. Menor privilégio: a escrita do teste é só pela RPC (definer)
-- ---------------------------------------------------------------------
revoke insert, update on table public.assessments from service_role;
revoke insert on table public.assessment_results from service_role;

commit;
