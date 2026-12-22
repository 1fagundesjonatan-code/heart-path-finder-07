-- Verificação por envio, revogação por token e ajustes do admin (migration 20261222000400).
-- Fecha o crítico do review da 0300: verify_contact_consents promovia tudo o que estava
-- pendente no contato; agora só o envio (attempt_ref) cujo telefone foi verificado.
-- Plano: docs/agent/assessment-persistence-plan.md (seção 5.3.1).
-- Pré-requisito: as migrations 20261222* (0100 a 0400) aplicadas.
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com exceção 'FAIL ...'.
-- Dados do teste usam e-mails @test.invalid e telefones DDD 98 (95555-3xxx).

begin;

-- ---------------------------------------------------------------------
-- Helpers (pg_temp)
-- ---------------------------------------------------------------------
create function pg_temp.vbs_answers() returns jsonb
language sql as $$
  select jsonb_agg(jsonb_build_array(i, 1 + (i % 5)) order by i) from generate_series(1, 162) i
$$;

create function pg_temp.vbs_scores(p_top integer) returns jsonb
language sql as $$
  select jsonb_object_agg(t::text, case when t = p_top then 80 else 40 + t end) from generate_series(1, 9) t
$$;

create function pg_temp.vbs_consents(p_ai boolean, p_mkt boolean) returns jsonb
language sql as $$
  select jsonb_build_array(
    jsonb_build_object('consent_type', 'terms',              'document_version', 'v1', 'granted', true),
    jsonb_build_object('consent_type', 'privacy',            'document_version', 'v1', 'granted', true),
    jsonb_build_object('consent_type', 'assessment_storage', 'document_version', 'v1', 'granted', true),
    jsonb_build_object('consent_type', 'whatsapp_messages',  'document_version', 'v1', 'granted', true),
    jsonb_build_object('consent_type', 'ai_memory',          'document_version', 'v1', 'granted', p_ai),
    jsonb_build_object('consent_type', 'marketing',          'document_version', 'v1', 'granted', p_mkt)
  )
$$;

create function pg_temp.vbs_save(
  p_attempt uuid, p_email text, p_phone text, p_top integer, p_ai boolean, p_mkt boolean
) returns table (contact_id bigint, assessment_id bigint)
language plpgsql as $$
begin
  return query
  select * from public.save_enneagram_result(
    p_attempt, p_email, 'Teste Envio', p_phone,
    pg_temp.vbs_answers(), pg_temp.vbs_scores(p_top), p_top::text, 'enneagram-v1',
    '{}'::jsonb, pg_temp.vbs_consents(p_ai, p_mkt), '{}'::jsonb, null
  );
end $$;

