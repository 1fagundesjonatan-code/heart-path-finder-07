-- Consentimento, retencao, tentativas e marcadores de turno (migration 20261221000100).
-- Roda inteiro em uma transacao e termina em ROLLBACK: nao deixa dados.
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com excecao 'FAIL ...'.
-- Dados de analytics ficam em 2020-01-15 (America/Sao_Paulo) para nao se misturar
-- com ligacoes reais; o teste da retencao usa linhas proprias (nao depende do resto).

begin;

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('b0000000-0000-0000-0000-000000000001', 'cra-admin@test.invalid',  'authenticated', 'authenticated', '{"full_name":"CRA Admin"}'),
  ('b0000000-0000-0000-0000-000000000002', 'cra-collab@test.invalid', 'authenticated', 'authenticated', '{"full_name":"CRA Collab"}');

insert into public.user_roles (user_id, role) values
  ('b0000000-0000-0000-0000-000000000001', 'admin'),
  ('b0000000-0000-0000-0000-000000000002', 'collaborator')
on conflict (user_id, role) do nothing;

-- tentativas do dia de analytics (created_at nao e coluna gravavel pelo servidor: insere como dono)
insert into public.voice_call_attempts (created_at, platform, outcome, error_code, conversation_id)
select timestamptz '2020-01-15 15:00:00-03' + (g * interval '1 minute'), 'ios', 'session_created', null, null
  from generate_series(1, 8) g;
insert into public.voice_call_attempts (created_at, platform, outcome, error_code) values
  ('2020-01-15 16:00:00-03', 'android', 'rate_limited', null),
  ('2020-01-15 16:01:00-03', null,      'draining',     null),
  ('2020-01-15 16:02:00-03', 'ios',     'token_error',  'APICallError');
insert into public.voice_call_attempts (created_at, platform, outcome, conversation_id) values
  ('2020-01-15 17:00:00-03', 'ios', 'bind_not_found', 'conv-bnf-1'),
  ('2020-01-15 17:01:00-03', 'ios', 'bind_not_found', 'conv-bnf-2');

-- 0. estrutura
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.voice_call_attempts'::regclass) then
    raise exception 'FAIL RLS desligado em voice_call_attempts';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'voice_call_transcripts_require_consent'
                    and tgrelid = 'public.voice_call_transcripts'::regclass and not tgisinternal) then
    raise exception 'FAIL trigger de consentimento ausente';
  end if;
  raise notice 'PASS RLS em voice_call_attempts e trigger de consentimento presentes';
end $$;

