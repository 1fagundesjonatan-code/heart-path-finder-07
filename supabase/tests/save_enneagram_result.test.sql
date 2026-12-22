-- save_enneagram_result + attempt_ref + evento result_saved (migrations
-- 20261222000100, 20261222000200 e 20261222000300). Plano: docs/agent/assessment-persistence-plan.md.
-- Pré-requisito: as TRES migrations aplicadas (o enum novo precisa estar confirmado).
-- A verificação (consentimento/avaliação pendentes, limites, dedupe) tem teste próprio:
-- save_enneagram_result_verification.test.sql.
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com exceção 'FAIL ...'.
-- Dados do teste usam e-mails @test.invalid e telefones DDD 98 (95555-xxxx).

begin;

-- ---------------------------------------------------------------------
-- Helpers (pg_temp: somem no fim da sessão; sempre chamados como o dono)
-- ---------------------------------------------------------------------
create function pg_temp.sep_answers(p_n integer default 162) returns jsonb
language sql as $$
  select jsonb_agg(jsonb_build_array(i, 1 + (i % 5)) order by i) from generate_series(1, p_n) i
$$;

-- tipo p_top com 80; os demais 40 + tipo (distintos, sem empate)
create function pg_temp.sep_scores(p_top integer) returns jsonb
language sql as $$
  select jsonb_object_agg(t::text, case when t = p_top then 80 else 40 + t end) from generate_series(1, 9) t
$$;

create function pg_temp.sep_consents(p_ai boolean default false, p_wa boolean default true) returns jsonb
language sql as $$
  select jsonb_build_array(
    jsonb_build_object('consent_type', 'terms',              'document_version', '2026-12-23.v1', 'granted', true),
    jsonb_build_object('consent_type', 'privacy',            'document_version', '2026-12-23.v1', 'granted', true),
    jsonb_build_object('consent_type', 'assessment_storage', 'document_version', '2026-12-23.v1', 'granted', true),
    jsonb_build_object('consent_type', 'whatsapp_messages',  'document_version', '2026-12-23.v1', 'granted', p_wa),
    jsonb_build_object('consent_type', 'ai_memory',          'document_version', '2026-12-23.v1', 'granted', p_ai),
    jsonb_build_object('consent_type', 'marketing',          'document_version', '2026-12-23.v1', 'granted', false)
  )
$$;

create function pg_temp.sep_save(
  p_attempt uuid, p_email text, p_phone text,
  p_top integer default 3, p_ai boolean default false, p_wa boolean default true,
  p_name text default 'Teste Persistencia'
) returns table (contact_id bigint, assessment_id bigint)
language plpgsql as $$
begin
  return query
  select * from public.save_enneagram_result(
    p_attempt, p_email, p_name, p_phone,
    pg_temp.sep_answers(), pg_temp.sep_scores(p_top), p_top::text, 'enneagram-v1',
    '{"utm_source":"instagram"}'::jsonb, pg_temp.sep_consents(p_ai, p_wa),
    '{"source":"eneagrama_result"}'::jsonb
  );
end $$;

-- Erro esperado: devolve o SQLSTATE e a mensagem (ou 'OK' se não falhou)
create function pg_temp.sep_expect(p_sql text) returns text
language plpgsql as $$
begin
  execute p_sql;
  return 'OK';
exception when others then
  return sqlstate || ':' || sqlerrm;
end $$;

-- ---------------------------------------------------------------------
-- 1. Estrutura e privilégios: anon/authenticated bloqueados; service_role só executa
-- ---------------------------------------------------------------------
do $$
declare
  v_sig constant text := 'public.save_enneagram_result(uuid, text, text, text, jsonb, jsonb, text, text, jsonb, jsonb, jsonb, text)';
  v_res text;
