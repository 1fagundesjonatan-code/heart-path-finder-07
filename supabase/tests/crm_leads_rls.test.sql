-- CRM de leads (migration 20261208000200).
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Uso: supabase db query --db-url "$DATABASE_URL" -f supabase/tests/crm_leads_rls.test.sql

begin;

insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at)
values
  ('d0000000-0000-0000-0000-000000000001', 'c-admin@test.invalid',  'authenticated', 'authenticated', '{"full_name":"C Admin"}',  now()),
  ('d0000000-0000-0000-0000-000000000002', 'c-collab@test.invalid', 'authenticated', 'authenticated', '{"full_name":"C Collab"}', now()),
  ('d0000000-0000-0000-0000-000000000003', 'c-client@test.invalid', 'authenticated', 'authenticated', '{"full_name":"C Client"}', now()),
  ('d0000000-0000-0000-0000-000000000011', 'c-pro1@test.invalid',   'authenticated', 'authenticated', '{"full_name":"Pro Um"}',   now()),
  ('d0000000-0000-0000-0000-000000000012', 'c-pro2@test.invalid',   'authenticated', 'authenticated', '{"full_name":"Pro Pendente"}', now());

insert into public.user_roles (user_id, role) values
  ('d0000000-0000-0000-0000-000000000001', 'admin'),
  ('d0000000-0000-0000-0000-000000000002', 'collaborator'),
  ('d0000000-0000-0000-0000-000000000011', 'partner'),
  ('d0000000-0000-0000-0000-000000000012', 'partner')
on conflict (user_id, role) do nothing;

insert into public.professionals (user_id, full_name, registry_council, registry_number, registry_state, verification_status)
values
  ('d0000000-0000-0000-0000-000000000011', 'Pro Um', 'CRP', 'T1', 'SP', 'pending'),
  ('d0000000-0000-0000-0000-000000000012', 'Pro Pendente', 'CRP', 'T2', 'SP', 'pending');
update public.professionals set verification_status = 'verified' where user_id = 'd0000000-0000-0000-0000-000000000011';

insert into public.professional_specialties (professional_id, specialty_id)
select p, s.id from unnest(array['d0000000-0000-0000-0000-000000000011', 'd0000000-0000-0000-0000-000000000012']::uuid[]) p,
  public.specialties s where s.slug = 'anxiety';

-- conexão (reusa a viva, se houver), 2 contatos, conversa e mensagens
create temp table t_ctx (conn bigint, c1 uuid, c2 uuid, conv1 uuid) on commit drop;
grant all on t_ctx to public;
do $$
declare v_conn bigint; v_c1 uuid; v_c2 uuid; v_conv uuid;
begin
  select id into v_conn from public.whatsapp_connections where disconnected_at is null limit 1;
  if v_conn is null then
    insert into public.whatsapp_connections (waba_id, phone_number_id, access_token_ciphertext)
    values ('crm-test', 'crm-test-pn', 'x') returning id into v_conn;
  end if;
  insert into public.whatsapp_contacts (connection_id, bsuid, phone, display_name)
  values (v_conn, 'CRM-TEST-1', '5511911110001', 'Maria') returning id into v_c1;
  insert into public.whatsapp_contacts (connection_id, bsuid, display_name)
  values (v_conn, 'CRM-TEST-2', 'Sem Telefone') returning id into v_c2;
  insert into public.whatsapp_conversations (contact_id, last_inbound_at) values (v_c1, now())
  returning id into v_conv;
  insert into public.whatsapp_messages (conversation_id, direction, origin, body, status, created_at) values
    (v_conv, 'in',  'customer', 'oi', 'received', now() - interval '3 hours'),
    (v_conv, 'out', 'agent',    'ola', 'sent',     now() - interval '2 hours'),
    (v_conv, 'in',  'customer', 'preciso de ajuda com ansiedade e outras coisas', 'received', now() - interval '1 hour');
  insert into t_ctx values (v_conn, v_c1, v_c2, v_conv);
end $$;

