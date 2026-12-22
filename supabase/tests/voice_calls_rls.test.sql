-- Tabelas voice_* e RPCs de analytics (migration 20261219000100; transcricao exige consentimento desde 20261221000100).
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com exceção 'FAIL ...'.

begin;

-- Isolamento sem tocar em dados reais: toda linha de teste usa o telefone ficticio 5500000007777 e
-- instantes em 2099 (base 12:00 UTC). As contagens exatas olham so a janela de 2099 e esse telefone,
-- onde nao existe ligacao real. Nao ha delete amplo: o unico delete mira a propria linha (v_call).

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('a0000000-0000-0000-0000-000000000001', 'rls-admin@test.invalid',   'authenticated', 'authenticated', '{"full_name":"RLS Admin"}'),
  ('a0000000-0000-0000-0000-000000000002', 'rls-collab@test.invalid',  'authenticated', 'authenticated', '{"full_name":"RLS Collab"}'),
  ('a0000000-0000-0000-0000-000000000003', 'rls-client1@test.invalid', 'authenticated', 'authenticated', '{"full_name":"RLS Client 1"}');

insert into public.user_roles (user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'admin'),
  ('a0000000-0000-0000-0000-000000000002', 'collaborator'),
  ('a0000000-0000-0000-0000-000000000003', 'client')
on conflict (user_id, role) do nothing;