begin
  if not exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
                  where t.typname = 'consent_type' and e.enumlabel = 'assessment_storage')
     or not exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
                     where t.typname = 'consent_type' and e.enumlabel = 'whatsapp_messages') then
    raise exception 'FAIL enum consent_type sem assessment_storage/whatsapp_messages';
  end if;
  if not exists (select 1 from public.event_types where name = 'result_saved' and funnel_stage = 'test_completed'
                    and funnel_order is null and touches_contact) then
    raise exception 'FAIL event_type result_saved ausente ou errado';
  end if;
  if not exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'assessments_attempt_ref_key') then
    raise exception 'FAIL indice unico de attempt_ref ausente';
  end if;
  raise notice 'PASS enum, event_type result_saved e indice de attempt_ref existem';

  if has_function_privilege('anon', v_sig, 'execute') or has_function_privilege('authenticated', v_sig, 'execute')
     or has_function_privilege('public', v_sig, 'execute') or not has_function_privilege('service_role', v_sig, 'execute') then
    raise exception 'FAIL grants da RPC: so service_role pode executar';
  end if;
  raise notice 'PASS execute so para service_role';

  -- chamada real como anon e authenticated
  set local role anon;
  v_res := pg_temp.sep_expect($q$select * from public.save_enneagram_result(
    gen_random_uuid(), 'sep-anon@test.invalid', 'Anon Teste', '(98) 95555-0001',
    '[[1,3]]'::jsonb, '{"1":1,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"9":1}'::jsonb, '1', 'v1')$q$);
  reset role;
  if v_res not like '42501:%' then raise exception 'FAIL anon executou a RPC: %', v_res; end if;
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000e1"}', true);
  set local role authenticated;
  v_res := pg_temp.sep_expect($q$select * from public.save_enneagram_result(
    gen_random_uuid(), 'sep-auth@test.invalid', 'Auth Teste', '(98) 95555-0002',
    '[[1,3]]'::jsonb, '{"1":1,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"9":1}'::jsonb, '1', 'v1')$q$);
  reset role;
  if v_res not like '42501:%' then raise exception 'FAIL authenticated executou a RPC: %', v_res; end if;
  raise notice 'PASS anon e authenticated recebem insufficient_privilege na RPC';

  -- escrita direta nas tabelas: ninguem (nem service_role) insere/atualiza/apaga
  foreach v_res in array array['anon', 'authenticated', 'service_role'] loop
    execute format('set local role %I', v_res);
    if pg_temp.sep_expect($q$insert into public.assessments (anonymous_id, instrument) values ('x-direct-0001', 'enneagram_v1')$q$) not like '42501:%'
       or pg_temp.sep_expect($q$insert into public.assessment_results (assessment_id, scores, primary_type) values (1, '{}', '1')$q$) not like '42501:%'
       or pg_temp.sep_expect($q$update public.assessments set status = 'abandoned'$q$) not like '42501:%'
       or pg_temp.sep_expect($q$delete from public.assessments$q$) not like '42501:%' then
      reset role;
      raise exception 'FAIL escrita direta permitida para %', v_res;
    end if;
    reset role;
  end loop;
  raise notice 'PASS anon, authenticated e service_role sem INSERT/UPDATE/DELETE em assessments e assessment_results';
end $$;

-- ---------------------------------------------------------------------
-- 2. Caminho feliz, chamado como service_role (papel real do servidor)
--    Critério de pronto 1: 1 contato, 1 avaliação, 1 resultado, consentimentos e evento
-- ---------------------------------------------------------------------
do $$
declare
  v_attempt constant uuid := 'c0000000-0000-4000-8000-000000000001';
  v_contact bigint; v_assessment bigint;
  r record;
  n integer;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  select * into r from pg_temp.sep_save(v_attempt, 'Sep-Maria@Test.Invalid', '(98) 95555-1001', 3, true, true, 'Maria Souza');
  reset role;
  v_contact := r.contact_id; v_assessment := r.assessment_id;
  if v_contact is null or v_assessment is null then raise exception 'FAIL RPC nao devolveu ids'; end if;

  select count(*) into n from public.crm_contacts where email = 'sep-maria@test.invalid';
  if n <> 1 then raise exception 'FAIL contatos: esperado 1, veio %', n; end if;
  if (select full_name from public.crm_contacts where id = v_contact) <> 'Maria Souza' then raise exception 'FAIL nome'; end if;
  if (select phone from public.crm_contacts where id = v_contact) <> '(98) 95555-1001' then raise exception 'FAIL telefone'; end if;

  select * into r from public.assessments where contact_id = v_contact;
  if r.instrument <> 'enneagram_v1' or r.status <> 'completed' or r.completed_at is null
     or r.answered_count <> 162 or jsonb_array_length(r.answers) <> 162 or r.attempt_ref <> v_attempt then
    raise exception 'FAIL avaliacao: %', r;
  end if;
  if (select count(*) from public.assessments where contact_id = v_contact) <> 1 then raise exception 'FAIL avaliacoes <> 1'; end if;

  select * into r from public.assessment_results where assessment_id = v_assessment;
  if r.primary_type <> '3' or r.scoring_version <> 'enneagram-v1' or (r.scores ->> '3')::numeric <> 80 then
    raise exception 'FAIL resultado: %', r;
  end if;
  if (select count(*) from public.assessment_results where assessment_id = v_assessment) <> 1 then raise exception 'FAIL resultados <> 1'; end if;

  -- consentimentos: 6 linhas com versao e origem do cartao, todas PENDENTES de verificacao
  if (select count(*) from public.consents where contact_id = v_contact and source = 'eneagrama_card'
         and document_version = '2026-12-23.v1' and verified_at is null and verification_method is null) <> 6 then
    raise exception 'FAIL consentimentos: esperado 6 pendentes';
  end if;
  if public.has_active_consent(v_contact, 'assessment_storage') or public.has_active_consent(v_contact, 'terms')
     or public.has_active_consent(v_contact, 'privacy') or public.has_active_consent(v_contact, 'whatsapp_messages')
     or public.has_active_consent(v_contact, 'ai_memory') or public.has_active_consent(v_contact, 'marketing')
     or public.has_active_consent(v_contact, 'enneagram_profile_share') then
    raise exception 'FAIL consentimento pendente valeu como ativo';
  end if;
  -- avaliacao pendente e sem user_id
  if (select verified_at from public.assessments where id = v_assessment) is not null
     or (select user_id from public.assessments where id = v_assessment) is not null then
    raise exception 'FAIL avaliacao deveria ser pendente e sem user_id';
  end if;

  -- evento result_saved com o contato e a tentativa; lead_captured tambem
  select * into r from public.events where contact_id = v_contact and event_name = 'result_saved';
  if not found or r.anonymous_id <> v_attempt::text or r.utm_source <> 'instagram'
     or (r.properties ->> 'assessment_id')::bigint <> v_assessment or (r.properties ->> 'phone_changed')::boolean
     or (r.properties ->> 'is_new_contact')::boolean is not true or r.properties ->> 'source' <> 'eneagrama_result' then
    raise exception 'FAIL evento result_saved: %', r;
  end if;
  if (select count(*) from public.events where contact_id = v_contact and event_name = 'result_saved') <> 1
     or (select count(*) from public.events where contact_id = v_contact and event_name = 'lead_captured') <> 1 then
    raise exception 'FAIL contagem de eventos';
  end if;

  -- estagio sobe para test_completed (e o historico registra)
  if (select stage from public.crm_contacts where id = v_contact) <> 'test_completed' then raise exception 'FAIL estagio'; end if;
  if not exists (select 1 from public.crm_stage_history where contact_id = v_contact and to_stage = 'test_completed') then
    raise exception 'FAIL historico de estagio';
  end if;
  raise notice 'PASS 1 contato, 1 avaliacao pendente, 1 resultado, 6 consentimentos pendentes com versao, evento result_saved e estagio test_completed';