create function pg_temp.vbs_uuid(p_n integer) returns uuid
language sql as $$ select ('e0000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid $$;

create function pg_temp.vbs_expect(p_sql text) returns text
language plpgsql as $$
begin
  execute p_sql;
  return 'OK';
exception when others then
  return sqlstate || ':' || sqlerrm;
end $$;

-- ---------------------------------------------------------------------
-- 1. Estrutura, privilégios e defaults
-- ---------------------------------------------------------------------
do $$
declare
  v_ver constant text := 'public.verify_assessment_submission(uuid, text, text)';
  v_iss constant text := 'public.issue_consent_revocation_token(bigint, public.consent_type[], interval)';
  v_rev constant text := 'public.revoke_contact_consent_by_token(text)';
  v_f   text;
  v_res text;
begin
  if (select column_default from information_schema.columns
       where table_schema = 'public' and table_name = 'assessments' and column_name = 'verified_at') is not null then
    raise exception 'FAIL assessments.verified_at ainda tem default';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'assessments' and column_name = 'submitted_phone_hash')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'consents' and column_name = 'attempt_ref') then
    raise exception 'FAIL colunas submitted_phone_hash/attempt_ref ausentes';
  end if;
  if to_regprocedure('public.verify_contact_consents(bigint, text)') is not null then
    raise exception 'FAIL verify_contact_consents ainda existe';
  end if;
  raise notice 'PASS verified_at sem default, colunas de amarracao do envio e funcao antiga removida';

  foreach v_f in array array[v_ver, v_iss, v_rev] loop
    if has_function_privilege('anon', v_f, 'execute') or has_function_privilege('authenticated', v_f, 'execute')
       or has_function_privilege('public', v_f, 'execute') or not has_function_privilege('service_role', v_f, 'execute') then
      raise exception 'FAIL grants: % so para service_role', v_f;
    end if;
  end loop;
  set local role anon;
  v_res := pg_temp.vbs_expect($q$select * from public.verify_assessment_submission('e0000000-0000-4000-8000-000000000001', '(98) 95555-3099', 'whatsapp_otp')$q$);
  reset role;
  if v_res not like '42501:%' then raise exception 'FAIL anon executou verify_assessment_submission: %', v_res; end if;
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000f1"}', true);
  set local role authenticated;
  v_res := pg_temp.vbs_expect($q$select * from public.verify_assessment_submission('e0000000-0000-4000-8000-000000000001', '(98) 95555-3099', 'whatsapp_otp')$q$);
  if v_res not like '42501:%' then reset role; raise exception 'FAIL authenticated executou verify_assessment_submission: %', v_res; end if;
  v_res := pg_temp.vbs_expect($q$select public.revoke_contact_consent_by_token(repeat('a', 64))$q$);
  if v_res not like '42501:%' then reset role; raise exception 'FAIL authenticated executou revoke_contact_consent_by_token: %', v_res; end if;
  v_res := pg_temp.vbs_expect($q$select public.issue_consent_revocation_token(1, array['marketing']::public.consent_type[])$q$);
  if v_res not like '42501:%' then reset role; raise exception 'FAIL authenticated executou issue_consent_revocation_token: %', v_res; end if;
  reset role;
  raise notice 'PASS as 3 RPCs so executam como service_role (anon e authenticated barrados de verdade)';

  if has_table_privilege('anon', 'public.consent_revocation_tokens', 'select') or has_table_privilege('authenticated', 'public.consent_revocation_tokens', 'select')
     or has_table_privilege('service_role', 'public.consent_revocation_tokens', 'select')
     or has_table_privilege('service_role', 'public.consent_revocation_tokens', 'insert')
     or has_table_privilege('service_role', 'public.consent_revocation_tokens', 'update') then
    raise exception 'FAIL consent_revocation_tokens acessivel';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'consent_revocation_tokens'
              and column_name not in ('id', 'token_hash', 'contact_id', 'consent_types', 'created_at', 'expires_at', 'used_at')) then
    raise exception 'FAIL consent_revocation_tokens com coluna inesperada (token em claro?)';
  end if;
  raise notice 'PASS consent_revocation_tokens so tem hash e nenhum papel de aplicacao acessa';
end $$;

