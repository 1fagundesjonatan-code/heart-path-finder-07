-- Verificação de consentimento/avaliação, limites por IP-hash e telefone, dedupe de
-- test_completed (migration 20261222000300). Fecha C1, C2, M3 e M4 do review do cartão.
-- Plano: docs/agent/assessment-persistence-plan.md (seção 5.3.1).
-- Pré-requisito: as migrations 20261222* (0100 a 0400) aplicadas; a promoção é por envio
-- (verify_assessment_submission). O ataque e a revogação têm teste próprio: assessment_verification_by_submission.test.sql.
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com exceção 'FAIL ...'.
-- Dados do teste usam e-mails @test.invalid e telefones DDD 98 (95555-xxxx).

begin;

-- ---------------------------------------------------------------------
-- Helpers (pg_temp)
-- ---------------------------------------------------------------------
create function pg_temp.sev_answers() returns jsonb
language sql as $$
  select jsonb_agg(jsonb_build_array(i, 1 + (i % 5)) order by i) from generate_series(1, 162) i
$$;

create function pg_temp.sev_scores(p_top integer) returns jsonb
language sql as $$
  select jsonb_object_agg(t::text, case when t = p_top then 80 else 40 + t end) from generate_series(1, 9) t
$$;

create function pg_temp.sev_consents(p_ai boolean, p_mkt boolean) returns jsonb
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

-- p_ip: hash (64 hex) ou null. Devolve contact_id, assessment_id.
create function pg_temp.sev_save(
  p_attempt uuid, p_email text, p_phone text, p_top integer, p_ai boolean, p_mkt boolean, p_ip text default null
) returns table (contact_id bigint, assessment_id bigint)
language plpgsql as $$
begin
  return query
  select * from public.save_enneagram_result(
    p_attempt, p_email, 'Teste Verificacao', p_phone,
    pg_temp.sev_answers(), pg_temp.sev_scores(p_top), p_top::text, 'enneagram-v1',
    '{}'::jsonb, pg_temp.sev_consents(p_ai, p_mkt), '{}'::jsonb, p_ip
  );
end $$;

-- UUID determinístico por inteiro
create function pg_temp.sev_uuid(p_n integer) returns uuid
language sql as $$ select ('d0000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid $$;

-- hash de 64 hex a partir de um rótulo
create function pg_temp.sev_hash(p_label text) returns text
language sql as $$ select encode(sha256(convert_to(p_label, 'UTF8')), 'hex') $$;

-- Erro esperado: 'sqlstate:mensagem|detalhe' (ou 'OK')
create function pg_temp.sev_expect(p_sql text) returns text
language plpgsql as $$
declare v_detail text;
begin
  execute p_sql;
  return 'OK';
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return sqlstate || ':' || sqlerrm || '|' || coalesce(v_detail, '');
end $$;

-- ---------------------------------------------------------------------
-- 1. Estrutura e privilégios
-- ---------------------------------------------------------------------
do $$
declare
  v_new constant text := 'public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text)';
  v_ver constant text := 'public.verify_assessment_submission(uuid, text, text)';
  v_res text;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'consents' and column_name = 'verified_at')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'consents' and column_name = 'verification_method')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'assessments' and column_name = 'verified_at')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'event_types' and column_name = 'dedupe_by_anonymous') then
    raise exception 'FAIL colunas de verificacao/dedupe ausentes';
  end if;
  if not exists (select 1 from public.event_types where name = 'test_completed' and dedupe_by_anonymous)
     or exists (select 1 from public.event_types where name <> 'test_completed' and dedupe_by_anonymous) then
    raise exception 'FAIL dedupe_by_anonymous deveria valer so para test_completed';
  end if;
  -- a assinatura antiga (11 argumentos) nao existe mais
  if to_regprocedure('public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb)') is not null then
    raise exception 'FAIL assinatura antiga da RPC ainda existe';
  end if;
  if to_regprocedure('public.verify_contact_consents(bigint, text)') is not null then
    raise exception 'FAIL verify_contact_consents (promocao por contato) ainda existe';
  end if;
  raise notice 'PASS colunas novas, dedupe so em test_completed e assinaturas antigas removidas';

  if has_function_privilege('anon', v_new, 'execute') or has_function_privilege('authenticated', v_new, 'execute')
     or has_function_privilege('public', v_new, 'execute') or not has_function_privilege('service_role', v_new, 'execute')
     or has_function_privilege('anon', v_ver, 'execute') or has_function_privilege('authenticated', v_ver, 'execute')
     or has_function_privilege('public', v_ver, 'execute') or not has_function_privilege('service_role', v_ver, 'execute') then
    raise exception 'FAIL grants: RPC e verify_assessment_submission so para service_role';
  end if;
  -- chamada real
  set local role anon;
  v_res := pg_temp.sev_expect($q$select * from public.verify_assessment_submission('d0000000-0000-4000-8000-000000000001', '(98) 95555-2099', 'whatsapp_otp')$q$);
  reset role;
  if v_res not like '42501:%' then raise exception 'FAIL anon executou verify_assessment_submission: %', v_res; end if;
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000f1"}', true);
  set local role authenticated;
  v_res := pg_temp.sev_expect($q$select * from public.verify_assessment_submission('d0000000-0000-4000-8000-000000000001', '(98) 95555-2099', 'whatsapp_otp')$q$);
  reset role;
  if v_res not like '42501:%' then raise exception 'FAIL authenticated executou verify_assessment_submission: %', v_res; end if;
  raise notice 'PASS verify_assessment_submission e a RPC v2 so executam como service_role';

  -- o log de envios e inacessivel a qualquer papel de aplicacao
  if has_table_privilege('anon', 'public.assessment_submit_log', 'select') or has_table_privilege('authenticated', 'public.assessment_submit_log', 'select')
     or has_table_privilege('service_role', 'public.assessment_submit_log', 'select')
     or has_table_privilege('service_role', 'public.assessment_submit_log', 'insert') then
    raise exception 'FAIL assessment_submit_log acessivel';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'assessment_submit_log'
              and column_name not in ('id', 'created_at', 'ip_hash', 'phone_hash')) then
    raise exception 'FAIL assessment_submit_log com coluna inesperada (IP/telefone cru?)';
  end if;
  raise notice 'PASS assessment_submit_log so tem hashes e nenhum papel de aplicacao acessa';