end $$;

-- ---------------------------------------------------------------------
-- 3. Critério de pronto 2: voice_caller_assessment devolve o tipo com ai_memory e nada sem ele
-- ---------------------------------------------------------------------
do $$
declare
  r record;
  v_b bigint;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  -- pendente (sem verificacao): nada, mesmo com ai_memory marcado no cartao
  if (select count(*) from public.voice_caller_assessment('(98) 95555-1001')) <> 0 then
    reset role;
    raise exception 'FAIL devolveu o tipo antes da verificacao';
  end if;
  perform * from public.verify_assessment_submission('c0000000-0000-4000-8000-000000000001', '(98) 95555-1001', 'whatsapp_otp');
  select * into r from public.voice_caller_assessment('(98) 95555-1001');
  reset role;
  if r.primary_type is distinct from 3 or r.contact_first_name is distinct from 'Maria'
     or r.scoring_version is distinct from 'enneagram-v1' or (r.scores ->> '3')::numeric <> 80 then
    raise exception 'FAIL voice_caller_assessment com ai_memory: %', r;
  end if;
  -- formatos equivalentes do telefone (com 55, sem formatacao)
  if (select count(*) from public.voice_caller_assessment('5598955551001')) <> 1
     or (select count(*) from public.voice_caller_assessment('98955551001')) <> 1 then
    raise exception 'FAIL variacoes do telefone';
  end if;
  raise notice 'PASS voice_caller_assessment devolve o tipo certo para o telefone gravado com ai_memory, depois de verificado';

  -- outra pessoa: mesmo fluxo, ai_memory NAO concedido (false) => nada
  select contact_id into v_b from pg_temp.sep_save('c0000000-0000-4000-8000-000000000002', 'sep-joao@test.invalid', '(98) 95555-1002', 5, false, true, 'Joao Lima');
  perform public.verify_assessment_submission('c0000000-0000-4000-8000-000000000002', '(98) 95555-1002', 'whatsapp_otp');
  if (select count(*) from public.voice_caller_assessment('(98) 95555-1002')) <> 0 then
    raise exception 'FAIL devolveu o tipo sem ai_memory';
  end if;
  -- o dado esta no banco (so o Guia nao pode usar)
  if not exists (select 1 from public.assessments where contact_id = v_b and status = 'completed') then
    raise exception 'FAIL avaliacao do Joao nao gravada';
  end if;
  raise notice 'PASS sem ai_memory (mesmo verificado): voice_caller_assessment nao devolve nada';
end $$;

-- ---------------------------------------------------------------------
-- 4. Critério de pronto 3: idempotência e refazer
-- ---------------------------------------------------------------------
do $$
declare
  v_attempt constant uuid := 'c0000000-0000-4000-8000-000000000001';
  v_contact bigint; v_a1 bigint; v_a2 bigint; v_a3 bigint;
  r record;
  n_consents integer; n_events integer; n_leads integer;
  v_res text;