-- ---------------------------------------------------------------------
-- 2. O ataque do review: e-mail da vítima + telefone do atacante
--    Vítima: contato com telefone P_V, ai_memory e avaliação (tipo 5) VERIFICADOS.
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  v_res text;
  r record;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  -- vitima legitima: envia e verifica o proprio telefone
  select contact_id into v_c from pg_temp.vbs_save(pg_temp.vbs_uuid(1), 'vbs-vitima@test.invalid', '(98) 95555-3001', 5, true, false);
  select * into r from public.verify_assessment_submission(pg_temp.vbs_uuid(1), '(98) 95555-3001', 'whatsapp_otp');
  if r.consents_verified <> 6 or r.assessments_verified <> 1 then reset role; raise exception 'FAIL setup da vitima: %', r; end if;

  -- atacante: e-mail da vitima, telefone dele (P_A), ai_memory e marketing concedidos, tipo 8
  perform pg_temp.vbs_save(pg_temp.vbs_uuid(2), 'vbs-vitima@test.invalid', '(98) 95555-3002', 8, true, true);

  -- (1) o atacante "verifica" o PROPRIO telefone no envio dele: barrado, o contato nao e dele
  v_res := pg_temp.vbs_expect(format($q$select * from public.verify_assessment_submission(%L, '(98) 95555-3002', 'whatsapp_otp')$q$, pg_temp.vbs_uuid(2)));
  if v_res not like '22023:contact_phone_mismatch%' then reset role; raise exception 'FAIL atacante verificou o proprio envio no contato da vitima: %', v_res; end if;
  -- (2) tenta promover o envio da vitima com o telefone dele
  v_res := pg_temp.vbs_expect(format($q$select * from public.verify_assessment_submission(%L, '(98) 95555-3002', 'whatsapp_otp')$q$, pg_temp.vbs_uuid(1)));
  if v_res not like '22023:phone_mismatch%' then reset role; raise exception 'FAIL telefone do atacante promoveu envio da vitima: %', v_res; end if;
  -- (3) tenta o envio dele com o telefone da vitima (ele nao tem o telefone dela)
  v_res := pg_temp.vbs_expect(format($q$select * from public.verify_assessment_submission(%L, '(98) 95555-3001', 'whatsapp_otp')$q$, pg_temp.vbs_uuid(2)));
  if v_res not like '22023:phone_mismatch%' then reset role; raise exception 'FAIL telefone da vitima promoveu envio do atacante: %', v_res; end if;

  -- nada mudou: o Guia da vitima segue com o tipo 5 e o dele nao reconhece nada
  select * into r from public.voice_caller_assessment('(98) 95555-3001');
  if r.primary_type is distinct from 5 then reset role; raise exception 'FAIL Guia da vitima alterado pelo atacante: %', r; end if;
  if (select count(*) from public.voice_caller_assessment('(98) 95555-3002')) <> 0 then
    reset role; raise exception 'FAIL o telefone do atacante passou a ser reconhecido';
  end if;
  reset role;
  -- o contato segue com o telefone da vitima; nada do atacante vale
  if public.phone_match_key((select phone from public.crm_contacts where id = v_c)) is distinct from public.phone_match_key('(98) 95555-3001') then
    raise exception 'FAIL o envio do atacante trocou o telefone do contato';
  end if;
  -- marketing da vitima segue recusado (o do atacante e pendente), e as 6 linhas + a avaliacao dele seguem pendentes
  if public.has_active_consent(v_c, 'marketing') then raise exception 'FAIL marketing do atacante valeu'; end if;
  if (select count(*) from public.consents where attempt_ref = pg_temp.vbs_uuid(2) and verified_at is null) <> 6
     or (select count(*) from public.assessments where attempt_ref = pg_temp.vbs_uuid(2) and verified_at is not null) <> 0 then
    raise exception 'FAIL linhas do atacante foram promovidas';
  end if;
  raise notice 'PASS ataque: e-mail da vitima + telefone do atacante nao promove nada e nao muda o Guia da vitima';
end $$;

-- ---------------------------------------------------------------------
-- 3. Contato sem dado verificado (e-mail de quem nunca verificou): só o envio verificado é promovido
--    Legítimo L (telefone P_V) fica pendente; o atacante X (e-mail igual, telefone P_A) verifica o dele.
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  r record;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select contact_id into v_c from pg_temp.vbs_save(pg_temp.vbs_uuid(10), 'vbs-quase@test.invalid', '(98) 95555-3010', 5, true, true);
  perform pg_temp.vbs_save(pg_temp.vbs_uuid(11), 'vbs-quase@test.invalid', '(98) 95555-3011', 8, true, false);
  select * into r from public.verify_assessment_submission(pg_temp.vbs_uuid(11), '(98) 95555-3011', 'whatsapp_otp');
  if r.consents_verified <> 6 or r.assessments_verified <> 1 then reset role; raise exception 'FAIL contagem: %', r; end if;
  reset role;
  -- so as linhas do envio 11 foram promovidas; as do envio 10 (outro telefone) seguem pendentes
  if (select count(*) from public.consents where attempt_ref = pg_temp.vbs_uuid(10) and verified_at is null) <> 6
     or (select count(*) from public.consents where attempt_ref = pg_temp.vbs_uuid(11) and verified_at is not null) <> 6
     or (select count(*) from public.assessments where attempt_ref = pg_temp.vbs_uuid(10) and verified_at is not null) <> 0
     or (select count(*) from public.assessments where attempt_ref = pg_temp.vbs_uuid(11) and verified_at is not null) <> 1 then
    raise exception 'FAIL a promocao nao ficou restrita ao envio verificado';
  end if;
  -- e nenhuma linha de outro contato foi tocada
  if exists (select 1 from public.consents k where k.contact_id <> v_c and k.attempt_ref in (pg_temp.vbs_uuid(10), pg_temp.vbs_uuid(11))) then
    raise exception 'FAIL linha de outro contato com attempt_ref deste teste';
  end if;
  raise notice 'PASS so as linhas do envio verificado sao promovidas; o pendente do outro telefone fica como esta';