end $$;

-- ---------------------------------------------------------------------
-- 2. C1: consentimento e avaliação NÃO verificados não liberam nada
--    Vítima: contato com conta (user_id). O atacante só sabe o e-mail dela.
-- ---------------------------------------------------------------------
do $$
declare
  v_victim_user constant uuid := 'a0000000-0000-0000-0000-0000000000f2';
  v_victim bigint;
  v_assessment bigint;
  r record;
  n integer;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values (v_victim_user, 'sev-vitima@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Vitima Real"}');
  select id into v_victim from public.crm_contacts where user_id = v_victim_user;
  if v_victim is null then
    insert into public.crm_contacts (user_id, full_name, email) values (v_victim_user, 'Vitima Real', 'sev-vitima@test.invalid') returning id into v_victim;
  end if;

  -- atacante: e-mail da vitima, telefone proprio, marca ai_memory e marketing
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select * into r from pg_temp.sev_save(pg_temp.sev_uuid(1), 'sev-vitima@test.invalid', '(98) 95555-2001', 8, true, true);
  reset role;
  v_assessment := r.assessment_id;
  if r.contact_id <> v_victim then raise exception 'FAIL o cenario deveria cair no contato da vitima'; end if;

  -- nenhum consentimento vale (nem ai_memory, nem marketing, nem os demais)
  if public.has_active_consent(v_victim, 'ai_memory') or public.has_active_consent(v_victim, 'marketing')
     or public.has_active_consent(v_victim, 'whatsapp_messages') or public.has_active_consent(v_victim, 'terms')
     or public.has_active_consent(v_victim, 'assessment_storage') then
    raise exception 'FAIL consentimento nao verificado valeu';
  end if;
  if (select count(*) from public.consents where contact_id = v_victim and verified_at is null and verification_method is null) <> 6 then
    raise exception 'FAIL esperadas 6 linhas pendentes';
  end if;

  -- o Guia nao reconhece o tipo (nem pelo telefone do atacante)
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select count(*) into n from public.voice_caller_assessment('(98) 95555-2001');
  reset role;
  if n <> 0 then raise exception 'FAIL voice_caller_assessment devolveu dado nao verificado'; end if;

  -- a avaliacao nao vincula a conta da vitima, que nao a ve
  if (select user_id from public.assessments where id = v_assessment) is not null then
    raise exception 'FAIL avaliacao nao verificada vinculada ao user_id da vitima';
  end if;
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', v_victim_user), true);
  set local role authenticated;
  select count(*) into n from public.assessments where contact_id = v_victim;
  reset role;
  if n <> 0 then raise exception 'FAIL a vitima ve a avaliacao do atacante'; end if;
  raise notice 'PASS C1: consentimento nao verificado nao libera ai_memory/marketing/Guia e a avaliacao nao vincula o user_id da vitima';