begin
  select a.contact_id, a.id into v_contact, v_a1 from public.assessments a where a.attempt_ref = v_attempt;
  select count(*) into n_consents from public.consents where contact_id = v_contact;
  select count(*) into n_events from public.events where contact_id = v_contact and event_name = 'result_saved';
  select count(*) into n_leads from public.events where contact_id = v_contact and event_name = 'lead_captured';

  -- reenvio (rede/duplo clique), ate com e-mail em outra caixa: mesma avaliacao, nada novo
  select * into r from pg_temp.sep_save(v_attempt, 'SEP-MARIA@test.invalid', '(98) 95555-1001', 3, true, true, 'Maria Souza');
  if r.assessment_id <> v_a1 or r.contact_id <> v_contact then raise exception 'FAIL reenvio devolveu outra avaliacao'; end if;
  -- reenvio com notas/respostas diferentes tambem nao altera (a primeira gravacao vale)
  select * into r from public.save_enneagram_result(
    v_attempt, 'sep-maria@test.invalid', 'Maria Souza', '(98) 95555-1001',
    pg_temp.sep_answers(), pg_temp.sep_scores(7), '7', 'enneagram-v1', '{}'::jsonb, pg_temp.sep_consents(true, true), '{}'::jsonb);
  if r.assessment_id <> v_a1 then raise exception 'FAIL reenvio com notas diferentes criou outra avaliacao'; end if;
  if (select primary_type from public.assessment_results where assessment_id = v_a1) <> '3' then
    raise exception 'FAIL reenvio alterou o resultado';
  end if;
  if (select count(*) from public.assessments where contact_id = v_contact) <> 1
     or (select count(*) from public.assessment_results where assessment_id = v_a1) <> 1
     or (select count(*) from public.consents where contact_id = v_contact) <> n_consents
     or (select count(*) from public.events where contact_id = v_contact and event_name = 'result_saved') <> n_events
     or (select count(*) from public.events where contact_id = v_contact and event_name = 'lead_captured') <> n_leads then
    raise exception 'FAIL reenvio escreveu algo novo';
  end if;
  raise notice 'PASS reenvio da mesma tentativa devolve a mesma avaliacao e nao escreve nada';

  -- a mesma tentativa nao pode ser usada por outra pessoa
  v_res := pg_temp.sep_expect(format($q$select * from pg_temp.sep_save(%L, 'sep-intruso@test.invalid', '(98) 95555-1099')$q$, v_attempt));
  if v_res not like '22023:invalid_attempt%' then raise exception 'FAIL tentativa de outro contato: %', v_res; end if;
  if exists (select 1 from public.crm_contacts where email = 'sep-intruso@test.invalid') then
    raise exception 'FAIL tentativa recusada deixou contato';
  end if;
  raise notice 'PASS tentativa de outra pessoa recusada (22023) sem deixar rastro';

  -- indice unico: duplicar attempt_ref direto no banco falha (rede de seguranca contra corrida)
  v_res := pg_temp.sep_expect(format($q$insert into public.assessments (contact_id, instrument, attempt_ref) values (%s, 'enneagram_v1', %L)$q$, v_contact, v_attempt));
  if v_res not like '23505:%' then raise exception 'FAIL attempt_ref duplicado aceito: %', v_res; end if;
  raise notice 'PASS indice unico barra attempt_ref duplicado';

  -- refazer: tentativa nova => nova linha (historico preservado); a mais recente vale
  select * into r from pg_temp.sep_save('c0000000-0000-4000-8000-000000000003', 'sep-maria@test.invalid', '(98) 95555-1001', 7, true, true, 'Maria Souza');
  v_a2 := r.assessment_id;
  if v_a2 = v_a1 or r.contact_id <> v_contact then raise exception 'FAIL refazer nao criou nova avaliacao no mesmo contato'; end if;
  if (select count(*) from public.assessments where contact_id = v_contact) <> 2
     or (select count(*) from public.crm_contacts where email = 'sep-maria@test.invalid') <> 1 then
    raise exception 'FAIL refazer: esperado 2 avaliacoes e 1 contato';
  end if;
  if (select primary_type from public.assessment_results where assessment_id = v_a1) <> '3' then
    raise exception 'FAIL refazer alterou o resultado antigo';
  end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  -- a nova tentativa e pendente: o Guia segue com a verificada anterior (tipo 3)
  select * into r from public.voice_caller_assessment('(98) 95555-1001');
  if r.primary_type is distinct from 3 then reset role; raise exception 'FAIL pendente substituiu a verificada: %', r; end if;
  perform * from public.verify_assessment_submission('c0000000-0000-4000-8000-000000000003', '(98) 95555-1001', 'whatsapp_otp');
  select * into r from public.voice_caller_assessment('(98) 95555-1001');
  reset role;
  if r.primary_type is distinct from 7 then raise exception 'FAIL o mais recente nao vale: %', r; end if;
  raise notice 'PASS refazer cria nova linha pendente, preserva a antiga e voice_caller_assessment usa a mais recente verificada';

  -- idempotencia tambem no limite: contato com 10 avaliacoes ainda reenvia a existente (abaixo)
end $$;

