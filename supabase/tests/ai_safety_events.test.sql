-- Segurança complementar (migrations 20261211000100 e 20261211000200).
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Uso: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/ai_safety_events.test.sql
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com exceção 'FAIL ...'.
-- Rode num banco local/staging, nunca em produção. NÃO EXECUTADO ainda (sem staging).

begin;

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('a0000000-0000-0000-0000-000000000001', 'safety-admin@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Safety Admin"}'),
  ('a0000000-0000-0000-0000-000000000002', 'safety-outro@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Safety Outro"}'),
  ('a0000000-0000-0000-0000-000000000003', 'safety-client@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Safety Client"}');
insert into public.user_roles (user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'admin'),
  ('a0000000-0000-0000-0000-000000000002', 'admin')
on conflict (user_id, role) do nothing;

insert into public.ai_agent_versions (version, persona, model) values (9101, 'x', 'claude-opus-5-5');
insert into public.ai_conversations (id, user_id, channel, agent_version_id, simulated_type)
select 'c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'playground', id, 9
  from public.ai_agent_versions where version = 9101;

-- 1. mark_conversation_safety: só o dono, só uma vez
do $$
declare r boolean;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  set local role authenticated;
  r := public.mark_conversation_safety('c0000000-0000-0000-0000-000000000001');
  reset role;
  if r then raise exception 'FAIL outro usuario marcou conversa alheia'; end if;
  if (select safety_flagged_at from public.ai_conversations where id = 'c0000000-0000-0000-0000-000000000001') is not null then
    raise exception 'FAIL conversa alheia ficou marcada';
  end if;
  raise notice 'PASS nao marca conversa de outro usuario';

  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  r := public.mark_conversation_safety('c0000000-0000-0000-0000-000000000001');
  if not r then raise exception 'FAIL dono nao conseguiu marcar'; end if;
  r := public.mark_conversation_safety('c0000000-0000-0000-0000-000000000001');
  reset role;
  if r then raise exception 'FAIL marcou duas vezes'; end if;
  raise notice 'PASS dono marca uma vez; segunda devolve false';
end $$;

-- 2. usuário não consegue desmarcar nem escrever a coluna direto
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  begin
    update public.ai_conversations set safety_flagged_at = null
     where id = 'c0000000-0000-0000-0000-000000000001';
    reset role;
    raise exception 'FAIL usuario desmarcou a conversa';
  exception when insufficient_privilege then
    reset role;
    raise notice 'PASS usuario sem update em safety_flagged_at';
  end;
end $$;

-- 3. contador: só service_role incrementa; ninguém lê a tabela direto
do $$
declare n integer;
begin
  delete from public.ai_safety_counters; -- isola o teste de dados reais (tudo é revertido no rollback)

  begin
    perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
    set local role authenticated;
    perform public.record_safety_trigger('playground', 'user_text');
    reset role;
    raise exception 'FAIL authenticated executou record_safety_trigger';
  exception when insufficient_privilege then
    reset role;
    raise notice 'PASS authenticated nao incrementa o contador';
  end;

  set local role service_role;
  perform public.record_safety_trigger('playground', 'user_text');
  perform public.record_safety_trigger('playground', 'user_text');
  perform public.record_safety_trigger('whatsapp', 'model_reply');
  begin
    perform 1 from public.ai_safety_counters;
    reset role;
    raise exception 'FAIL service_role leu a tabela direto';
  exception when insufficient_privilege then
    reset role;
    raise notice 'PASS service_role nao le a tabela direto';
  end;

  select count into n from public.ai_safety_counters where channel = 'playground' and source = 'user_text';
  if n <> 2 then raise exception 'FAIL contador playground = %, esperado 2', n; end if;
  raise notice 'PASS incrementa por dia, canal e origem';

  begin
    insert into public.ai_safety_counters (day, channel, source) values (current_date, 'telegram', 'user_text');
    raise exception 'FAIL aceitou canal invalido';
  exception when check_violation then
    raise notice 'PASS canal invalido rejeitado';
  end;
end $$;

-- 4. a tabela não tem coluna que identifique ninguém
do $$
declare cols text;
begin
  select string_agg(column_name, ',' order by column_name) into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'ai_safety_counters';
  if cols <> 'channel,count,day,source' then raise exception 'FAIL colunas inesperadas: %', cols; end if;
  raise notice 'PASS ai_safety_counters so tem dia, canal, origem e contagem';
end $$;

-- 5. resumo: staff lê; cliente comum não; intervalo inválido falha
do $$
declare n integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  select count(*) into n from public.admin_ai_safety_summary(current_date - 1, current_date + 1);
  reset role;
  if n <> 2 then raise exception 'FAIL resumo devolveu % linhas, esperado 2', n; end if;
  raise notice 'PASS staff le o resumo agregado';

  begin
    perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
    set local role authenticated;
    perform * from public.admin_ai_safety_summary(current_date - 1, current_date);
    reset role;
    raise exception 'FAIL cliente leu o resumo';
  exception when insufficient_privilege then
    reset role;
    raise notice 'PASS cliente nao le o resumo';
  end;

  begin
    perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
    set local role authenticated;
    perform * from public.admin_ai_safety_summary(current_date - 400, current_date);
    reset role;
    raise exception 'FAIL aceitou janela de 400 dias';
  exception when invalid_parameter_value then
    reset role;
    raise notice 'PASS janela maior que 92 dias rejeitada';
  end;
end $$;

-- 6. simulated_commitment: só no playground; feature 'compare' aceita
do $$
declare v_id bigint;
begin
  select id into v_id from public.ai_agent_versions where version = 9101;
  begin
    insert into public.ai_conversations (user_id, channel, agent_version_id, simulated_commitment)
    values ('a0000000-0000-0000-0000-000000000001', 'app', v_id, true);
    raise exception 'FAIL aceitou simulated_commitment fora do playground';
  exception when check_violation then
    raise notice 'PASS simulated_commitment so no playground';
  end;

  insert into public.ai_usage (feature, model, status) values ('compare', 'gpt-5.4-mini', 'ok');
  insert into public.ai_usage (feature, model, status) values ('guide', 'claude-opus-5-5', 'ok');
  raise notice 'PASS ai_usage aceita compare e guide';
end $$;

-- 7. WhatsApp: service_role pode atualizar só a marca de segurança (e continua sem ler o corpo)
do $$
begin
  if not has_column_privilege('service_role', 'public.whatsapp_conversations', 'safety_flagged_at', 'UPDATE') then
    raise exception 'FAIL service_role sem update em whatsapp_conversations.safety_flagged_at';
  end if;
  if has_column_privilege('authenticated', 'public.whatsapp_conversations', 'safety_flagged_at', 'UPDATE') then
    raise exception 'FAIL authenticated com update em whatsapp_conversations.safety_flagged_at';
  end if;
  raise notice 'PASS marca do WhatsApp so por service_role';
end $$;

rollback;
