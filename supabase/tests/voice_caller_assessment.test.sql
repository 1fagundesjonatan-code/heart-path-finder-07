-- phone_match_key + voice_caller_assessment (migration 20261219000200).
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com exceção 'FAIL ...'.

begin;

-- fixture: as avaliacoes inseridas por este teste sao de dono conhecido (em producao verified_at nao tem default e nasce pendente)
alter table public.assessments alter column verified_at set default now();

-- 1. phone_match_key: normalização
do $$
begin
  if public.phone_match_key('+55 (48) 99123-4567') is distinct from '4891234567' then raise exception 'FAIL key 55+DDD+9'; end if;
  if public.phone_match_key('48991234567')         is distinct from '4891234567' then raise exception 'FAIL key sem 55'; end if;
  if public.phone_match_key('4891234567')          is distinct from '4891234567' then raise exception 'FAIL key sem 9o digito'; end if;
  if public.phone_match_key('0055 48 9 9123 4567') is distinct from '4891234567' then raise exception 'FAIL key 00 internacional'; end if;
  if public.phone_match_key('(48) 3234-5678')      is distinct from '4832345678' then raise exception 'FAIL key fixo'; end if;
  if public.phone_match_key('48921234567')         is distinct from '48921234567' then raise exception 'FAIL key 9 + [2-5] nao dobra'; end if;
  if public.phone_match_key('12345') is not null or public.phone_match_key(null) is not null
     or public.phone_match_key('') is not null then raise exception 'FAIL key curto/nulo'; end if;
  raise notice 'PASS phone_match_key';
end $$;

-- 2. Cenários da RPC
do $$
declare
  v_a bigint; v_b bigint; v_c bigint; v_d bigint; v_e bigint; v_f bigint; v_g bigint;
  v_user uuid := 'a0000000-0000-0000-0000-0000000000f1';
  v_as bigint;
  r record;
  n integer;