-- ---------------------------------------------------------------------
-- 5. Consentimento: sem assessment_storage (ou terms/privacy) NADA é gravado
-- ---------------------------------------------------------------------
do $$
declare
  v_ok jsonb := pg_temp.sep_consents(false, false);
  v_no_storage jsonb;
  v_storage_false jsonb;
  v_no_terms jsonb;
  v_res text;
  v_attempt uuid := 'c0000000-0000-4000-8000-000000000010';
  v_args text;
begin
  -- 5 caixas "validas" menos a de armazenamento / com ela recusada / sem termos
  select jsonb_agg(e) into v_no_storage from jsonb_array_elements(v_ok) e where e ->> 'consent_type' <> 'assessment_storage';
  select jsonb_agg(case when e ->> 'consent_type' = 'assessment_storage' then jsonb_set(e, '{granted}', 'false') else e end)
    into v_storage_false from jsonb_array_elements(v_ok) e;
  select jsonb_agg(e) into v_no_terms from jsonb_array_elements(v_ok) e where e ->> 'consent_type' <> 'terms';

  v_args := '%L, ''sep-semconsent@test.invalid'', ''Sem Consent'', ''(98) 95555-1010'', %L::jsonb, %L::jsonb, ''3'', ''enneagram-v1'', ''{}''::jsonb, %L::jsonb, ''{}''::jsonb';

  v_res := pg_temp.sep_expect(format('select * from public.save_enneagram_result(' || v_args || ')', v_attempt, pg_temp.sep_answers(), pg_temp.sep_scores(3), v_no_storage));
  if v_res not like '22023:consent_required%' then raise exception 'FAIL sem assessment_storage: %', v_res; end if;
  v_res := pg_temp.sep_expect(format('select * from public.save_enneagram_result(' || v_args || ')', v_attempt, pg_temp.sep_answers(), pg_temp.sep_scores(3), v_storage_false));
  if v_res not like '22023:consent_required%' then raise exception 'FAIL assessment_storage recusado: %', v_res; end if;
  v_res := pg_temp.sep_expect(format('select * from public.save_enneagram_result(' || v_args || ')', v_attempt, pg_temp.sep_answers(), pg_temp.sep_scores(3), v_no_terms));
  if v_res not like '22023:consent_required%' then raise exception 'FAIL sem terms: %', v_res; end if;
  v_res := pg_temp.sep_expect(format('select * from public.save_enneagram_result(' || v_args || ')', v_attempt, pg_temp.sep_answers(), pg_temp.sep_scores(3), '[]'::jsonb));
  if v_res not like '22023:consent_required%' then raise exception 'FAIL sem nenhum consentimento: %', v_res; end if;

  -- nada foi gravado: nem contato, nem avaliacao, nem consentimento, nem evento
  if exists (select 1 from public.crm_contacts where email = 'sep-semconsent@test.invalid')
     or exists (select 1 from public.assessments where attempt_ref = v_attempt)
     or exists (select 1 from public.events where anonymous_id = v_attempt::text) then
    raise exception 'FAIL consentimento ausente deixou dados';
  end if;
  raise notice 'PASS sem assessment_storage, terms ou privacy concedidos: 22023 e nada gravado';

  -- tipos de consentimento fora da lista (enneagram_profile_share, inexistente) e repetidos
  v_res := pg_temp.sep_expect(format('select * from public.save_enneagram_result(' || v_args || ')', v_attempt, pg_temp.sep_answers(), pg_temp.sep_scores(3),
    v_ok || jsonb_build_array(jsonb_build_object('consent_type', 'enneagram_profile_share', 'document_version', 'v1', 'granted', true))));
  if v_res not like '22023:invalid_consent%' then raise exception 'FAIL enneagram_profile_share aceito: %', v_res; end if;
  v_res := pg_temp.sep_expect(format('select * from public.save_enneagram_result(' || v_args || ')', v_attempt, pg_temp.sep_answers(), pg_temp.sep_scores(3),
    v_ok || jsonb_build_array(jsonb_build_object('consent_type', 'terms', 'document_version', 'v1', 'granted', true))));
  if v_res not like '22023:invalid_consents%' then raise exception 'FAIL tipo repetido aceito: %', v_res; end if;
  v_res := pg_temp.sep_expect(format('select * from public.save_enneagram_result(' || v_args || ')', v_attempt, pg_temp.sep_answers(), pg_temp.sep_scores(3),
    jsonb_build_array(jsonb_build_object('consent_type', 'terms', 'document_version', '', 'granted', true))));
  if v_res not like '22023:invalid_consent%' then raise exception 'FAIL consentimento sem versao aceito: %', v_res; end if;
  v_res := pg_temp.sep_expect(format('select * from public.save_enneagram_result(' || v_args || ')', v_attempt, pg_temp.sep_answers(), pg_temp.sep_scores(3),
    jsonb_build_array(jsonb_build_object('consent_type', 'terms', 'document_version', 'v1', 'granted', 'true'))));
  if v_res not like '22023:invalid_consent%' then raise exception 'FAIL granted como texto aceito: %', v_res; end if;
  raise notice 'PASS lista fechada de consentimentos, sem repeticao, com versao e granted booleano';