end $$;

-- ---------------------------------------------------------------------
-- 4. Caminho legítimo: promove, é idempotente, não vincula user_id; envio legado sem hash nunca confere
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  v_a bigint;
  r record;
  v_res text;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select contact_id, assessment_id into v_c, v_a from pg_temp.vbs_save(pg_temp.vbs_uuid(20), 'vbs-legit@test.invalid', '(98) 95555-3020', 3, true, true);
  if (select count(*) from public.voice_caller_assessment('(98) 95555-3020')) <> 0 then reset role; raise exception 'FAIL Guia reconheceu antes da verificacao'; end if;
  -- telefone verificado em outro formato (com 55): mesma phone_match_key
  select * into r from public.verify_assessment_submission(pg_temp.vbs_uuid(20), '+55 98 95555-3020', 'whatsapp_otp');
  if r.consents_verified <> 6 or r.assessments_verified <> 1 then reset role; raise exception 'FAIL promocao legitima: %', r; end if;
  select * into r from public.voice_caller_assessment('(98) 95555-3020');
  if r.primary_type is distinct from 3 then reset role; raise exception 'FAIL Guia apos verificar: %', r; end if;
  -- idempotente, quantas vezes for
  for i in 1..3 loop
    select * into r from public.verify_assessment_submission(pg_temp.vbs_uuid(20), '(98) 95555-3020', 'whatsapp_otp');
    if r.consents_verified <> 0 or r.assessments_verified <> 0 then reset role; raise exception 'FAIL nao idempotente: %', r; end if;
  end loop;
  reset role;
  if not public.has_active_consent(v_c, 'ai_memory') or not public.has_active_consent(v_c, 'marketing') then
    raise exception 'FAIL consentimentos do envio verificado nao valem';
  end if;
  if (select user_id from public.assessments where id = v_a) is not null then raise exception 'FAIL a verificacao vinculou user_id'; end if;
  if (select min(verification_method) from public.consents where attempt_ref = pg_temp.vbs_uuid(20)) <> 'whatsapp_otp' then
    raise exception 'FAIL metodo nao registrado';
  end if;
  raise notice 'PASS caminho legitimo promove consentimentos e avaliacao, e idempotente, sem user_id';

  -- envio sem submitted_phone_hash (criado antes da 0400): nunca confere (fail-closed)
  insert into public.assessments (contact_id, anonymous_id, instrument, status, completed_at, attempt_ref)
  values (v_c, 'legado-01', 'enneagram_v1', 'completed', now(), pg_temp.vbs_uuid(21));
  if (select verified_at from public.assessments where attempt_ref = pg_temp.vbs_uuid(21)) is not null then
    raise exception 'FAIL insert direto nasceu verificado (default)';
  end if;
  set local role service_role;
  v_res := pg_temp.vbs_expect(format($q$select * from public.verify_assessment_submission(%L, '(98) 95555-3020', 'whatsapp_otp')$q$, pg_temp.vbs_uuid(21)));
  reset role;
  if v_res not like '22023:phone_mismatch%' then raise exception 'FAIL envio legado sem hash foi aceito: %', v_res; end if;
  raise notice 'PASS insert sem verified_at nasce pendente e envio sem hash nao e verificavel';
end $$;