begin
  -- A: Maria, consentimento ai_memory; fone salvo formatado
  insert into public.crm_contacts (full_name, email, phone) values ('Maria Souza', 'va-a@test.invalid', '(48) 99123-4567') returning id into v_a;
  insert into public.consents (contact_id, consent_type, document_version, granted) values (v_a, 'ai_memory', 'v1', true);
  update public.consents set verified_at = now(), verification_method = 'legacy_backfill' where verified_at is null;  -- fixture: consentimento de dono conhecido

  -- teste antigo (tipo 5) e mais recente (tipo 3, vizinhos 2=50 e 4=70 => asa 4)
  insert into public.assessments (contact_id, instrument, status, completed_at)
  values (v_a, 'enneagram_likert_v1', 'completed', now() - interval '30 days') returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type, scoring_version)
  values (v_as, '{"5": 90}', '5', 'old');
  insert into public.assessments (contact_id, instrument, status, completed_at)
  values (v_a, 'enneagram_likert_v1', 'completed', now() - interval '1 day') returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type, scoring_version)
  values (v_as, '{"2": 50, "3": 80, "4": 70}', '3', 'v1');
  -- teste NAO concluido, mais novo, tipo 7: tem de ser ignorado
  insert into public.assessments (contact_id, instrument, status) values (v_a, 'enneagram_likert_v1', 'in_progress') returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type) values (v_as, '{"7": 99}', '7');
  -- outro instrumento concluido e novo: ignorado
  insert into public.assessments (contact_id, instrument, status, completed_at)
  values (v_a, 'disc_v1', 'completed', now()) returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type) values (v_as, '{"d": 1}', 'D');

  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  select * into r from public.voice_caller_assessment('5548991234567');
  if r.primary_type is distinct from 3 or r.wing is distinct from 4 or r.scoring_version is distinct from 'v1'
     or r.contact_first_name is distinct from 'Maria' or (r.scores ->> '3')::numeric <> 80 then
    raise exception 'FAIL resultado errado: %', r;
  end if;
  raise notice 'PASS devolve o tipo concluido mais recente e ignora in_progress/outro instrumento';

  foreach n in array array[1] loop
    if (select count(*) from public.voice_caller_assessment('48991234567')) <> 1
       or (select count(*) from public.voice_caller_assessment('4891234567')) <> 1
       or (select count(*) from public.voice_caller_assessment('+55 (48) 9 9123-4567')) <> 1 then
      raise exception 'FAIL variacoes do telefone';
    end if;
  end loop;
  if (select count(*) from public.voice_caller_assessment('5548991234568')) <> 0
     or (select count(*) from public.voice_caller_assessment(null)) <> 0
     or (select count(*) from public.voice_caller_assessment('123')) <> 0 then
    raise exception 'FAIL telefone diferente/nulo/curto devolveu linha';
  end if;
  raise notice 'PASS variacoes com/sem 55 e 9o digito casam; outro/nulo/curto nao';

  -- service_role continua sem acesso a crm_contacts
  begin
    perform 1 from public.crm_contacts limit 1;
    raise exception 'FAIL service_role leu crm_contacts';
  exception when insufficient_privilege then
    raise notice 'PASS service_role sem grant em crm_contacts';
  end;
  reset role;

  -- B: mesmo telefone (outro formato), resultado concluido mais novo (tipo 9) => vence
  insert into public.crm_contacts (full_name, email, phone) values ('Maria S.', 'va-b@test.invalid', '554891234567'::text || '') returning id into v_b;
  update public.crm_contacts set phone = '+55 48 99123 4567' where id = v_b;
  insert into public.consents (contact_id, consent_type, document_version, granted) values (v_b, 'ai_memory', 'v1', true);
  update public.consents set verified_at = now(), verification_method = 'legacy_backfill' where verified_at is null;  -- fixture: consentimento de dono conhecido
  insert into public.assessments (contact_id, instrument, status, completed_at)
  values (v_b, 'enneagram_likert_v1', 'completed', now()) returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type, scoring_version)
  values (v_as, '{"8": 60, "9": 85, "1": 60}', '9', 'v1');
  set local role service_role;
  select * into r from public.voice_caller_assessment('48991234567');
  if r.primary_type is distinct from 9 or r.wing is not null then
    raise exception 'FAIL contatos duplicados: esperado 9 (asa nula por empate), veio %', r;
  end if;
  raise notice 'PASS mesmo telefone em 2 contatos: usa o concluido mais recente (e asa nula em empate)';
  reset role;

  -- C: sem consentimento nenhum
  insert into public.crm_contacts (full_name, email, phone) values ('Sem Consent', 'va-c@test.invalid', '(21) 98888-1111') returning id into v_c;
  insert into public.assessments (contact_id, instrument, status, completed_at)
  values (v_c, 'enneagram_likert_v1', 'completed', now()) returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type) values (v_as, '{"6": 70}', '6');
  -- D: consentiu e revogou; enneagram_profile_share nao basta
  insert into public.crm_contacts (full_name, email, phone) values ('Revogou', 'va-d@test.invalid', '(31) 97777-2222') returning id into v_d;
  insert into public.consents (contact_id, consent_type, document_version, granted) values
    (v_d, 'ai_memory', 'v1', true), (v_d, 'enneagram_profile_share', 'v1', true);
  update public.consents set verified_at = now(), verification_method = 'legacy_backfill' where verified_at is null;  -- fixture: consentimento de dono conhecido
  insert into public.consents (contact_id, consent_type, document_version, granted) values (v_d, 'ai_memory', 'v2', false);
  update public.consents set verified_at = now(), verification_method = 'legacy_backfill' where verified_at is null;  -- fixture: consentimento de dono conhecido
  insert into public.assessments (contact_id, instrument, status, completed_at)
  values (v_d, 'enneagram_likert_v1', 'completed', now()) returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type) values (v_as, '{"1": 70}', '1');
  set local role service_role;
  if (select count(*) from public.voice_caller_assessment('21988881111')) <> 0
     or (select count(*) from public.voice_caller_assessment('31977772222')) <> 0 then
    raise exception 'FAIL devolveu resultado sem consentimento ai_memory vigente';
  end if;
  raise notice 'PASS exige consentimento ai_memory vigente (ausente ou revogado => nada)';
  reset role;

  -- E: vinculo por user_id (assessment so com user_id; contato do usuario tem o telefone)
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values (v_user, 'va-user@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Joana Lima"}');
  select id into v_e from public.crm_contacts where user_id = v_user;
  if v_e is null then
    insert into public.crm_contacts (user_id, full_name, email, phone) values (v_user, 'Joana Lima', 'va-user@test.invalid', '11 96666-3333') returning id into v_e;
  else
    update public.crm_contacts set phone = '11 96666-3333', full_name = coalesce(full_name, 'Joana Lima') where id = v_e;
  end if;
  insert into public.consents (contact_id, consent_type, document_version, granted) values (v_e, 'ai_memory', 'v1', true);
  update public.consents set verified_at = now(), verification_method = 'legacy_backfill' where verified_at is null;  -- fixture: consentimento de dono conhecido
  insert into public.assessments (user_id, instrument, status, completed_at)
  values (v_user, 'enneagram_likert_v1', 'completed', now()) returning id into v_as;
  -- tipo 1: vizinhos 9 e 2 (circular); 9=40 < 2=55 => asa 2
  insert into public.assessment_results (assessment_id, scores, primary_type) values (v_as, '{"1": 90, "2": 55, "9": 40}', '1');
  set local role service_role;
  select * into r from public.voice_caller_assessment('5511966663333');
  if r.primary_type is distinct from 1 or r.wing is distinct from 2 then
    raise exception 'FAIL vinculo por user_id / asa circular: %', r;
  end if;
  raise notice 'PASS vinculo por user_id e asa circular (1 -> 9 ou 2)';
  reset role;

  -- F: primary_type fora de 1-9 => tipo nulo, sem erro
  insert into public.crm_contacts (full_name, email, phone) values ('Tipo Ruim', 'va-f@test.invalid', '(85) 95555-4444') returning id into v_f;
  insert into public.consents (contact_id, consent_type, document_version, granted) values (v_f, 'ai_memory', 'v1', true);
  update public.consents set verified_at = now(), verification_method = 'legacy_backfill' where verified_at is null;  -- fixture: consentimento de dono conhecido
  insert into public.assessments (contact_id, instrument, status, completed_at)
  values (v_f, 'enneagram_likert_v1', 'completed', now()) returning id into v_as;
  insert into public.assessment_results (assessment_id, scores, primary_type) values (v_as, '{"x": 1}', 'ABC');
  set local role service_role;
  select * into r from public.voice_caller_assessment('85955554444');
  if r.primary_type is not null or r.wing is not null or r.completed_at is null then
    raise exception 'FAIL primary_type invalido: %', r;
  end if;
  raise notice 'PASS primary_type fora de 1-9 vira nulo (sem erro)';
  reset role;