-- 1. lead nasce new, idempotente; backfill cobre contatos pre-existentes
do $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  perform public.crm_ensure_lead((select c2 from t_ctx));
  perform public.crm_ensure_lead((select c1 from t_ctx));
  perform public.crm_ensure_lead((select c1 from t_ctx));
  select count(*) into n from public.crm_leads where whatsapp_contact_id = (select c1 from t_ctx);
  if n <> 1 then raise exception 'FAIL crm_ensure_lead nao idempotente (%)', n; end if;
  if (select stage from public.crm_leads where whatsapp_contact_id = (select c1 from t_ctx)) <> 'new' then
    raise exception 'FAIL lead nao nasceu new';
  end if;
  reset role;
  raise notice 'PASS crm_ensure_lead idempotente, nasce new';
end $$;
do $$
begin
  if exists (select 1 from public.whatsapp_contacts c
              where not exists (select 1 from public.crm_leads l where l.whatsapp_contact_id = c.id)
                and c.id not in (select c1 from t_ctx union select c2 from t_ctx)) then
    raise exception 'FAIL backfill deixou contato sem lead';
  end if;
  raise notice 'PASS backfill: todo contato pre-existente tem lead';
end $$;

-- 2. service_role: funções, transições, reabertura, leitura
do $$
declare
  v_lead uuid; v_ok boolean; l public.crm_leads; n bigint;
  v_pro uuid := 'd0000000-0000-0000-0000-000000000011';
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  select id into v_lead from public.crm_leads where whatsapp_contact_id = (select c1 from t_ctx);

  v_ok := public.crm_change_stage(v_lead, 'qualifying', 'handed_off', 'agent', null, 'x', v_pro);
  if v_ok then raise exception 'FAIL expected_from errado devolveu true'; end if;
  raise notice 'PASS expected_from errado devolve false';

  if not public.crm_change_stage(v_lead, 'new', 'onboarding', 'agent', null, 'inicio') then
    raise exception 'FAIL new -> onboarding'; end if;
  if not public.crm_change_stage(v_lead, 'onboarding', 'qualifying', 'agent', null, null, null, null, 'resumo', 'anxiety') then
    raise exception 'FAIL onboarding -> qualifying'; end if;
  select * into l from public.crm_leads where id = v_lead;
  if l.desired_specialty <> 'anxiety' or l.qualification_summary <> 'resumo' then
    raise exception 'FAIL resumo/especialidade nao gravados'; end if;
  raise notice 'PASS caminho feliz new -> onboarding -> qualifying';

  begin
    perform public.crm_change_stage(v_lead, 'qualifying', 'handed_off', 'agent', null, null);
    raise exception 'FAIL handed_off sem profissional';
  exception when sqlstate '22023' then raise notice 'PASS handed_off exige profissional'; end;
  begin
    perform public.crm_change_stage(v_lead, 'qualifying', 'closed', 'agent', null, null);
    raise exception 'FAIL closed sem motivo';
  exception when sqlstate '22023' then raise notice 'PASS closed exige motivo'; end;

  perform public.crm_set_attention(v_lead, 'no_professional_available');
  select * into l from public.crm_leads where id = v_lead;
  if not l.needs_attention then raise exception 'FAIL atencao nao setada'; end if;
  begin
    perform public.crm_set_attention(v_lead, 'bogus');
    raise exception 'FAIL motivo de atencao invalido';
  exception when sqlstate '22023' then null; end;

  -- ai_handoff (migration 20261209000200): aceito pela RPC e pelo check
  perform public.crm_set_attention(v_lead, 'ai_handoff');
  select * into l from public.crm_leads where id = v_lead;
  if not l.needs_attention or l.attention_reason <> 'ai_handoff' then
    raise exception 'FAIL ai_handoff nao gravado'; end if;
  raise notice 'PASS ai_handoff aceito com needs_attention';
  -- service_role nao tem update direto nessas colunas: o check e exercitado como dono do teste
  reset role;
  begin
    update public.crm_leads set needs_attention = true, attention_reason = 'bogus' where id = v_lead;
    raise exception 'FAIL check aceitou motivo invalido';
  exception when check_violation then raise notice 'PASS check rejeita motivo invalido'; end;
  set local role service_role;

  if not public.crm_change_stage(v_lead, 'qualifying', 'handed_off', 'agent', null, 'enc', v_pro) then
    raise exception 'FAIL handed_off com profissional'; end if;
  select * into l from public.crm_leads where id = v_lead;
  if l.assigned_professional_id <> v_pro or l.handed_off_at is null or l.needs_attention then
    raise exception 'FAIL estado apos handed_off (profissional/handed_off_at/atencao)'; end if;
  if (select count(*) from public.crm_lead_events where lead_id = v_lead and event_type = 'handed_off') <> 1 then
    raise exception 'FAIL evento handed_off'; end if;
  raise notice 'PASS handed_off grava profissional, data, evento e limpa atencao';

  if not public.crm_change_stage(v_lead, 'handed_off', 'closed', 'user', null, null, null, 'served') then
    raise exception 'FAIL closed'; end if;
  select * into l from public.crm_leads where id = v_lead;
  if l.closed_at is null then raise exception 'FAIL closed_at'; end if;

  l := public.crm_ensure_lead((select c1 from t_ctx));
  if l.stage <> 'new' or l.assigned_professional_id is not null or l.handed_off_at is not null
     or l.closed_reason is not null or l.needs_attention then
    raise exception 'FAIL reabertura nao limpou o lead'; end if;
  if (select count(*) from public.crm_lead_events where lead_id = v_lead and event_type = 'reopened') <> 1 then
    raise exception 'FAIL evento reopened'; end if;
  raise notice 'PASS lead encerrado reabre limpo com evento reopened';

  -- candidatos: so verificado; recent_handoffs conta so 7 dias (1 de agora, 1 de 10 dias atras)
  reset role;
  insert into public.crm_lead_events (lead_id, event_type, actor, professional_id, created_at)
  values (v_lead, 'handed_off', 'system', v_pro, now() - interval '10 days');
  set local role service_role;
  select count(*) into n from public.crm_professional_candidates('anxiety') where user_id in
    ('d0000000-0000-0000-0000-000000000011', 'd0000000-0000-0000-0000-000000000012');
  if n <> 1 then raise exception 'FAIL candidatos (esperado 1, pendente ignorado; veio %)', n; end if;
  if (select recent_handoffs from public.crm_professional_candidates('anxiety') where user_id = v_pro) <> 1 then
    raise exception 'FAIL recent_handoffs deveria ignorar o evento de 10 dias'; end if;
  raise notice 'PASS crm_professional_candidates (verificado, janela de 7 dias)';

  perform count(*) from public.crm_leads;
  perform count(*) from public.crm_lead_events;
  perform count(*) from public.specialties;
  perform count(*) from public.whatsapp_contacts;
  perform count(*) from public.whatsapp_conversations;
  perform count(*) from public.whatsapp_messages;
  update public.crm_leads set agent_replying_since = now(), staff_last_read_at = now() where id = v_lead;
  update public.crm_leads set agent_replying_since = null where id = v_lead;
  begin
    update public.crm_leads set stage = 'closed' where id = v_lead;
    raise exception 'FAIL service_role alterou stage direto';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS service_role: select, update de agent_replying_since/staff_last_read_at, sem escrita de stage';
  reset role;