-- ---------------------------------------------------------------------
-- 5. Revogação por token
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  v_other bigint;
  v_tok text;
  v_tok2 text;
  r record;
  v_res text;
  v_n integer;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select contact_id into v_c from pg_temp.vbs_save(pg_temp.vbs_uuid(30), 'vbs-revoga@test.invalid', '(98) 95555-3030', 4, true, true);
  perform public.verify_assessment_submission(pg_temp.vbs_uuid(30), '(98) 95555-3030', 'whatsapp_otp');
  select contact_id into v_other from pg_temp.vbs_save(pg_temp.vbs_uuid(31), 'vbs-outro@test.invalid', '(98) 95555-3031', 4, true, true);
  perform public.verify_assessment_submission(pg_temp.vbs_uuid(31), '(98) 95555-3031', 'whatsapp_otp');

  v_tok := public.issue_consent_revocation_token(v_c, array['marketing', 'ai_memory']::public.consent_type[]);
  reset role;
  if v_tok !~ '^[0-9a-f]{64}$' then raise exception 'FAIL formato do token'; end if;
  -- so o hash fica no banco, e a validade padrao e 90 dias
  if (select count(*) from public.consent_revocation_tokens where token_hash = v_tok) <> 0
     or (select count(*) from public.consent_revocation_tokens where token_hash = encode(sha256(convert_to(v_tok, 'UTF8')), 'hex')) <> 1 then
    raise exception 'FAIL token em claro no banco ou hash ausente';
  end if;
  if (select expires_at - created_at from public.consent_revocation_tokens where token_hash = encode(sha256(convert_to(v_tok, 'UTF8')), 'hex')) <> interval '90 days' then
    raise exception 'FAIL validade padrao';
  end if;
  raise notice 'PASS token de 64 hex, so o sha256 no banco, validade padrao de 90 dias';

  if not public.has_active_consent(v_c, 'marketing') or not public.has_active_consent(v_c, 'ai_memory') then
    raise exception 'FAIL pre-condicao: consentimentos deveriam estar ativos';
  end if;

  set local role service_role;
  select * into r from public.revoke_contact_consent_by_token(v_tok);
  reset role;
  if r.contact_id <> v_c or not (r.revoked @> array['marketing', 'ai_memory']::public.consent_type[]) or cardinality(r.revoked) <> 2 then
    raise exception 'FAIL retorno da revogacao: %', r;
  end if;
  if public.has_active_consent(v_c, 'marketing') or public.has_active_consent(v_c, 'ai_memory') then
    raise exception 'FAIL a revogacao por token nao valeu (has_active_consent)';
  end if;
  -- o que nao estava no token segue valendo; outro contato intacto
  if not public.has_active_consent(v_c, 'whatsapp_messages') or not public.has_active_consent(v_c, 'terms') then
    raise exception 'FAIL a revogacao tocou tipos fora do token';
  end if;
  if not public.has_active_consent(v_other, 'marketing') or not public.has_active_consent(v_other, 'ai_memory') then
    raise exception 'FAIL a revogacao tocou outro contato';
  end if;
  -- a revogacao nasce verificada (a posse do token comprova o canal) e o Guia deixa de reconhecer
  if (select count(*) from public.consents where contact_id = v_c and source = 'revocation_token' and granted = false
        and verified_at is not null and verification_method = 'revocation_token') <> 2 then
    raise exception 'FAIL linhas de revogacao verificadas';
  end if;
  set local role service_role;
  if (select count(*) from public.voice_caller_assessment('(98) 95555-3030')) <> 0 then reset role; raise exception 'FAIL Guia segue reconhecendo apos revogar ai_memory'; end if;

  -- uso unico: a segunda chamada falha, sem gravar nada novo
  select count(*) into v_n from public.consents where contact_id = v_c;
  v_res := pg_temp.vbs_expect(format($q$select * from public.revoke_contact_consent_by_token(%L)$q$, v_tok));
  reset role;
  if v_res not like '22023:invalid_token%' then raise exception 'FAIL token reutilizado: %', v_res; end if;
  if (select count(*) from public.consents where contact_id = v_c) <> v_n then raise exception 'FAIL reuso gravou linhas'; end if;
  raise notice 'PASS revogacao por token: verificada, so os tipos do token, uso unico';

  -- formatos invalidos, token inexistente e vencido dao a MESMA resposta
  set local role service_role;
  v_res := pg_temp.vbs_expect($q$select * from public.revoke_contact_consent_by_token(null)$q$);
  if v_res not like '22023:invalid_token%' then reset role; raise exception 'FAIL token nulo: %', v_res; end if;
  v_res := pg_temp.vbs_expect($q$select * from public.revoke_contact_consent_by_token('abc')$q$);
  if v_res not like '22023:invalid_token%' then reset role; raise exception 'FAIL token curto: %', v_res; end if;
  v_res := pg_temp.vbs_expect($q$select * from public.revoke_contact_consent_by_token(repeat('0', 64))$q$);
  if v_res not like '22023:invalid_token%' then reset role; raise exception 'FAIL token inexistente: %', v_res; end if;
  v_tok2 := public.issue_consent_revocation_token(v_other, array['marketing']::public.consent_type[], interval '2 hours');
  reset role;
  update public.consent_revocation_tokens
     set created_at = now() - interval '3 hours', expires_at = now() - interval '1 hour'
   where token_hash = encode(sha256(convert_to(v_tok2, 'UTF8')), 'hex');
  set local role service_role;
  v_res := pg_temp.vbs_expect(format($q$select * from public.revoke_contact_consent_by_token(%L)$q$, v_tok2));
  reset role;
  if v_res not like '22023:invalid_token%' then raise exception 'FAIL token vencido: %', v_res; end if;
  if not public.has_active_consent(v_other, 'marketing') then raise exception 'FAIL token vencido revogou'; end if;
  raise notice 'PASS token nulo, malformado, inexistente e vencido dao invalid_token sem efeito';

  -- validacao da emissao
  set local role service_role;
  v_res := pg_temp.vbs_expect(format($q$select public.issue_consent_revocation_token(%s, array['terms']::public.consent_type[])$q$, v_c));
  if v_res not like '22023:invalid_consent_types%' then reset role; raise exception 'FAIL emitiu para terms: %', v_res; end if;
  v_res := pg_temp.vbs_expect(format($q$select public.issue_consent_revocation_token(%s, array[]::public.consent_type[])$q$, v_c));
  if v_res not like '22023:invalid_consent_types%' then reset role; raise exception 'FAIL emitiu sem tipos: %', v_res; end if;
  v_res := pg_temp.vbs_expect(format($q$select public.issue_consent_revocation_token(%s, array['marketing', 'marketing']::public.consent_type[])$q$, v_c));
  if v_res not like '22023:invalid_consent_types%' then reset role; raise exception 'FAIL emitiu com tipo repetido: %', v_res; end if;
  v_res := pg_temp.vbs_expect(format($q$select public.issue_consent_revocation_token(%s, array['marketing']::public.consent_type[], interval '400 days')$q$, v_c));
  if v_res not like '22023:invalid_ttl%' then reset role; raise exception 'FAIL ttl longo demais: %', v_res; end if;
  v_res := pg_temp.vbs_expect(format($q$select public.issue_consent_revocation_token(%s, array['marketing']::public.consent_type[], interval '1 minute')$q$, v_c));
  if v_res not like '22023:invalid_ttl%' then reset role; raise exception 'FAIL ttl curto demais: %', v_res; end if;
  v_res := pg_temp.vbs_expect($q$select public.issue_consent_revocation_token(999999999, array['marketing']::public.consent_type[])$q$);
  if v_res not like '22023:contact_not_found%' then reset role; raise exception 'FAIL contato inexistente: %', v_res; end if;
  -- teto de tokens ativos por contato
  for i in 1..20 loop
    perform public.issue_consent_revocation_token(v_other, array['marketing']::public.consent_type[]);
  end loop;
  v_res := pg_temp.vbs_expect(format($q$select public.issue_consent_revocation_token(%s, array['marketing']::public.consent_type[])$q$, v_other));
  reset role;
  if v_res not like '54000:too_many_tokens%' then raise exception 'FAIL teto de tokens ativos: %', v_res; end if;
  raise notice 'PASS emissao valida tipos, validade e teto de tokens ativos';
