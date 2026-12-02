-- Tabelas whatsapp_* (migration 20261202000300).
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com exceção 'FAIL ...'.

begin;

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

-- 1. service_role (webhook/jobs): cria conexao, contato, conversa, mensagem
do $$
declare
  v_conn bigint;
  v_contact uuid;
  v_conv uuid;
  v_enabled boolean;
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  insert into public.whatsapp_connections (waba_id, phone_number_id, access_token_ciphertext, display_phone_number)
  values ('waba1', 'pn1', 'v1:cipher', '+55 11 99999-0000')
  returning id, agent_enabled into v_conn, v_enabled;
  if v_enabled then raise exception 'FAIL agent_enabled nasceu true'; end if;
  raise notice 'PASS conexao nasce com agent_enabled=false';

  begin
    insert into public.whatsapp_connections (waba_id, phone_number_id, access_token_ciphertext, agent_enabled)
    values ('waba2', 'pn2', 'x', true);
    raise exception 'FAIL service_role ligou o agente no insert';
  exception when insufficient_privilege then
    raise notice 'PASS service_role nao define agent_enabled (grant de coluna)';
  end;

  begin
    update public.whatsapp_connections set agent_enabled = true where id = v_conn;
    raise exception 'FAIL service_role ligou o agente no update';
  exception when insufficient_privilege then
    raise notice 'PASS service_role nao liga o agente (so a RPC admin)';
  end;

  begin
    insert into public.whatsapp_connections (waba_id, phone_number_id, access_token_ciphertext)
    values ('waba3', 'pn3', 'x');
    raise exception 'FAIL segunda conexao viva aceita';
  exception when unique_violation then
    raise notice 'PASS uma unica conexao viva';
  end;

  insert into public.whatsapp_contacts (connection_id, bsuid, phone, display_name)
  values (v_conn, 'BSUID-1', '5511988887777', 'Maria') returning id into v_contact;
  begin
    insert into public.whatsapp_contacts (connection_id, bsuid) values (v_conn, 'BSUID-1');
    raise exception 'FAIL contato duplicado por BSUID';
  exception when unique_violation then
    raise notice 'PASS contato unico por (connection_id, bsuid)';
  end;

  insert into public.whatsapp_conversations (contact_id) values (v_contact) returning id into v_conv;

  insert into public.whatsapp_messages (conversation_id, wamid, direction, origin, status, body)
  values (v_conv, 'wamid.A', 'in', 'customer', 'received', 'oi');
  insert into public.whatsapp_messages (conversation_id, wamid, direction, origin, status, body)
  values (v_conv, 'wamid.A', 'in', 'customer', 'received', 'oi')
  on conflict (wamid) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then raise exception 'FAIL duplicata de wamid inserida'; end if;
  raise notice 'PASS wamid duplicado vira no-op (on conflict (wamid))';

  insert into public.whatsapp_messages (conversation_id, direction, origin, status)
  values (v_conv, 'out', 'agent', 'pending'), (v_conv, 'out', 'agent', 'pending');
  raise notice 'PASS saidas pending sem wamid coexistem';

  update public.whatsapp_messages set wamid = 'wamid.OUT', status = 'sent'
   where conversation_id = v_conv and wamid is null and id = (select min(id) from public.whatsapp_messages where wamid is null);
  update public.whatsapp_conversations set last_message_at = now(), last_inbound_at = now() where id = v_conv;
  update public.whatsapp_contacts set notice_sent_at = now() where id = v_contact;
  raise notice 'PASS service_role atualiza status, conversa e contato';

  begin
    update public.whatsapp_messages set body = 'editado' where conversation_id = v_conv;
    raise exception 'FAIL service_role editou corpo de mensagem';
  exception when insufficient_privilege then
    raise notice 'PASS service_role nao reescreve conteudo de mensagem';
  end;
  begin
    delete from public.whatsapp_contacts where id = v_contact;
    raise exception 'FAIL service_role apagou contato';
  exception when insufficient_privilege then
    raise notice 'PASS service_role sem delete (retencao e item de ADR)';
  end;

  insert into public.ai_usage (feature, model, status, whatsapp_conversation_id)
  values ('whatsapp', 'm', 'ok', v_conv);
  raise notice 'PASS ai_usage aceita feature whatsapp com whatsapp_conversation_id';
  reset role;