end $$;

-- 3. Quem pode executar
do $$
declare fn text;
begin
  fn := 'public.voice_caller_assessment(text)';
  if has_function_privilege('anon', fn, 'execute') or has_function_privilege('authenticated', fn, 'execute')
     or not has_function_privilege('service_role', fn, 'execute') then
    raise exception 'FAIL grants de %', fn;
  end if;

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    perform * from public.voice_caller_assessment('5548991234567');
    raise exception 'FAIL anon executou a RPC';
  exception when insufficient_privilege then
    raise notice 'PASS anon nao executa';
  end;
  reset role;

  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-000000000099"}', true);
  set local role authenticated;
  begin
    perform * from public.voice_caller_assessment('5548991234567');
    raise exception 'FAIL authenticated executou a RPC';
  exception when insufficient_privilege then
    raise notice 'PASS authenticated nao executa';
  end;
  reset role;
end $$;

-- 4. O índice por expressão não quebra a escrita de quem tem INSERT em crm_contacts
do $$
begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a1"}', true);
  insert into auth.users (id, email, aud, role) values ('a0000000-0000-0000-0000-0000000000a1', 'va-admin@test.invalid', 'authenticated', 'authenticated');
  insert into public.user_roles (user_id, role) values ('a0000000-0000-0000-0000-0000000000a1', 'admin') on conflict (user_id, role) do nothing;
  set local role authenticated;
  insert into public.crm_contacts (full_name, email, phone) values ('Via Admin', 'va-admin-c@test.invalid', '(11) 94444-5555');
  reset role;
  raise notice 'PASS authenticated com INSERT em crm_contacts grava telefone (indice por expressao ok)';
end $$;

rollback;