-- 1. consentimento (service_role)
do $$
declare
  v_nc  uuid;  -- sem consentimento
  v_ok  uuid;  -- com consentimento
  v_rev uuid;  -- consentimento revogado depois
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  -- o padrao e NAO consentir
  insert into public.voice_calls (conversation_id, caller_phone, first_name)
  values ('cra-nc', '5511911112222', 'Ana') returning id into v_nc;
  if (select transcript_consent from public.voice_calls where id = v_nc) is distinct from false then
    raise exception 'FAIL transcript_consent deveria ser false por padrao';
  end if;
  raise notice 'PASS transcript_consent false por padrao';

  begin
    insert into public.voice_call_transcripts (call_id, turns) values (v_nc, '[{"role":"user","content":"oi"}]');
    raise exception 'FAIL transcricao gravada sem consentimento';
  exception when check_violation then
    raise notice 'PASS transcricao sem consentimento e recusada pelo banco';
  end;

  begin
    insert into public.voice_calls (conversation_id, caller_phone, first_name, transcript_consent)
    values ('cra-nover', '5511911112222', 'Ana', true);
    raise exception 'FAIL consentimento sem versao aceito';
  exception when check_violation then
    raise notice 'PASS consentimento exige consent_version';
  end;

  insert into public.voice_calls (conversation_id, caller_phone, first_name, transcript_consent, consent_version)
  values ('cra-ok', '5511911112222', 'Ana', true, '2026-12-21') returning id into v_ok;
  insert into public.voice_call_transcripts (call_id, turns)
  values (v_ok, '[{"role":"user","content":"ola"},{"role":"assistant","content":"ola, Ana"}]');
  update public.voice_call_transcripts set turns = turns || '[{"role":"user","content":"tchau"}]'::jsonb where call_id = v_ok;
  raise notice 'PASS transcricao com consentimento: insert e update';

  -- memoria: so ligacoes com consentimento
  insert into public.voice_calls (conversation_id, caller_phone, first_name, transcript_consent, consent_version)
  values ('cra-rev', '5511911112222', 'Ana', true, '2026-12-21') returning id into v_rev;
  insert into public.voice_call_transcripts (call_id, turns) values (v_rev, '[{"role":"user","content":"segredo"}]');
  if (select count(*) from public.voice_recent_turns('5511911112222')) <> 4 then
    raise exception 'FAIL voice_recent_turns deveria devolver 3+1 turnos das ligacoes com consentimento';
  end if;

  -- revogar apaga a transcricao e some da memoria
  update public.voice_calls set transcript_consent = false where id = v_rev;
  if exists (select 1 from public.voice_call_transcripts where call_id = v_rev) then
    raise exception 'FAIL revogar o consentimento nao apagou a transcricao';
  end if;
  if exists (select 1 from public.voice_recent_turns('5511911112222') where content = 'segredo') then
    raise exception 'FAIL turnos revogados ainda na memoria';
  end if;
  raise notice 'PASS revogar consentimento apaga a transcricao';

  -- transcricao legada (gravada antes do consentimento existir): fica oculta da memoria
  reset role;
  alter table public.voice_call_transcripts disable trigger voice_call_transcripts_require_consent;
  insert into public.voice_call_transcripts (call_id, turns) values (v_nc, '[{"role":"user","content":"legado"}]');
  alter table public.voice_call_transcripts enable trigger voice_call_transcripts_require_consent;
  set local role service_role;
  if exists (select 1 from public.voice_recent_turns('5511911112222') where content = 'legado') then
    raise exception 'FAIL voice_recent_turns devolveu ligacao sem consentimento';
  end if;
  raise notice 'PASS voice_recent_turns ignora ligacao sem consentimento';

  begin
    update public.voice_calls set anonymized_at = now() where id = v_ok;
    raise exception 'FAIL service_role escreveu anonymized_at';
  exception when insufficient_privilege then
    raise notice 'PASS anonymized_at so pela funcao de retencao';
  end;
  begin
    update public.voice_calls set caller_phone = null, first_name = null where id = v_ok;
    raise exception 'FAIL service_role anulou telefone';
  exception when insufficient_privilege then
    raise notice 'PASS service_role nao edita telefone/nome';
  end;
  reset role;
end $$;

-- 2. voice_call_attempts (service_role): append-only, lista fechada, hash
do $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  insert into public.voice_call_attempts (platform, outcome, error_code, conversation_id, phone_hash)
  values ('expo_go', 'session_created', null, null, repeat('ab', 32));
  raise notice 'PASS service_role registra tentativa';

  begin
    insert into public.voice_call_attempts (outcome) values ('inventado');
    raise exception 'FAIL outcome fora da lista aceito';
  exception when check_violation then
    raise notice 'PASS outcome em lista fechada';
  end;
  begin
    insert into public.voice_call_attempts (outcome, phone_hash) values ('paused', '5511911112222');
    raise exception 'FAIL telefone cru aceito em phone_hash';
  exception when check_violation then
    raise notice 'PASS phone_hash so aceita hex de 64 caracteres (nunca o telefone)';
  end;
  begin
    insert into public.voice_call_attempts (outcome, platform) values ('paused', 'tv');
    raise exception 'FAIL platform invalida aceita';
  exception when check_violation then
    raise notice 'PASS platform em lista fechada (attempts)';
  end;
  begin
    update public.voice_call_attempts set outcome = 'paused';
    raise exception 'FAIL service_role editou tentativa';
  exception when insufficient_privilege then
    raise notice 'PASS tentativas sao append-only (sem update)';
  end;
  begin
    delete from public.voice_call_attempts;
    raise exception 'FAIL service_role apagou tentativa';
  exception when insufficient_privilege then
    raise notice 'PASS tentativas sao append-only (sem delete)';
  end;
  begin
    insert into public.voice_call_attempts (outcome, created_at) values ('paused', '2020-01-01');
    raise exception 'FAIL service_role forjou created_at';
  exception when insufficient_privilege then
    raise notice 'PASS created_at nao e gravavel pelo servidor';
  end;
  reset role;