end $$;

-- ---------------------------------------------------------------------
-- 3. Envenenamento: o que é pendente não substitui o verificado
--    Dono legítimo: contato com ai_memory VERIFICADO e avaliação VERIFICADA (tipo 5).
--    Atacante envia tipo 8 com o e-mail dele: o Guia segue com o 5.
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  v_as bigint;
  r record;
begin
  insert into public.crm_contacts (full_name, email, phone) values ('Dona Legitima', 'sev-dona@test.invalid', '(98) 95555-2010') returning id into v_c;
  insert into public.consents (contact_id, consent_type, document_version, granted, verified_at, verification_method)
  values (v_c, 'ai_memory', 'v1', true, now(), 'whatsapp_otp');
  insert into public.assessments (contact_id, instrument, status, completed_at, verified_at) values (v_c, 'enneagram_v1', 'completed', now() - interval '1 day', now()) returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type, scoring_version) values (v_as, pg_temp.sev_scores(5), '5', 'enneagram-v1');
  update public.assessments set created_at = now() - interval '1 day' where id = v_as;

  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  -- atacante usa o e-mail da dona e o MESMO telefone (nao ha como trocar sem perder a pendencia)
  perform pg_temp.sev_save(pg_temp.sev_uuid(2), 'sev-dona@test.invalid', '(98) 95555-2010', 8, false, false);
  select * into r from public.voice_caller_assessment('(98) 95555-2010');
  reset role;
  if r.primary_type is distinct from 5 then raise exception 'FAIL avaliacao pendente do atacante substituiu a verificada: %', r; end if;
  -- e uma recusa pendente (ai_memory=false) tambem nao revoga o verificado
  if not public.has_active_consent(v_c, 'ai_memory') then raise exception 'FAIL recusa nao verificada revogou o consentimento'; end if;
  raise notice 'PASS avaliacao e recusa pendentes nao substituem o que ja foi verificado';
end $$;

-- ---------------------------------------------------------------------
-- 4. Troca de telefone: contato com dado verificado não troca o número por envio não verificado
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  v_as bigint;
  r record;
begin
  insert into public.crm_contacts (full_name, email, phone) values ('Fone Protegido', 'sev-fone@test.invalid', '(98) 95555-2020') returning id into v_c;
  insert into public.assessments (contact_id, instrument, status, completed_at, verified_at) values (v_c, 'enneagram_v1', 'completed', now() - interval '2 days', now()) returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type) values (v_as, pg_temp.sev_scores(2), '2');
  update public.assessments set created_at = now() - interval '2 days' where id = v_as;

  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  perform pg_temp.sev_save(pg_temp.sev_uuid(3), 'sev-fone@test.invalid', '(98) 95555-2021', 8, true, false);
  reset role;
  if (select phone from public.crm_contacts where id = v_c) <> '(98) 95555-2020' then
    raise exception 'FAIL envio nao verificado trocou o telefone de contato com dado verificado';
  end if;
  select * into r from public.events where contact_id = v_c and event_name = 'result_saved';
  if (r.properties ->> 'phone_changed')::boolean then raise exception 'FAIL phone_changed verdadeiro sem troca'; end if;
  if not exists (select 1 from public.assessments where attempt_ref = pg_temp.sev_uuid(3)) then
    raise exception 'FAIL a avaliacao pendente deveria ser gravada mesmo sem trocar o telefone';
  end if;
  raise notice 'PASS contato com avaliacao verificada mantem o telefone; o envio fica pendente';
end $$;