end $$;

-- ---------------------------------------------------------------------
-- 6. Validação de entrada e coerência do tipo principal
-- ---------------------------------------------------------------------
do $$
declare
  v_res text;
  c text := pg_temp.sep_consents(false, false)::text;
  v_answers text := pg_temp.sep_answers()::text;
  v_scores text := pg_temp.sep_scores(3)::text;
  v_n integer;
  v_tie jsonb := '{"1":50,"2":50,"3":80,"4":50,"5":50,"6":50,"7":80,"8":50,"9":50}';
begin
  -- helper local para montar a chamada
  -- formato: (attempt, email, name, phone, answers, scores, primary, version)
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(null, 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_attempt_ref%' then raise exception 'FAIL attempt nulo: %', v_res; end if;

  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sem-arroba', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_email%' then raise exception 'FAIL email invalido: %', v_res; end if;

  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'X', '(98) 95555-1020', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_name%' then raise exception 'FAIL nome curto: %', v_res; end if;

  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', 'abc', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_phone%' then raise exception 'FAIL telefone invalido: %', v_res; end if;
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '12345', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_phone%' then raise exception 'FAIL telefone curto: %', v_res; end if;
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', null, %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_phone%' then raise exception 'FAIL telefone nulo: %', v_res; end if;

  -- respostas: vazio, nao-array, valor 0 e 6, id repetido, par malformado, id nao inteiro
  foreach v_answers in array array['[]', '{}', '"x"', '[[1,0]]', '[[1,6]]', '[[1,3],[1,4]]', '[[1]]', '[[1,2,3]]', '[1,2]', '[["a",3]]', '[[1.5,3]]', '[[1,3.5]]', '[[1,"3"]]', '[[-1,3]]'] loop
    v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
    if v_res not like '22023:invalid_answers%' then raise exception 'FAIL respostas % aceitas: %', v_answers, v_res; end if;
  end loop;
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, pg_temp.sep_answers(401), v_scores, c));
  if v_res not like '22023:invalid_answers%' then raise exception 'FAIL 401 respostas aceitas: %', v_res; end if;
  v_answers := pg_temp.sep_answers()::text;

  -- notas: faltando chave, chave extra, fora de 0..100, texto, nulo
  foreach v_scores in array array[
    '{"1":1,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1}',
    '{"1":1,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"10":1}',
    '{"1":1,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"9":1,"x":1}',
    '{"1":101,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"9":1}',
    '{"1":-1,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"9":1}',
    '{"1":"50","2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"9":1}',
    '{"1":null,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"9":1}',
    '[1,2,3,4,5,6,7,8,9]', 'null'
  ] loop
    v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '1', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
    if v_res not like '22023:invalid_scores%' then raise exception 'FAIL notas % aceitas: %', v_scores, v_res; end if;
  end loop;
  v_scores := pg_temp.sep_scores(3)::text;

  -- tipo principal incoerente com as notas; fora de 1..9; nulo
  foreach v_res in array array['4', '1', '10', '0', 'x', ''] loop
    if pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, %L, 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, v_res, c))
         not like '22023:invalid_primary_type%' then
      raise exception 'FAIL tipo principal % aceito para notas do tipo 3', v_res;
    end if;
  end loop;
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, null, 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_primary_type%' then raise exception 'FAIL tipo nulo: %', v_res; end if;

  -- empate: vence o MENOR numero (3), nunca o 7
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '7', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_tie, c));
  if v_res not like '22023:invalid_primary_type%' then raise exception 'FAIL empate resolvido para o maior numero: %', v_res; end if;
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-empate@test.invalid', 'Val Empate', '(98) 95555-1021', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, '{}')$q$, v_answers, v_tie, c));
  if v_res <> 'OK' then raise exception 'FAIL empate pelo menor numero recusado: %', v_res; end if;

  -- versao, utm, properties
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '3', '', '{}', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_scoring_version%' then raise exception 'FAIL versao vazia: %', v_res; end if;
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '3', 'v', '[]', %L::jsonb, '{}')$q$, v_answers, v_scores, c));
  if v_res not like '22023:invalid_utm%' then raise exception 'FAIL utm nao objeto: %', v_res; end if;
  v_res := pg_temp.sep_expect(format($q$select * from public.save_enneagram_result(gen_random_uuid(), 'sep-v@test.invalid', 'Val', '(98) 95555-1020', %L::jsonb, %L::jsonb, '3', 'v', '{}', %L::jsonb, %L::jsonb)$q$, v_answers, v_scores, c, jsonb_build_object('x', repeat('a', 3000))));
  if v_res not like '22023:invalid_properties%' then raise exception 'FAIL properties gigante: %', v_res; end if;

  -- nenhuma das recusas deixou contato ou avaliacao do e-mail de validacao
  select count(*) into v_n from public.crm_contacts where email = 'sep-v@test.invalid';
  if v_n <> 0 then raise exception 'FAIL validacao recusada deixou contato'; end if;
  raise notice 'PASS validacao de e-mail, nome, telefone, respostas, notas, tipo principal (empate pelo menor), versao, utm e properties';