end $$;

-- ---------------------------------------------------------------------
-- 6. A revogação vence um consentimento pendente MAIS ANTIGO que seja promovido depois
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  v_tok text;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select contact_id into v_c from pg_temp.vbs_save(pg_temp.vbs_uuid(40), 'vbs-sombra@test.invalid', '(98) 95555-3040', 6, true, true);
  -- ainda pendente: a pessoa recebe uma mensagem (de outro canal) e pede para parar antes de verificar o cartao
  v_tok := public.issue_consent_revocation_token(v_c, array['ai_memory', 'marketing']::public.consent_type[]);
  perform public.revoke_contact_consent_by_token(v_tok);
  perform public.verify_assessment_submission(pg_temp.vbs_uuid(40), '(98) 95555-3040', 'whatsapp_otp');
  if (select count(*) from public.voice_caller_assessment('(98) 95555-3040')) <> 0 then reset role; raise exception 'FAIL promover o pendente antigo reativou ai_memory'; end if;
  reset role;
  if public.has_active_consent(v_c, 'ai_memory') or public.has_active_consent(v_c, 'marketing') then
    raise exception 'FAIL consentimento pendente antigo sobrepos a revogacao';
  end if;
  if not public.has_active_consent(v_c, 'terms') then raise exception 'FAIL o resto do envio deveria valer'; end if;
  raise notice 'PASS a revogacao sombreia o pendente mais antigo promovido depois';