-- ---------------------------------------------------------------------
-- 5. Promoção (verify_assessment_submission): libera só o envio verificado, ledger imutável
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  v_res text;
  r record;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  -- duas tentativas pendentes: a 1a com ai_memory=true e marketing=true; a 2a (mais recente) ai_memory=true e marketing=false
  select contact_id into v_c from pg_temp.sev_save(pg_temp.sev_uuid(10), 'sev-promo@test.invalid', '(98) 95555-2030', 3, true, true);
  perform pg_temp.sev_save(pg_temp.sev_uuid(11), 'sev-promo@test.invalid', '(98) 95555-2030', 7, true, false);
  if (select count(*) from public.voice_caller_assessment('(98) 95555-2030')) <> 0 then
    reset role; raise exception 'FAIL antes da promocao o Guia ja reconhecia';
  end if;

  -- verifica SO a 2a tentativa (telefone em outro formato: a chave de comparacao e a mesma)
  select * into r from public.verify_assessment_submission(pg_temp.sev_uuid(11), '+55 98 95555-2030', 'whatsapp_otp');
  if r.consents_verified <> 6 or r.assessments_verified <> 1 then
    reset role; raise exception 'FAIL contagem da promocao: %', r;
  end if;
  reset role;

  -- libera: ai_memory vale; marketing = o da tentativa verificada (false)
  if not public.has_active_consent(v_c, 'ai_memory') or not public.has_active_consent(v_c, 'whatsapp_messages')
     or not public.has_active_consent(v_c, 'terms') or public.has_active_consent(v_c, 'marketing') then
    raise exception 'FAIL estado dos consentimentos apos promocao';
  end if;
  if (select count(*) from public.consents where contact_id = v_c and verified_at is null and attempt_ref = pg_temp.sev_uuid(10)) <> 6
     or (select count(*) from public.consents where contact_id = v_c and verified_at is not null and attempt_ref = pg_temp.sev_uuid(11)) <> 6 then
    raise exception 'FAIL as 6 linhas da 1a tentativa deveriam seguir pendentes e as da 2a verificadas';
  end if;
  if (select count(distinct verification_method) from public.consents where contact_id = v_c and verified_at is not null) <> 1
     or (select min(verification_method) from public.consents where contact_id = v_c and verified_at is not null) <> 'whatsapp_otp' then
    raise exception 'FAIL metodo de verificacao nao registrado';
  end if;
  set local role service_role;
  select * into r from public.voice_caller_assessment('(98) 95555-2030');
  reset role;
  if r.primary_type is distinct from 7 then raise exception 'FAIL Guia apos promocao: %', r; end if;
  if (select count(*) from public.assessments where contact_id = v_c and verified_at is not null) <> 1 then
    raise exception 'FAIL so 1 avaliacao deveria estar verificada';
  end if;
  raise notice 'PASS a promocao libera ai_memory e o tipo no Guia, so do envio verificado';

  -- segunda chamada: nada a promover
  set local role service_role;
  select * into r from public.verify_assessment_submission(pg_temp.sev_uuid(11), '(98) 95555-2030', 'whatsapp_otp');
  reset role;
  if r.consents_verified <> 0 or r.assessments_verified <> 0 then raise exception 'FAIL promocao nao idempotente: %', r; end if;

  -- entradas invalidas
  set local role service_role;
  v_res := pg_temp.sev_expect(format($q$select * from public.verify_assessment_submission(%L, '(98) 95555-2030', 'Metodo Invalido')$q$, pg_temp.sev_uuid(10)));
  if v_res not like '22023:invalid_method%' then reset role; raise exception 'FAIL metodo invalido aceito: %', v_res; end if;
  v_res := pg_temp.sev_expect(format($q$select * from public.verify_assessment_submission(%L, '(98) 95555-2030', null)$q$, pg_temp.sev_uuid(10)));
  if v_res not like '22023:invalid_method%' then reset role; raise exception 'FAIL metodo nulo aceito: %', v_res; end if;
  v_res := pg_temp.sev_expect(format($q$select * from public.verify_assessment_submission(%L, '123', 'whatsapp_otp')$q$, pg_temp.sev_uuid(10)));
  if v_res not like '22023:invalid_phone%' then reset role; raise exception 'FAIL telefone curto aceito: %', v_res; end if;
  v_res := pg_temp.sev_expect($q$select * from public.verify_assessment_submission(null, '(98) 95555-2030', 'whatsapp_otp')$q$);
  if v_res not like '22023:invalid_attempt_ref%' then reset role; raise exception 'FAIL attempt nulo aceito: %', v_res; end if;
  v_res := pg_temp.sev_expect(format($q$select * from public.verify_assessment_submission(%L, '(98) 95555-2030', 'whatsapp_otp')$q$, pg_temp.sev_uuid(999)));
  if v_res not like '22023:attempt_not_found%' then reset role; raise exception 'FAIL envio inexistente: %', v_res; end if;
  reset role;
  raise notice 'PASS promocao idempotente e com validacao de metodo/telefone/envio';

  -- ledger: nada alem de verificar uma linha pendente (a 1a tentativa segue pendente)
  v_res := pg_temp.sev_expect(format($q$update public.consents set granted = not granted where contact_id = %s$q$, v_c));
  if v_res not like '42501:consents_immutable%' then raise exception 'FAIL UPDATE de granted aceito: %', v_res; end if;
  v_res := pg_temp.sev_expect(format($q$update public.consents set verified_at = null, verification_method = null where contact_id = %s and verified_at is not null$q$, v_c));
  if v_res not like '42501:consents_immutable%' then raise exception 'FAIL desverificacao aceita: %', v_res; end if;
  v_res := pg_temp.sev_expect(format($q$update public.consents set verified_at = now(), verification_method = 'outro' where contact_id = %s and verified_at is not null$q$, v_c));
  if v_res not like '42501:consents_immutable%' then raise exception 'FAIL reverificacao aceita: %', v_res; end if;
  v_res := pg_temp.sev_expect(format($q$update public.consents set verified_at = now() where contact_id = %s and verified_at is null$q$, v_c));
  if v_res not like '23514:%' then raise exception 'FAIL verified_at sem metodo aceito: %', v_res; end if;
  v_res := pg_temp.sev_expect(format($q$update public.consents set attempt_ref = null, verified_at = now(), verification_method = 'x1' where contact_id = %s and verified_at is null$q$, v_c));
  if v_res not like '42501:consents_immutable%' then raise exception 'FAIL attempt_ref mutavel: %', v_res; end if;
  raise notice 'PASS ledger: so a transicao pendente -> verificado e permitida (metodo obrigatorio, attempt_ref imutavel)';

  -- verificar a tentativa ANTIGA depois nao rebaixa a mais nova: vale o created_at, nao a ordem de verificacao
  set local role service_role;
  select * into r from public.verify_assessment_submission(pg_temp.sev_uuid(10), '(98) 95555-2030', 'whatsapp_otp');
  select * into r from public.voice_caller_assessment('(98) 95555-2030') limit 1;
  reset role;
  if public.has_active_consent(v_c, 'marketing') then raise exception 'FAIL verificar o envio antigo reativou marketing'; end if;
  if r.primary_type is distinct from 7 then raise exception 'FAIL verificar o envio antigo trocou o tipo do Guia: %', r; end if;
  raise notice 'PASS verificar o envio antigo depois nao sobrepoe o mais recente';