-- 0. RLS ligado nas três tabelas
do $$
declare t text;
begin
  foreach t in array array['voice_calls', 'voice_call_turns', 'voice_call_transcripts'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'FAIL RLS desligado em %', t;
    end if;
  end loop;
  raise notice 'PASS RLS ligado nas tres tabelas';
end $$;

-- 1. service_role (servidor de voz): abre, registra turnos, transcrição, fecha
do $$
declare
  v_call uuid;
  v_call2 uuid;
  v_dur integer;
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  insert into public.voice_calls (conversation_id, caller_phone, first_name, enneagram_type, platform, started_at,
                                  transcript_consent, consent_version)
  values ('conv-1', '5500000007777', 'Maria', 4, 'expo_go', timestamptz '2099-01-01 12:00:00+00' - interval '10 minutes', true, 'test-v1')
  returning id into v_call;

  begin
    insert into public.voice_calls (conversation_id, caller_phone, first_name) values ('conv-1', '5500000007777', 'Maria');
    raise exception 'FAIL conversation_id duplicado aceito';
  exception when unique_violation then
    raise notice 'PASS conversation_id unico';
  end;
  begin
    insert into public.voice_calls (conversation_id, caller_phone, first_name) values ('conv-x', '(11) 98888-7777', 'Maria');
    raise exception 'FAIL telefone nao normalizado aceito';
  exception when check_violation then
    raise notice 'PASS telefone so com digitos';
  end;
  begin
    insert into public.voice_calls (conversation_id, caller_phone, first_name, platform) values ('conv-y', '5500000007777', 'Maria', 'tv');
    raise exception 'FAIL platform invalida aceita';
  exception when check_violation then
    raise notice 'PASS platform em lista fechada';
  end;

  begin
    update public.voice_calls set ended_at = timestamptz '2099-01-01 12:00:00+00' where id = v_call;
    raise exception 'FAIL ended_at sem end_reason aceito';
  exception when check_violation then
    raise notice 'PASS ended_at e end_reason andam juntos';
  end;

  insert into public.voice_call_turns (call_id, turn_index, started_at, first_text_ms, total_ms, steps, model)
  values (v_call, 0, timestamptz '2099-01-01 12:00:00+00' - interval '9 minutes', 1200, 3000, 1, 'm');
  insert into public.voice_call_turns (call_id, turn_index, started_at, first_text_ms, total_ms, steps,
                                       used_knowledge_tool, knowledge_calls, knowledge_ms, model)
  values (v_call, 1, timestamptz '2099-01-01 12:00:00+00' - interval '8 minutes', 4100, 6000, 2, true, 1, 900, 'm');
  insert into public.voice_call_turns (call_id, turn_index, started_at, error_code)
  values (v_call, 2, timestamptz '2099-01-01 12:00:00+00' - interval '7 minutes', 'model_timeout');
  raise notice 'PASS service_role registra turnos';

  begin
    insert into public.voice_call_turns (call_id, turn_index, started_at) values (v_call, 1, timestamptz '2099-01-01 12:00:00+00');
    raise exception 'FAIL turn_index duplicado aceito';
  exception when unique_violation then
    raise notice 'PASS (call_id, turn_index) unico';
  end;
  begin
    insert into public.voice_call_turns (call_id, turn_index, started_at, used_knowledge_tool, knowledge_calls)
    values (v_call, 9, timestamptz '2099-01-01 12:00:00+00', true, 0);
    raise exception 'FAIL used_knowledge_tool incoerente aceito';
  exception when check_violation then
    raise notice 'PASS used_knowledge_tool coerente com knowledge_calls';
  end;
  begin
    update public.voice_call_turns set first_text_ms = 1 where call_id = v_call;
    raise exception 'FAIL service_role editou turno';
  exception when insufficient_privilege then
    raise notice 'PASS turnos sao append-only para service_role';
  end;

  insert into public.voice_call_transcripts (call_id, turns)
  values (v_call, '[{"role":"user","content":"oi"},{"role":"assistant","content":"oi, Maria"}]');
  begin
    insert into public.voice_call_transcripts (call_id, turns) values (v_call, '{"a":1}');
    raise exception 'FAIL turns nao-array aceito';
  exception when unique_violation or check_violation then
    raise notice 'PASS transcricao exige array (e 1 por ligacao)';
  end;

  update public.voice_calls set ended_at = timestamptz '2099-01-01 12:00:00+00', end_reason = 'completed', agent_version_id = null where id = v_call;
  select duration_seconds into v_dur from public.voice_calls where id = v_call;
  if v_dur is distinct from 600 then raise exception 'FAIL duration_seconds = %', v_dur; end if;
  raise notice 'PASS duration_seconds gerada';

  begin
    update public.voice_calls set first_name = 'X' where id = v_call;
    raise exception 'FAIL service_role editou first_name';
  exception when insufficient_privilege then
    raise notice 'PASS service_role so atualiza campos de fechamento';
  end;

  -- segunda ligacao do mesmo telefone, caiu sem nenhum turno
  insert into public.voice_calls (conversation_id, caller_phone, first_name, started_at, ended_at, end_reason,
                                  transcript_consent, consent_version)
  values ('conv-2', '5500000007777', 'Maria', timestamptz '2099-01-01 12:00:00+00' - interval '5 minutes', timestamptz '2099-01-01 12:00:00+00' - interval '4 minutes', 'dropped',
          true, 'test-v1')
  returning id into v_call2;
  insert into public.voice_call_transcripts (call_id, turns) values (v_call2, '[{"role":"user","content":"alo"}]');

  -- memoria: ordem cronologica, limite e exclusao da ligacao em curso
  if (select string_agg(content, '|' order by ord) from (select content, row_number() over () ord from public.voice_recent_turns('5500000007777')) x)
       is distinct from 'oi|oi, Maria|alo' then
    raise exception 'FAIL voice_recent_turns ordem/conteudo';
  end if;
  if (select count(*) from public.voice_recent_turns('5500000007777', 2)) <> 2
     or (select content from public.voice_recent_turns('5500000007777', 2) limit 1) <> 'oi, Maria' then
    raise exception 'FAIL voice_recent_turns limite deve manter os mais recentes';
  end if;
  if (select count(*) from public.voice_recent_turns('5500000007777', 40, 'conv-2')) <> 2 then
    raise exception 'FAIL voice_recent_turns nao excluiu a ligacao em curso';
  end if;
  if (select count(*) from public.voice_recent_turns('5500000000000')) <> 0 then
    raise exception 'FAIL voice_recent_turns vazou outro telefone';
  end if;
  raise notice 'PASS voice_recent_turns: ordem, limite, exclusao e isolamento por telefone';

  -- analytics (service_role)
  if (select count(*) from public.voice_daily_summary(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')) <> 1 then
    raise exception 'FAIL voice_daily_summary';
  end if;
  if (select calls from public.voice_daily_summary(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')) <> 2
     or (select turns from public.voice_daily_summary(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')) <> 3 then
    raise exception 'FAIL voice_daily_summary contagens';
  end if;
  if (select count(*) from public.voice_slow_turns(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')) <> 1
     or (select first_text_ms from public.voice_slow_turns(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')) <> 4100 then
    raise exception 'FAIL voice_slow_turns';
  end if;
  if (select count(*) from public.voice_slow_turns(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00', 1000)) <> 2 then
    raise exception 'FAIL voice_slow_turns limiar parametrizavel';
  end if;
  raise notice 'PASS voice_daily_summary e voice_slow_turns';

  if (select count(*) from public.voice_anomalies(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')
        where kind = 'call_dropped') <> 1
     or (select count(*) from public.voice_anomalies(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')
        where kind = 'call_no_turns') <> 1
     or (select count(*) from public.voice_anomalies(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')
        where kind = 'turn_error' and error_code = 'model_timeout') <> 1 then
    raise exception 'FAIL voice_anomalies';
  end if;
  -- dia com p90 alto so conta com turnos suficientes
  if exists (select 1 from public.voice_anomalies(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00') where kind = 'day_slow_p90') then
    raise exception 'FAIL day_slow_p90 sem amostra minima';
  end if;
  if not exists (select 1 from public.voice_anomalies(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00', 3000, 2) where kind = 'day_slow_p90') then
    raise exception 'FAIL day_slow_p90 com amostra minima baixa';
  end if;
  raise notice 'PASS voice_anomalies';

  -- LGPD: apagar a ligacao leva turnos e transcricao
  delete from public.voice_calls where id = v_call;
  get diagnostics v_rows = row_count;
  if v_rows <> 1
     or exists (select 1 from public.voice_call_turns where call_id = v_call)
     or exists (select 1 from public.voice_call_transcripts where call_id = v_call) then
    raise exception 'FAIL exclusao em cascata';
  end if;
  raise notice 'PASS delete em voice_calls apaga turnos e transcricao em cascata';
  reset role;
end $$;

-- 2. anon: nada
do $$
declare t text;
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  foreach t in array array['voice_calls', 'voice_call_turns', 'voice_call_transcripts'] loop
    begin
      execute format('select count(*) from public.%I', t);
      raise exception 'FAIL anon leu %', t;
    exception when insufficient_privilege then
      raise notice 'PASS anon sem select em %', t;
    end;
  end loop;
  begin
    perform public.voice_daily_summary();
    raise exception 'FAIL anon executou voice_daily_summary';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem execute nas RPCs de analytics';
  end;
  begin
    perform public.voice_recent_turns('5500000007777');
    raise exception 'FAIL anon executou voice_recent_turns';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem execute em voice_recent_turns';
  end;
  reset role;
end $$;

-- 3. client e collaborator: sem tabelas, RPC de analytics vazia, sem memoria
do $$
declare v_sub text; t text; v_n bigint;
begin
  foreach v_sub in array array['a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002'] loop
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', v_sub), true);
    set local role authenticated;
    foreach t in array array['voice_calls', 'voice_call_turns'] loop
      execute format('select count(*) from public.%I', t) into v_n;
      if v_n <> 0 then raise exception 'FAIL % viu linhas de %', v_sub, t; end if;
    end loop;
    if exists (select 1 from public.voice_daily_summary(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')) then
      raise exception 'FAIL % viu resumo', v_sub;
    end if;
    begin
      execute 'select count(*) from public.voice_call_transcripts';
      raise exception 'FAIL % leu transcricoes', v_sub;
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.voice_recent_turns('5500000007777');
      raise exception 'FAIL % executou voice_recent_turns', v_sub;
    exception when insufficient_privilege then null;
    end;
    reset role;
  end loop;
  raise notice 'PASS client e collaborator: sem linhas, sem transcricao, sem memoria';
end $$;

-- 4. admin: le metricas e chamadas, mas nao a transcricao
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  if (select count(*) from public.voice_calls where caller_phone = '5500000007777') <> 1
     or (select count(*) from public.voice_call_turns t join public.voice_calls c on c.id = t.call_id
          where c.caller_phone = '5500000007777') <> 0 then
    raise exception 'FAIL admin nao leu voice_calls/turns como esperado';
  end if;
  if not exists (select 1 from public.voice_anomalies(timestamptz '2099-01-01 00:00:00+00', timestamptz '2099-01-02 00:00:00+00')) then
    raise exception 'FAIL admin sem anomalias';
  end if;
  raise notice 'PASS admin le voice_calls, turnos e analytics';
  begin
    execute 'select count(*) from public.voice_call_transcripts';
    raise exception 'FAIL admin leu transcricoes sem RPC auditada';
  exception when insufficient_privilege then
    raise notice 'PASS admin sem acesso direto a transcricoes (ADR 0007)';
  end;
  begin
    insert into public.voice_calls (conversation_id, caller_phone, first_name) values ('conv-adm', '5500000007777', 'X');
    raise exception 'FAIL admin escreveu em voice_calls';
  exception when insufficient_privilege then
    raise notice 'PASS escrita so por service_role';
  end;
  reset role;
end $$;

rollback;