end $$;

-- 3. admin: lista, move, marca lido; unread
do $$
declare v_lead uuid; r record;
begin
  select id into v_lead from public.crm_leads where whatsapp_contact_id = (select c1 from t_ctx);
  update public.crm_leads set staff_last_read_at = null where id = v_lead;
  perform set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;

  select * into r from public.crm_list_leads(1000) where id = v_lead;
  if r.unread_count <> 2 then raise exception 'FAIL unread_count esperado 2, veio %', r.unread_count; end if;
  if r.last_message_direction <> 'in' or r.last_message_preview not like 'preciso%' then
    raise exception 'FAIL ultima mensagem/preview'; end if;
  raise notice 'PASS crm_list_leads: unread_count e preview';

  perform public.crm_mark_lead_read(v_lead);
  select * into r from public.crm_list_leads(1000) where id = v_lead;
  if r.unread_count <> 0 then raise exception 'FAIL unread apos marcar lido: %', r.unread_count; end if;
  raise notice 'PASS crm_mark_lead_read zera unread';

  if not exists (select 1 from public.crm_list_leads(1000) where whatsapp_contact_id = (select c2 from t_ctx) and contact_phone is null) then
    raise exception 'FAIL contato sem telefone/conversa sumiu da lista'; end if;
  raise notice 'PASS contato so com BSUID (sem telefone/conversa) listado';

  begin
    perform public.crm_staff_move_lead(v_lead, 'in_care');
    raise exception 'FAIL in_care sem profissional';
  exception when sqlstate '22023' then raise notice 'PASS in_care sem profissional recusado'; end;
  begin
    perform public.crm_staff_move_lead(v_lead, 'handed_off');
    raise exception 'FAIL handed_off sem profissional';
  exception when sqlstate '22023' then null; end;

  perform public.crm_staff_move_lead(v_lead, 'onboarding', 'manual');
  perform public.crm_staff_move_lead(v_lead, 'closed');
  if (select closed_reason from public.crm_leads where id = v_lead) <> 'served' then
    raise exception 'FAIL closed pelo staff deveria usar served'; end if;
  if (select actor from public.crm_lead_events where lead_id = v_lead order by id desc limit 1) <> 'user' then
    raise exception 'FAIL ator do evento'; end if;
  raise notice 'PASS admin move card (ator user, closed = served)';

  begin
    perform public.crm_ensure_lead((select c1 from t_ctx));
    raise exception 'FAIL admin executou crm_ensure_lead';
  exception when insufficient_privilege then raise notice 'PASS authenticated sem execute em crm_ensure_lead'; end;
  reset role;