end $$;

-- 3. marcadores de turno e analytics (service_role), dia 2020-01-15
do $$
declare
  v_call uuid;
  r record;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  insert into public.voice_calls (conversation_id, caller_phone, first_name, platform, started_at,
                                  transcript_consent, consent_version)
  values ('cra-an', '5511933334444', 'Beto', 'ios', '2020-01-15 15:00:00-03', true, 'v1')
  returning id into v_call;

  insert into public.voice_call_turns (call_id, turn_index, started_at, first_text_ms) values
    (v_call, 0, '2020-01-15 15:01:00-03', 900);
  insert into public.voice_call_turns (call_id, turn_index, started_at, first_text_ms, filler) values
    (v_call, 1, '2020-01-15 15:02:00-03', 4000, true);
  insert into public.voice_call_turns (call_id, turn_index, started_at, first_text_ms, retried) values
    (v_call, 2, '2020-01-15 15:03:00-03', 1500, true);
  insert into public.voice_call_turns (call_id, turn_index, started_at, filler, recovered) values
    (v_call, 3, '2020-01-15 15:04:00-03', true, 'timeout');
  insert into public.voice_call_turns (call_id, turn_index, started_at, error_code) values
    (v_call, 4, '2020-01-15 15:05:00-03', 'APICallError');

  begin
    insert into public.voice_call_turns (call_id, turn_index, started_at, recovered) values (v_call, 9, now(), 'whatever');
    raise exception 'FAIL recovered fora da lista aceito';
  exception when check_violation then
    raise notice 'PASS recovered em lista fechada';
  end;

  select * into r from public.voice_daily_summary('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03');
  if r.turns <> 5 then raise exception 'FAIL turns = %', r.turns; end if;
  -- erro de verdade = error_code OU recovered: 2 de 5. filler/retried sozinhos nao contam.
  if r.pct_turns_error <> 40.0 then raise exception 'FAIL pct_turns_error = % (esperado 40.0)', r.pct_turns_error; end if;
  if r.pct_turns_recovered <> 20.0 then raise exception 'FAIL pct_turns_recovered = %', r.pct_turns_recovered; end if;
  if r.pct_turns_filler <> 40.0 then raise exception 'FAIL pct_turns_filler = %', r.pct_turns_filler; end if;
  raise notice 'PASS pct_turns_error conta so erro de verdade; filler e retried a parte';

  if (select count(*) from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03') where kind = 'turn_error') <> 2
     or not exists (select 1 from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03')
                     where kind = 'turn_error' and error_code = 'timeout_recovered')
     or not exists (select 1 from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03')
                     where kind = 'turn_error' and error_code = 'APICallError') then
    raise exception 'FAIL turn_error deve trazer so recovered e error_code (2 linhas)';
  end if;
  raise notice 'PASS turn_error ignora filler e retried; recovered aparece como *_recovered';

  -- tentativas: 8 sucessos, 3 falhas (11 tentativas), 2 bind_not_found a parte
  if r.attempts <> 11 or r.pct_attempt_success <> 72.7 or r.bind_not_found <> 2 then
    raise exception 'FAIL resumo de tentativas: % / % / %', r.attempts, r.pct_attempt_success, r.bind_not_found;
  end if;
  raise notice 'PASS voice_daily_summary: tentativas, %% de sucesso e bind_not_found';

  if (select count(*) from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03')
       where kind = 'attempt_failed') <> 5
     or (select count(*) from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03')
          where kind = 'attempt_failed' and outcome = 'bind_not_found') <> 2
     or (select error_code from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03')
          where kind = 'attempt_failed' and outcome = 'token_error') <> 'APICallError' then
    raise exception 'FAIL attempt_failed';
  end if;
  if (select rate_pct from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03')
       where kind = 'day_attempts_failing') is distinct from 27.3 then
    raise exception 'FAIL day_attempts_failing (27.3%% de 11 tentativas > 20%%)';
  end if;
  if exists (select 1 from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03', 3000, 5, 500, 30)
              where kind = 'day_attempts_failing')
     or exists (select 1 from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03', 3000, 5, 500, 20, 12)
              where kind = 'day_attempts_failing') then
    raise exception 'FAIL day_attempts_failing deve respeitar limiar e amostra minima';
  end if;
  raise notice 'PASS voice_anomalies: attempt_failed e day_attempts_failing com limiar e amostra minima';

  -- chamada com a assinatura antiga (5 argumentos) continua valendo
  perform count(*) from public.voice_anomalies('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03', 3000, 5, 500);
  perform * from public.voice_daily_summary('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03');
  raise notice 'PASS chamadas com a assinatura anterior seguem validas';
  reset role;
end $$;

-- 4. retencao
do $$
declare
  v_old uuid; v_new uuid;
  r record;
  v_n bigint;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  insert into public.voice_calls (conversation_id, caller_phone, first_name, platform, started_at, ended_at, end_reason,
                                  transcript_consent, consent_version, enneagram_type)
  values ('cra-purge-old', '5511955556666', 'Carla', 'android', now() - interval '200 days',
          now() - interval '200 days' + interval '3 minutes', 'user_hangup', true, 'v1', 7)
  returning id into v_old;
  insert into public.voice_call_transcripts (call_id, turns) values (v_old, '[{"role":"user","content":"antigo"}]');
  insert into public.voice_call_turns (call_id, turn_index, started_at, first_text_ms, total_ms)
  values (v_old, 0, now() - interval '200 days', 1000, 2000);

  insert into public.voice_calls (conversation_id, caller_phone, first_name, started_at, transcript_consent, consent_version)
  values ('cra-purge-new', '5511955556666', 'Carla', now() - interval '10 days', true, 'v1')
  returning id into v_new;
  insert into public.voice_call_transcripts (call_id, turns) values (v_new, '[{"role":"user","content":"recente"}]');

  -- tentativas antigas/novas com hash (created_at so como dono)
  reset role;
  insert into public.voice_call_attempts (created_at, outcome, phone_hash) values
    (now() - interval '200 days', 'rate_limited', repeat('cd', 32)),
    (now() - interval '10 days',  'rate_limited', repeat('ef', 32));
  set local role service_role;

  begin
    perform public.voice_purge_expired(3);
    raise exception 'FAIL prazo menor que 7 dias aceito';
  exception when invalid_parameter_value then
    raise notice 'PASS retencao recusa prazo < 7 dias';
  end;
  begin
    perform public.voice_purge_expired(null);
    raise exception 'FAIL prazo nulo aceito';
  exception when invalid_parameter_value then
    raise notice 'PASS retencao recusa prazo nulo';
  end;

  select * into r from public.voice_purge_expired();   -- 180 dias
  if r.transcripts_deleted < 1 or r.calls_anonymized < 1 or r.attempts_anonymized < 1 then
    raise exception 'FAIL contagens da retencao: % / % / %', r.transcripts_deleted, r.calls_anonymized, r.attempts_anonymized;
  end if;

  if exists (select 1 from public.voice_call_transcripts where call_id = v_old) then
    raise exception 'FAIL transcricao vencida nao apagada';
  end if;
  if not exists (select 1 from public.voice_call_transcripts where call_id = v_new) then
    raise exception 'FAIL transcricao recente foi apagada';
  end if;
  raise notice 'PASS retencao apaga so transcricoes vencidas';

  select * into r from public.voice_calls where id = v_old;
  if r.caller_phone is not null or r.first_name is not null or r.anonymized_at is null then
    raise exception 'FAIL ligacao vencida nao anonimizada';
  end if;
  if r.platform <> 'android' or r.enneagram_type <> 7 or r.duration_seconds <> 180 or r.end_reason <> 'user_hangup' then
    raise exception 'FAIL metricas da ligacao anonimizada foram perdidas';
  end if;
  if not exists (select 1 from public.voice_call_turns where call_id = v_old) then
    raise exception 'FAIL turnos da ligacao anonimizada foram perdidos';
  end if;
  select * into r from public.voice_calls where id = v_new;
  if r.caller_phone is null or r.first_name is null or r.anonymized_at is not null then
    raise exception 'FAIL ligacao recente foi anonimizada';
  end if;
  raise notice 'PASS retencao anonimiza telefone e nome e mantem as metricas';

  select count(*) into v_n from public.voice_call_attempts where phone_hash is null and outcome = 'rate_limited'
     and created_at < now() - interval '100 days';
  if v_n < 1 or (select count(*) from public.voice_call_attempts where phone_hash = repeat('ef', 32)) <> 1 then
    raise exception 'FAIL hash do telefone nas tentativas';
  end if;
  raise notice 'PASS retencao anula phone_hash das tentativas vencidas';

  select * into r from public.voice_purge_expired();
  if r.transcripts_deleted <> 0 or r.calls_anonymized <> 0 or r.attempts_anonymized <> 0 then
    raise exception 'FAIL segunda execucao deveria nao fazer nada';
  end if;
  raise notice 'PASS retencao e idempotente';

  -- prazo menor: a ligacao de 10 dias passa a vencer
  perform public.voice_purge_expired(7);
  if exists (select 1 from public.voice_call_transcripts where call_id = v_new) then
    raise exception 'FAIL prazo de 7 dias deveria apagar a transcricao de 10 dias';
  end if;
  raise notice 'PASS prazo parametrizavel';
  reset role;
end $$;

-- 5. acesso: anon e papeis comuns nao leem nem purgam; admin le tentativas
do $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    perform count(*) from public.voice_call_attempts;
    raise exception 'FAIL anon leu voice_call_attempts';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem select em voice_call_attempts';
  end;
  begin
    perform public.voice_purge_expired();
    raise exception 'FAIL anon executou voice_purge_expired';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem execute em voice_purge_expired';
  end;
  reset role;

  perform set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  set local role authenticated;
  if (select count(*) from public.voice_call_attempts) <> 0 then
    raise exception 'FAIL collaborator viu tentativas';
  end if;
  begin
    perform public.voice_purge_expired();
    raise exception 'FAIL authenticated executou voice_purge_expired';
  exception when insufficient_privilege then
    raise notice 'PASS authenticated sem execute em voice_purge_expired';
  end;
  begin
    insert into public.voice_call_attempts (outcome) values ('paused');
    raise exception 'FAIL authenticated escreveu tentativa';
  exception when insufficient_privilege then
    raise notice 'PASS escrita de tentativas so por service_role';
  end;
  reset role;

  perform set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  if (select count(*) from public.voice_call_attempts) < 13 then
    raise exception 'FAIL admin nao leu as tentativas';
  end if;
  if not exists (select 1 from public.voice_daily_summary('2020-01-15 00:00:00-03', '2020-01-16 00:00:00-03')
                  where attempts = 11) then
    raise exception 'FAIL admin sem resumo de tentativas';
  end if;
  raise notice 'PASS admin le tentativas e o resumo';
  reset role;
end $$;

-- 6. agenda (so se pg_cron estiver instalado)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'voice_purge_expired') then
      raise exception 'FAIL pg_cron instalado, mas voice_purge_expired nao agendada';
    end if;
    raise notice 'PASS voice_purge_expired agendada no pg_cron';
  else
    raise notice 'SKIP pg_cron nao instalado: agenda nao verificada';
  end if;
end $$;

rollback;