end $$;

-- ---------------------------------------------------------------------
-- 6. Quem nasce verificado: sessão autenticada do próprio contato; service_role grava pendente
-- ---------------------------------------------------------------------
do $$
declare
  v_user constant uuid := 'a0000000-0000-0000-0000-0000000000f3';
  v_c bigint;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values (v_user, 'sev-sessao@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Com Sessao"}');
  select id into v_c from public.crm_contacts where user_id = v_user;
  if v_c is null then
    insert into public.crm_contacts (user_id, full_name, email) values (v_user, 'Com Sessao', 'sev-sessao@test.invalid') returning id into v_c;
  end if;

  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', v_user), true);
  set local role authenticated;
  insert into public.consents (contact_id, consent_type, document_version, granted)
  values (v_c, 'enneagram_profile_share', 'v1', true);
  reset role;
  if (select verification_method from public.consents where contact_id = v_c and consent_type = 'enneagram_profile_share') is distinct from 'account_session'
     or not public.has_active_consent(v_c, 'enneagram_profile_share') then
    raise exception 'FAIL consentimento da propria sessao deveria nascer verificado';
  end if;

  -- o cliente nao consegue forjar verificacao em linha propria nem com valores no INSERT (sobrescrito)
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', v_user), true);
  set local role authenticated;
  insert into public.consents (contact_id, consent_type, document_version, granted, verified_at, verification_method)
  values (v_c, 'marketing', 'v1', true, '2000-01-01', 'forjado');
  reset role;
  if (select verification_method from public.consents where contact_id = v_c and consent_type = 'marketing') <> 'account_session' then
    raise exception 'FAIL metodo informado pelo cliente nao foi sobrescrito';
  end if;

  -- service_role (sem sub): grava pendente
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  insert into public.consents (contact_id, consent_type, document_version, granted) values (v_c, 'ai_memory', 'v1', true);
  reset role;
  if (select verified_at from public.consents where contact_id = v_c and consent_type = 'ai_memory') is not null
     or public.has_active_consent(v_c, 'ai_memory') then
    raise exception 'FAIL insercao do service_role deveria ficar pendente';
  end if;
  raise notice 'PASS sessao autenticada do proprio contato nasce verificada (account_session); service_role grava pendente';