end $$;

-- 4. collaborator, partner, client e anon: nada
do $$
declare u text; n bigint;
begin
  foreach u in array array[
    'd0000000-0000-0000-0000-000000000002',
    'd0000000-0000-0000-0000-000000000011',
    'd0000000-0000-0000-0000-000000000003'] loop
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', u), true);
    set local role authenticated;
    select count(*) into n from public.crm_leads;
    if n <> 0 then raise exception 'FAIL % leu crm_leads', u; end if;
    select count(*) into n from public.crm_lead_events;
    if n <> 0 then raise exception 'FAIL % leu crm_lead_events', u; end if;
    select count(*) into n from public.crm_list_leads(1000);
    if n <> 0 then raise exception 'FAIL % viu leads em crm_list_leads', u; end if;
    begin
      perform public.crm_staff_move_lead(gen_random_uuid(), 'closed');
      raise exception 'FAIL % moveu lead', u;
    exception when sqlstate '42501' then null; end;
    begin
      perform public.crm_mark_lead_read(gen_random_uuid());
      raise exception 'FAIL % marcou lido', u;
    exception when sqlstate '42501' then null; end;
    begin
      perform public.crm_set_attention(gen_random_uuid(), 'crisis');
      raise exception 'FAIL % setou atencao', u;
    exception when sqlstate '42501' then null; end;
    begin
      update public.crm_leads set stage = 'closed';
      raise exception 'FAIL % escreveu direto em crm_leads', u;
    exception when insufficient_privilege then null; end;
    reset role;
  end loop;
  raise notice 'PASS collaborator, partner e client sem leitura nem escrita no CRM (admin-only)';

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    perform count(*) from public.crm_leads;
    raise exception 'FAIL anon leu crm_leads';
  exception when insufficient_privilege then raise notice 'PASS anon sem acesso'; end;
  reset role;
end $$;

-- 5. Realtime
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if (select count(*) from pg_publication_tables
         where pubname = 'supabase_realtime' and schemaname = 'public'
           and tablename in ('crm_leads', 'whatsapp_messages')) <> 2 then
      raise exception 'FAIL crm_leads/whatsapp_messages fora da publication supabase_realtime';
    end if;
    raise notice 'PASS publication supabase_realtime inclui crm_leads e whatsapp_messages';
  end if;
end $$;

rollback;