end $$;

-- ---------------------------------------------------------------------
-- 7. Admin: verified_at nos consentimentos e só avaliação verificada
-- ---------------------------------------------------------------------
do $$
declare
  v_admin constant uuid := 'e1000000-0000-0000-0000-000000000001';
  v_client constant uuid := 'e1000000-0000-0000-0000-000000000011';
  v_c bigint;
  v_a bigint;
  v_d jsonb;
  r record;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at)
  values (v_admin,  'vbs-admin@test.invalid',  'authenticated', 'authenticated', '{"full_name":"VBS Admin"}', now()),
         (v_client, 'vbs-client@test.invalid', 'authenticated', 'authenticated', '{"full_name":"VBS Cliente"}', now());
  insert into public.user_roles (user_id, role) values (v_admin, 'admin') on conflict (user_id, role) do nothing;
  select id into v_c from public.crm_contacts where user_id = v_client;
  if v_c is null then raise exception 'FAIL contato do cliente nao criado'; end if;

  -- consentimento de compartilhar verificado + um marketing pendente
  insert into public.consents (contact_id, consent_type, document_version, granted)
  values (v_c, 'enneagram_profile_share', 'v1', true), (v_c, 'marketing', 'v1', true);
  update public.consents set verified_at = now(), verification_method = 'legacy_backfill'
   where contact_id = v_c and consent_type = 'enneagram_profile_share';

  -- avaliacao concluida PENDENTE (sem verified_at, sem default)
  insert into public.assessments (user_id, contact_id, instrument, status, completed_at)
  values (v_client, v_c, 'enneagram_v1', 'completed', now()) returning id into v_a;
  insert into public.assessment_results (assessment_id, scores, primary_type, scoring_version)
  values (v_a, '{"6": 90}', '6', 'v1');

  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', v_admin), true);
  set local role authenticated;
  select * into r from public.admin_list_clients('vbs-client@');
  v_d := public.admin_client_detail(v_client);
  reset role;
  if r.contact_id is distinct from v_c then raise exception 'FAIL cliente nao listado'; end if;
  if r.primary_type is not null or r.assessment_completed_at is not null then
    raise exception 'FAIL lista mostrou tipo de avaliacao NAO verificada: %', r;
  end if;
  if (v_d -> 'enneagram') is not null and jsonb_typeof(v_d -> 'enneagram') <> 'null' then
    raise exception 'FAIL detalhe mostrou avaliacao NAO verificada: %', v_d -> 'enneagram';
  end if;
  if (select count(*) from jsonb_array_elements(v_d -> 'consents') e where e.value ? 'verified_at') <> 2 then
    raise exception 'FAIL consents sem a chave verified_at: %', v_d -> 'consents';
  end if;
  if (select e.value ->> 'verified_at' from jsonb_array_elements(v_d -> 'consents') e where e.value ->> 'consent_type' = 'marketing') is not null
     or (select e.value ->> 'verified_at' from jsonb_array_elements(v_d -> 'consents') e where e.value ->> 'consent_type' = 'enneagram_profile_share') is null then
    raise exception 'FAIL verified_at errado nos consentimentos: %', v_d -> 'consents';
  end if;
  raise notice 'PASS admin: avaliacao pendente nao aparece e consents traz verified_at (null = pendente)';

  -- verificada: passa a aparecer
  update public.assessments set verified_at = now() where id = v_a;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', v_admin), true);
  set local role authenticated;
  select * into r from public.admin_list_clients('vbs-client@');
  v_d := public.admin_client_detail(v_client);
  reset role;
  if r.primary_type is distinct from '6' or (v_d -> 'enneagram' ->> 'primary_type') is distinct from '6' then
    raise exception 'FAIL avaliacao verificada nao apareceu: % / %', r, v_d -> 'enneagram';
  end if;
  raise notice 'PASS admin: avaliacao verificada aparece na lista e no detalhe';
end $$;

rollback;