end $$;

-- 2. anon e client: nada
do $$
declare t text;
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  foreach t in array array['whatsapp_connections', 'whatsapp_contacts', 'whatsapp_conversations', 'whatsapp_messages'] loop
    begin
      execute format('select count(*) from public.%I', t);
      raise exception 'FAIL anon leu %', t;
    exception when insufficient_privilege then
      raise notice 'PASS anon sem select em %', t;
    end;
  end loop;
  begin
    perform public.whatsapp_set_agent_paused('00000000-0000-0000-0000-000000000000', true);
    raise exception 'FAIL anon executou RPC';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem execute nas RPCs';
  end;
  reset role;

  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
  set local role authenticated;
  if (select count(*) from public.whatsapp_connections) <> 0 then
    raise exception 'FAIL client viu conexao';
  end if;
  raise notice 'PASS client nao le conexao';
  reset role;
end $$;

do $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
  set local role authenticated;
  select count(*) into n from public.whatsapp_contacts;
  if n <> 0 then raise exception 'FAIL client viu contatos'; end if;
  select count(*) into n from public.whatsapp_conversations;
  if n <> 0 then raise exception 'FAIL client viu conversas'; end if;
  select count(*) into n from public.whatsapp_messages;
  if n <> 0 then raise exception 'FAIL client viu mensagens'; end if;
  raise notice 'PASS client nao le contatos, conversas nem mensagens';

  begin
    perform public.whatsapp_update_agent_settings(true, '{}');
    raise exception 'FAIL client executou RPC de agente';
  exception when insufficient_privilege then
    raise notice 'PASS client barrado nas RPCs (42501)';
  end;
  reset role;
end $$;

-- 3. collaborator: status da conexao sim, token nao, conteudo nao, RPCs nao
do $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  set local role authenticated;

  select count(*) into n from (select id, status, display_phone_number, agent_enabled from public.whatsapp_connections) s;
  if n <> 1 then raise exception 'FAIL staff nao viu a conexao'; end if;
  raise notice 'PASS staff le status da conexao';

  begin
    perform access_token_ciphertext from public.whatsapp_connections;
    raise exception 'FAIL staff leu o token';
  exception when insufficient_privilege then
    raise notice 'PASS staff nao le o token';
  end;
  begin
    perform * from public.whatsapp_connections;
    raise exception 'FAIL staff fez select * com token';
  exception when insufficient_privilege then
    raise notice 'PASS select * na conexao falha para usuario (token fora do grant)';
  end;

  select count(*) into n from public.whatsapp_contacts;
  if n <> 0 then raise exception 'FAIL collaborator viu contatos'; end if;
  select count(*) into n from public.whatsapp_conversations;
  if n <> 0 then raise exception 'FAIL collaborator viu conversas'; end if;
  select count(*) into n from public.whatsapp_messages;
  if n <> 0 then raise exception 'FAIL collaborator viu mensagens'; end if;
  raise notice 'PASS collaborator nao le conteudo de conversa';

  begin
    update public.whatsapp_connections set agent_enabled = true;
    raise exception 'FAIL staff atualizou conexao direto';
  exception when insufficient_privilege then
    raise notice 'PASS staff sem update direto na conexao';
  end;
  begin
    perform public.whatsapp_update_agent_settings(false, '{}');
    raise exception 'FAIL collaborator executou RPC de agente';
  exception when insufficient_privilege then
    raise notice 'PASS collaborator barrado em whatsapp_update_agent_settings';
  end;
  begin
    perform public.whatsapp_set_agent_paused((select id from public.whatsapp_conversations limit 1), true);
    raise exception 'FAIL collaborator pausou conversa';
  exception when insufficient_privilege then
    raise notice 'PASS collaborator barrado em whatsapp_set_agent_paused';
  end;
  reset role;