end $$;

-- ---------------------------------------------------------------------
-- 7. voice_recent_turns não consulta o consentimento do cartão
--    (o portão da memória de conversa é transcript_consent de cada ligação)
-- ---------------------------------------------------------------------
do $$
declare
  v_c bigint;
  v_call uuid;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select contact_id into v_c from pg_temp.sev_save(pg_temp.sev_uuid(20), 'sev-turnos@test.invalid', '(98) 95555-2040', 4, true, true);
  reset role;

  -- ligacao COM consentimento da propria ligacao: devolve, com ai_memory pendente ou verificado
  insert into public.voice_calls (conversation_id, caller_phone, first_name, transcript_consent, consent_version)
  values ('sev-turnos-1', '5598955552040', 'Teste', true, '2026-12-21') returning id into v_call;
  insert into public.voice_call_transcripts (call_id, turns) values (v_call, '[{"role":"user","content":"oi sev"}]');
  -- ligacao SEM consentimento nao tem transcricao possivel (CHECK); outro telefone so com cartao pendente: nada
  if (select count(*) from public.voice_recent_turns('5598955559999')) <> 0 then
    raise exception 'FAIL voice_recent_turns devolveu turnos de telefone sem ligacao consentida';
  end if;
  if (select count(*) from public.voice_recent_turns('5598955552040')) <> 1 then
    raise exception 'FAIL voice_recent_turns deveria depender so do consentimento da ligacao (pendente)';
  end if;
  perform public.verify_assessment_submission(pg_temp.sev_uuid(20), '(98) 95555-2040', 'whatsapp_otp');
  if (select count(*) from public.voice_recent_turns('5598955552040')) <> 1 then
    raise exception 'FAIL voice_recent_turns mudou com a verificacao do cartao';
  end if;
  raise notice 'PASS voice_recent_turns independe do consentimento do cartao (verificado ou nao): vale o aceite de cada ligacao';
end $$;

-- ---------------------------------------------------------------------
-- 8. C2: terceiros não bloqueiam a vítima
-- ---------------------------------------------------------------------
do $$
declare
  i integer;
  v_victim bigint;
  r record;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  -- 12 envios do atacante com o e-mail da vitima (telefones e tentativas distintos, mesmo IP-hash)
  for i in 1..12 loop
    perform pg_temp.sev_save(pg_temp.sev_uuid(100 + i), 'sev-alvo@test.invalid', format('(98) 95555-%s', 3000 + i), 1 + (i % 9), true, true, pg_temp.sev_hash('atacante'));
  end loop;
  -- a vitima, de outro IP e com o telefone dela, ainda consegue enviar (antes: 54000 a partir do 11o)
  select * into r from pg_temp.sev_save(pg_temp.sev_uuid(150), 'sev-alvo@test.invalid', '(98) 95555-3100', 6, false, false, pg_temp.sev_hash('vitima'));
  reset role;
  if r.assessment_id is null then raise exception 'FAIL a vitima nao conseguiu enviar'; end if;
  select id into v_victim from public.crm_contacts where email = 'sev-alvo@test.invalid';
  if (select count(*) from public.assessments where contact_id = v_victim) <> 13 then
    raise exception 'FAIL esperadas 13 avaliacoes pendentes no contato';
  end if;
  if (select count(*) from public.assessments where contact_id = v_victim and verified_at is not null) <> 0 then
    raise exception 'FAIL nenhuma deveria estar verificada';
  end if;
  raise notice 'PASS C2: 12 envios de terceiro com o e-mail da vitima nao a bloqueiam';
end $$;