end $$;

-- ---------------------------------------------------------------------
-- 7. Limite por contato: 10 VERIFICADAS em 24 h; a 11a = 54000; reenvio ainda funciona
-- ---------------------------------------------------------------------
do $$
declare
  v_contact bigint;
  v_res text;
  r record;
  i integer;
begin
  -- 9 avaliacoes verificadas ja existentes + a chamada (pendente) = a 10a: passa
  insert into public.crm_contacts (full_name, email, phone) values ('Limite', 'sep-limite@test.invalid', '(98) 95555-1030') returning id into v_contact;
  for i in 1..9 loop
    insert into public.assessments (contact_id, instrument, status, completed_at, answered_count, verified_at)
    values (v_contact, 'enneagram_v1', 'completed', now(), 162, now());
  end loop;
  select * into r from pg_temp.sep_save('c0000000-0000-4000-8000-000000000020', 'sep-limite@test.invalid', '(98) 95555-1030', 2, false, true, 'Limite');
  if (select count(*) from public.assessments where contact_id = v_contact) <> 10 then raise exception 'FAIL a 10a avaliacao deveria passar'; end if;

  -- a 10a e pendente: nao conta. Com 10 VERIFICADAS, a proxima = 54000 e nada gravado
  insert into public.assessments (contact_id, instrument, status, completed_at, answered_count, verified_at)
  values (v_contact, 'enneagram_v1', 'completed', now(), 162, now());
  v_res := pg_temp.sep_expect($q$select * from pg_temp.sep_save('c0000000-0000-4000-8000-000000000021', 'sep-limite@test.invalid', '(98) 95555-1030')$q$);
  if v_res not like '54000:rate_limited%' then raise exception 'FAIL 11a nao deu 54000: %', v_res; end if;
  if (select count(*) from public.assessments where contact_id = v_contact) <> 11
     or exists (select 1 from public.events where anonymous_id = 'c0000000-0000-4000-8000-000000000021') then
    raise exception 'FAIL 11a deixou dados';
  end if;

  -- reenvio da 10a (ja gravada) continua sendo sucesso mesmo no limite
  select * into r from pg_temp.sep_save('c0000000-0000-4000-8000-000000000020', 'sep-limite@test.invalid', '(98) 95555-1030', 2, false, true, 'Limite');
  if r.assessment_id is null then raise exception 'FAIL reenvio no limite'; end if;

  -- avaliacoes com mais de 24 h nao contam
  update public.assessments set created_at = now() - interval '25 hours' where contact_id = v_contact and attempt_ref is null;
  select * into r from pg_temp.sep_save('c0000000-0000-4000-8000-000000000022', 'sep-limite@test.invalid', '(98) 95555-1030', 2, false, true, 'Limite');
  if r.assessment_id is null then raise exception 'FAIL avaliacoes antigas contaram no limite'; end if;
  raise notice 'PASS limite de 10 verificadas em 24 h por contato (54000), reenvio permitido e janela de 24 h';
end $$;

-- ---------------------------------------------------------------------
-- 8. Telefone: o novo vence (com registro); mudar só a formatação não é troca
-- ---------------------------------------------------------------------
do $$
declare
  v_contact bigint;
  r record;
begin
  -- lead que veio da lista de espera com outro telefone
  insert into public.crm_contacts (full_name, email, phone, stage) values ('Lista Espera', 'sep-fone@test.invalid', '(98) 95555-1040', 'lead_captured') returning id into v_contact;

  -- mesmo numero em outro formato: nada muda, nem auditoria
  perform pg_temp.sep_save('c0000000-0000-4000-8000-000000000030', 'sep-fone@test.invalid', '+55 98 95555-1040', 4, false, true, 'Lista Espera');
  if (select phone from public.crm_contacts where id = v_contact) <> '(98) 95555-1040' then raise exception 'FAIL mudou so a formatacao'; end if;
  select * into r from public.events where contact_id = v_contact and event_name = 'result_saved';
  if (r.properties ->> 'phone_changed')::boolean then raise exception 'FAIL phone_changed verdadeiro sem troca'; end if;

  -- numero diferente (refazendo o teste): o informado agora vence
  perform pg_temp.sep_save('c0000000-0000-4000-8000-000000000031', 'sep-fone@test.invalid', '(98) 95555-1041', 4, false, true, 'Lista Espera');
  if (select phone from public.crm_contacts where id = v_contact) <> '(98) 95555-1041' then raise exception 'FAIL telefone novo nao venceu'; end if;
  if not exists (select 1 from public.events where contact_id = v_contact and event_name = 'result_saved'
                    and anonymous_id = 'c0000000-0000-4000-8000-000000000031' and (properties ->> 'phone_changed')::boolean) then
    raise exception 'FAIL evento sem phone_changed';
  end if;
  -- auditoria (trigger de crm_contacts): registra que o telefone mudou, sem o valor
  if not exists (select 1 from public.audit_log where entity_table = 'crm_contacts' and entity_id = v_contact::text
                    and diff -> 'phone' = '{"changed": true}'::jsonb) then
    raise exception 'FAIL troca de telefone sem auditoria';
  end if;
  if exists (select 1 from public.audit_log where entity_table = 'crm_contacts' and entity_id = v_contact::text
                and diff::text like '%95555-104%') then
    raise exception 'FAIL auditoria vazou o telefone';
  end if;
  -- o Guia agora reconhece o numero novo, nao o antigo
  if (select count(*) from public.assessments where contact_id = v_contact) <> 2 then raise exception 'FAIL avaliacoes do contato'; end if;
  raise notice 'PASS telefone informado agora vence, so formatacao nao troca, troca fica no audit_log sem o numero';