end $$;

-- 4. admin: le conteudo, liga o agente pela RPC, pausa e retoma
do $$
declare
  n bigint;
  v_conv uuid;
  v_until timestamptz;
  v_enabled boolean;
  v_allow text[];
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;

  select count(*) into n from public.whatsapp_messages;
  if n <> 3 then raise exception 'FAIL admin nao viu mensagens (%)', n; end if;
  select id into v_conv from public.whatsapp_conversations limit 1;
  raise notice 'PASS admin le contatos, conversas e mensagens';

  begin
    perform access_token_ciphertext from public.whatsapp_connections;
    raise exception 'FAIL admin leu o token';
  exception when insufficient_privilege then
    raise notice 'PASS nem admin le o token pela API';
  end;

  perform public.whatsapp_update_agent_settings(true, array['+55 (11) 98888-7777', '5511988887777']);
  select agent_enabled, agent_allowlist into v_enabled, v_allow from public.whatsapp_connections;
  if not v_enabled or v_allow <> array['5511988887777'] then
    raise exception 'FAIL RPC nao normalizou/ligou: % %', v_enabled, v_allow;
  end if;
  raise notice 'PASS admin liga agente; allowlist normalizada e sem duplicatas';

  begin
    perform public.whatsapp_update_agent_settings(true, array['abc']);
    raise exception 'FAIL allowlist invalida aceita';
  exception when invalid_parameter_value then
    raise notice 'PASS allowlist invalida rejeitada';
  end;

  perform public.whatsapp_set_agent_paused(v_conv, true);
  select agent_paused_until into v_until from public.whatsapp_conversations where id = v_conv;
  if v_until is null or v_until <= now() + interval '1 year' or not isfinite(v_until) then
    raise exception 'FAIL pausa manual incorreta: %', v_until;
  end if;
  raise notice 'PASS admin pausa conversa (timestamp finito no futuro)';

  perform public.whatsapp_set_agent_paused(v_conv, false);
  select agent_paused_until into v_until from public.whatsapp_conversations where id = v_conv;
  if v_until is not null then raise exception 'FAIL retomar nao zerou'; end if;
  raise notice 'PASS admin retoma conversa';

  begin
    perform public.whatsapp_set_agent_paused('00000000-0000-0000-0000-000000000000', true);
    raise exception 'FAIL pausa de conversa inexistente aceita';
  exception when no_data_found then
    raise notice 'PASS conversa inexistente da P0002';
  end;
  reset role;

  -- auditoria da pausa (admin) e do agent_enabled
  select count(*) into n from public.audit_log where entity_table in ('whatsapp_conversations', 'whatsapp_connections');
  if n < 2 then raise exception 'FAIL auditoria nao registrou (%)', n; end if;
  raise notice 'PASS auditoria registra conexao e pausa';

  -- token nunca aparece no audit_log
  if exists (select 1 from public.audit_log where entity_table = 'whatsapp_connections' and diff::text like '%v1:cipher%') then
    raise exception 'FAIL token vazou para o audit_log';
  end if;
  raise notice 'PASS token cifrado fora do audit_log';
end $$;

-- 5. desconectar desliga o agente e libera nova conexao viva
do $$
declare
  v_enabled boolean;
  v_at timestamptz;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  update public.whatsapp_connections set status = 'disconnected';
  reset role;

  select agent_enabled, disconnected_at into v_enabled, v_at from public.whatsapp_connections;
  if v_enabled or v_at is null then raise exception 'FAIL desconectar nao desligou o agente'; end if;
  raise notice 'PASS desconectar desliga o agente e carimba disconnected_at';

  insert into public.whatsapp_connections (waba_id, phone_number_id, access_token_ciphertext)
  values ('waba9', 'pn9', 'v1:x');
  raise notice 'PASS nova conexao viva apos desconectar';

  begin
    perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
    set local role authenticated;
    perform public.whatsapp_update_agent_settings(true, '{}');
    reset role;
    raise notice 'PASS admin liga agente da conexao viva';
  end;
end $$;

rollback;