-- ---------------------------------------------------------------------
-- 9. Limite por IP-hash (30 por hora)
-- ---------------------------------------------------------------------
do $$
declare
  i integer;
  v_res text;
  v_ip constant text := pg_temp.sev_hash('ip-limite');
  v_before integer;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  for i in 1..30 loop
    perform pg_temp.sev_save(pg_temp.sev_uuid(200 + i), format('sev-ip%s@test.invalid', i), format('(98) 95555-%s', 4000 + i), 1 + (i % 9), false, false, v_ip);
  end loop;
  select count(*) into v_before from public.assessments where attempt_ref between pg_temp.sev_uuid(201) and pg_temp.sev_uuid(231);
  reset role;

  set local role service_role;
  v_res := pg_temp.sev_expect(format($q$select * from pg_temp.sev_save(%L, 'sev-ip31@test.invalid', '(98) 95555-4031', 2, false, false, %L)$q$, pg_temp.sev_uuid(231), v_ip));
  reset role;
  if v_res not like '54000:rate_limited|ip' then raise exception 'FAIL 31o envio do mesmo IP-hash: %', v_res; end if;
  if exists (select 1 from public.crm_contacts where email = 'sev-ip31@test.invalid')
     or exists (select 1 from public.assessments where attempt_ref = pg_temp.sev_uuid(231)) then
    raise exception 'FAIL envio barrado por IP deixou dados';
  end if;

  -- outro IP-hash e envio sem IP-hash passam; reenvio de tentativa ja gravada passa no limite
  set local role service_role;
  perform pg_temp.sev_save(pg_temp.sev_uuid(232), 'sev-ip32@test.invalid', '(98) 95555-4032', 2, false, false, pg_temp.sev_hash('outro-ip'));
  perform pg_temp.sev_save(pg_temp.sev_uuid(233), 'sev-ip33@test.invalid', '(98) 95555-4033', 2, false, false, null);
  perform pg_temp.sev_save(pg_temp.sev_uuid(201), 'sev-ip1@test.invalid', '(98) 95555-4001', 2, false, false, v_ip);
  reset role;

  -- janela: passada 1 hora o mesmo IP-hash volta a enviar
  update public.assessment_submit_log set created_at = now() - interval '61 minutes' where ip_hash = v_ip;
  set local role service_role;
  perform pg_temp.sev_save(pg_temp.sev_uuid(234), 'sev-ip34@test.invalid', '(98) 95555-4034', 2, false, false, v_ip);
  reset role;

  -- formato do hash
  set local role service_role;
  v_res := pg_temp.sev_expect(format($q$select * from pg_temp.sev_save(%L, 'sev-ip35@test.invalid', '(98) 95555-4035', 2, false, false, '1.2.3.4')$q$, pg_temp.sev_uuid(235)));
  if v_res not like '22023:invalid_ip_hash%' then reset role; raise exception 'FAIL IP cru aceito como hash: %', v_res; end if;
  v_res := pg_temp.sev_expect(format($q$select * from pg_temp.sev_save(%L, 'sev-ip35@test.invalid', '(98) 95555-4035', 2, false, false, %L)$q$, pg_temp.sev_uuid(235), upper(pg_temp.sev_hash('x'))));
  if v_res not like '22023:invalid_ip_hash%' then reset role; raise exception 'FAIL hash em maiuscula aceito: %', v_res; end if;
  reset role;

  -- o log guarda so o hash e o hash do telefone (nunca o telefone em claro)
  if exists (select 1 from public.assessment_submit_log where phone_hash !~ '^[0-9a-f]{64}$' or ip_hash !~ '^[0-9a-f]{64}$') then
    raise exception 'FAIL log com valor que nao e hash';
  end if;
  raise notice 'PASS limite de 30 por IP-hash/h (54000, nada gravado), outro IP e sem IP passam, reenvio passa, janela de 1 h, hash validado';
end $$;