end $$;

-- ---------------------------------------------------------------------
-- 9. Estágio nunca regride; cartão não vincula user_id; policy do dono segue valendo
-- ---------------------------------------------------------------------
do $$
declare
  v_contact bigint;
  v_user constant uuid := 'a0000000-0000-0000-0000-0000000000e2';
  v_other constant uuid := 'a0000000-0000-0000-0000-0000000000e3';
  v_assessment bigint;
  n integer;
begin
  -- estagio mais avancado nao regride
  insert into public.crm_contacts (full_name, email, phone, stage) values ('Avancada', 'sep-avancada@test.invalid', '(98) 95555-1050', 'result_viewed') returning id into v_contact;
  perform pg_temp.sep_save('c0000000-0000-4000-8000-000000000040', 'sep-avancada@test.invalid', '(98) 95555-1050');
  if (select stage from public.crm_contacts where id = v_contact) <> 'result_viewed' then raise exception 'FAIL estagio regrediu'; end if;

  -- contato com conta: o cartao NAO vincula user_id (sem prova de posse do e-mail, C1);
  -- a policy "propria" continua valendo para o que for vinculado por fluxo verificado
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values (v_user, 'sep-conta@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Com Conta"}');
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values (v_other, 'sep-outra@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Outra Conta"}');
  select id into v_contact from public.crm_contacts where user_id = v_user;
  if v_contact is null then
    insert into public.crm_contacts (user_id, full_name, email, phone) values (v_user, 'Com Conta', 'sep-conta@test.invalid', '(98) 95555-1051') returning id into v_contact;
  end if;
  select assessment_id into v_assessment from pg_temp.sep_save('c0000000-0000-4000-8000-000000000041', 'sep-conta@test.invalid', '(98) 95555-1051', 6, true, true, 'Com Conta');
  if (select user_id from public.assessments where id = v_assessment) is not null then
    raise exception 'FAIL avaliacao do cartao vinculou user_id da conta';
  end if;
  if (select user_id from public.events where contact_id = v_contact and event_name = 'result_saved') is not null then
    raise exception 'FAIL evento result_saved vinculou user_id';
  end if;
  -- nem a verificacao do telefone vincula a conta
  perform public.verify_assessment_submission('c0000000-0000-4000-8000-000000000041', '(98) 95555-1051', 'whatsapp_otp');
  if (select user_id from public.assessments where id = v_assessment) is not null then
    raise exception 'FAIL verificacao vinculou user_id';
  end if;

  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', v_user), true);
  set local role authenticated;
  select count(*) into n from public.assessments where id = v_assessment;
  if n <> 0 then reset role; raise exception 'FAIL dono ve avaliacao que o cartao nao vinculou a ele'; end if;
  reset role;

  -- a policy do dono segue valendo para avaliacao vinculada por fluxo verificado
  update public.assessments set user_id = v_user where id = v_assessment;
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', v_user), true);
  set local role authenticated;
  select count(*) into n from public.assessments where id = v_assessment;
  if n <> 1 then reset role; raise exception 'FAIL dono nao ve o proprio resultado'; end if;
  select count(*) into n from public.assessment_results where assessment_id = v_assessment;
  if n <> 1 then reset role; raise exception 'FAIL dono nao ve o proprio resultado (results)'; end if;
  reset role;
  perform set_config('request.jwt.claims', format('{"role":"authenticated","sub":"%s"}', v_other), true);
  set local role authenticated;
  select count(*) into n from public.assessments where id = v_assessment;
  if n <> 0 then reset role; raise exception 'FAIL outra conta ve resultado alheio'; end if;
  select count(*) into n from public.assessment_results where assessment_id = v_assessment;
  if n <> 0 then reset role; raise exception 'FAIL outra conta ve nota alheia'; end if;
  reset role;

  -- anon nao le nada
  set local role anon;
  if pg_temp.sep_expect($q$select 1 from public.assessments limit 1$q$) not like '42501:%' then reset role; raise exception 'FAIL anon le assessments'; end if;
  reset role;
  raise notice 'PASS estagio nao regride; cartao nao vincula user_id; dono (vinculo verificado) ve o resultado, outra conta e anon nao';
end $$;

rollback;