-- ---------------------------------------------------------------------
-- 10. Limite por telefone (10 em 24 h; formatos equivalentes contam juntos)
-- ---------------------------------------------------------------------
do $$
declare
  i integer;
  v_res text;
  v_phone_hash text;
  v_before integer;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  -- 10 envios para o MESMO telefone (e-mails e IPs diferentes), em formatos equivalentes
  for i in 1..10 loop
    perform pg_temp.sev_save(
      pg_temp.sev_uuid(300 + i), format('sev-tel%s@test.invalid', i),
      case when i % 2 = 0 then '(98) 95555-5001' else '+55 98 95555-5001' end,
      1 + (i % 9), false, false, pg_temp.sev_hash('ip-tel-' || i));
  end loop;
  reset role;
  select count(*) into v_before from public.assessment_submit_log;

  set local role service_role;
  v_res := pg_temp.sev_expect(format($q$select * from pg_temp.sev_save(%L, 'sev-tel11@test.invalid', '5598955555001', 2, false, false, %L)$q$, pg_temp.sev_uuid(311), pg_temp.sev_hash('ip-tel-11')));
  reset role;
  if v_res not like '54000:rate_limited|phone' then raise exception 'FAIL 11o envio do mesmo telefone: %', v_res; end if;
  if exists (select 1 from public.crm_contacts where email = 'sev-tel11@test.invalid')
     or (select count(*) from public.assessment_submit_log) <> v_before then
    raise exception 'FAIL envio barrado por telefone deixou dados ou entrada no log';
  end if;

  -- outro telefone passa; o log guarda o hash da chave de comparacao
  set local role service_role;
  perform pg_temp.sev_save(pg_temp.sev_uuid(312), 'sev-tel12@test.invalid', '(98) 95555-5002', 2, false, false, pg_temp.sev_hash('ip-tel-12'));
  reset role;
  v_phone_hash := encode(sha256(convert_to(public.phone_match_key('(98) 95555-5001'), 'UTF8')), 'hex');
  if (select count(*) from public.assessment_submit_log where phone_hash = v_phone_hash) <> 10 then
    raise exception 'FAIL o log nao agrupou os formatos do mesmo telefone';
  end if;

  -- janela de 24 h
  update public.assessment_submit_log set created_at = now() - interval '25 hours' where phone_hash = v_phone_hash;
  set local role service_role;
  perform pg_temp.sev_save(pg_temp.sev_uuid(313), 'sev-tel13@test.invalid', '(98) 95555-5001', 2, false, false, pg_temp.sev_hash('ip-tel-13'));
  reset role;

  -- expurgo: entradas com mais de 2 dias somem na proxima chamada
  update public.assessment_submit_log set created_at = now() - interval '3 days' where phone_hash = v_phone_hash;
  set local role service_role;
  perform pg_temp.sev_save(pg_temp.sev_uuid(314), 'sev-tel14@test.invalid', '(98) 95555-5003', 2, false, false, null);
  reset role;
  if exists (select 1 from public.assessment_submit_log where created_at < now() - interval '2 days') then
    raise exception 'FAIL log nao foi expurgado';
  end if;
  raise notice 'PASS limite de 10 por telefone/24 h (formatos equivalentes juntos, 54000, nada gravado), janela de 24 h e expurgo de 2 dias';
end $$;

-- ---------------------------------------------------------------------
-- 11. M4: test_completed deduplicado por anonymous_id
-- ---------------------------------------------------------------------
do $$
declare
  v_a constant text := 'sev-anon-0000001';
  v_b constant text := 'sev-anon-0000002';
  v_id1 bigint; v_id2 bigint; v_id3 bigint; v_id4 bigint; v_id5 bigint;
  v_res text;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select public.track_event('test_completed', p_anonymous_id => v_a, p_properties => '{"source":"eneagrama_result"}') into v_id1;
  select public.track_event('test_completed', p_anonymous_id => v_a, p_properties => '{"source":"eneagrama_result"}') into v_id2;
  select public.track_event('test_completed', p_anonymous_id => v_b) into v_id3;
  -- evento sem dedupe continua gravando cada chamada
  select public.track_event('test_started', p_anonymous_id => v_a) into v_id4;
  select public.track_event('test_started', p_anonymous_id => v_a) into v_id5;
  -- entrada invalida continua falhando (a validacao vem antes do dedupe)
  v_res := pg_temp.sev_expect($q$select public.track_event('test_completed', p_anonymous_id => 'curto')$q$);
  reset role;

  if v_id1 is null or v_id2 <> v_id1 then raise exception 'FAIL reenvio nao devolveu o evento existente: % vs %', v_id1, v_id2; end if;
  if v_id3 = v_id1 then raise exception 'FAIL anonymous_id diferente foi deduplicado'; end if;
  if (select count(*) from public.events where event_name = 'test_completed' and anonymous_id = v_a) <> 1
     or (select count(*) from public.events where event_name = 'test_completed' and anonymous_id = v_b) <> 1 then
    raise exception 'FAIL contagem de test_completed apos dedupe';
  end if;
  if v_id5 = v_id4 or (select count(*) from public.events where event_name = 'test_started' and anonymous_id = v_a) <> 2 then
    raise exception 'FAIL evento sem dedupe foi deduplicado';
  end if;
  if v_res not like '22023:invalid_anonymous_id%' then raise exception 'FAIL anonymous_id invalido: %', v_res; end if;
  raise notice 'PASS test_completed deduplicado por anonymous_id (reenvio devolve o id), outros eventos e outro anonymous_id seguem gravando';
end $$;

rollback;
