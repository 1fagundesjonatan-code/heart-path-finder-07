-- Migração do texto para Claude (migration 20261209000100).
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Uso: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/ai_text_claude.test.sql
-- Cada caso emite NOTICE 'PASS ...'; qualquer falha aborta com exceção 'FAIL ...'.
-- Rode num banco local/staging, nunca em produção.

begin;

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('a0000000-0000-0000-0000-000000000001', 'rls-admin@test.invalid', 'authenticated', 'authenticated', '{"full_name":"RLS Admin"}');
insert into public.user_roles (user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'admin')
on conflict (user_id, role) do nothing;

-- 1. dados migrados e guarda religada (antes de qualquer insert deste teste)
do $$
declare n bigint;
begin
  select count(*) into n from public.ai_agent_versions where model <> 'claude-opus-5-5';
  if n <> 0 then raise exception 'FAIL % versao(oes) com modelo diferente de claude-opus-5-5', n; end if;
  raise notice 'PASS todas as versoes em claude-opus-5-5';

  select count(*) into n from public.ai_agent_versions where max_output_tokens < 1024;
  if n <> 0 then raise exception 'FAIL % versao(oes) abaixo do minimo de tokens', n; end if;
  raise notice 'PASS nenhuma versao abaixo de 1024 tokens';

  if (select tgenabled from pg_trigger
       where tgrelid = 'public.ai_agent_versions'::regclass and tgname = 'ai_agent_versions_guard') <> 'O' then
    raise exception 'FAIL ai_agent_versions_guard nao esta habilitado';
  end if;
  if (select tgenabled from pg_trigger
       where tgrelid = 'public.ai_agent_versions'::regclass and tgname = 'audit_ai_agent_versions') <> 'O' then
    raise exception 'FAIL audit_ai_agent_versions nao esta habilitado';
  end if;
  raise notice 'PASS triggers de guarda e auditoria habilitados';

  if (select column_default from information_schema.columns
       where table_schema = 'public' and table_name = 'ai_agent_versions'
         and column_name = 'max_output_tokens') <> '4000' then
    raise exception 'FAIL default de max_output_tokens nao e 4000';
  end if;
  raise notice 'PASS default de max_output_tokens = 4000';
end $$;

-- 2. faixa nova: 1024..16000, e só uma constraint sobre a coluna
do $$
declare n bigint;
begin
  select count(*) into n from pg_constraint
   where conrelid = 'public.ai_agent_versions'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%max_output_tokens%';
  if n <> 1 then raise exception 'FAIL esperava 1 check de max_output_tokens, achou %', n; end if;

  insert into public.ai_agent_versions (version, persona, model, max_output_tokens)
  values (9001, 'x', 'claude-opus-5-5', 1024), (9002, 'x', 'claude-opus-5-5', 16000);
  raise notice 'PASS limites 1024 e 16000 aceitos';

  begin
    insert into public.ai_agent_versions (version, persona, model, max_output_tokens)
    values (9003, 'x', 'claude-opus-5-5', 1023);
    raise exception 'FAIL aceitou 1023';
  exception when check_violation then
    raise notice 'PASS 1023 rejeitado';
  end;
  begin
    insert into public.ai_agent_versions (version, persona, model, max_output_tokens)
    values (9004, 'x', 'claude-opus-5-5', 16001);
    raise exception 'FAIL aceitou 16001';
  exception when check_violation then
    raise notice 'PASS 16001 rejeitado';
  end;

  insert into public.ai_agent_versions (version, persona, model) values (9005, 'x', 'claude-opus-5-5');
  if (select max_output_tokens from public.ai_agent_versions where version = 9005) <> 4000 then
    raise exception 'FAIL default efetivo nao e 4000';
  end if;
  raise notice 'PASS default efetivo 4000';
end $$;

-- 3. a guarda continua valendo: fora de draft, model e max_output_tokens não mudam
do $$
declare v_id bigint;
begin
  -- libera o slot de versão ativa (active -> archived é transição válida)
  update public.ai_agent_versions set status = 'archived' where status = 'active';
  insert into public.ai_agent_versions (version, persona, model, status)
  values (9010, 'x', 'claude-opus-5-5', 'draft') returning id into v_id;
  update public.ai_agent_versions set status = 'active' where id = v_id;

  begin
    update public.ai_agent_versions set model = 'outro-modelo' where id = v_id;
    raise exception 'FAIL mudou model de versao ativa';
  exception when check_violation then
    raise notice 'PASS model imutavel em versao ativa';
  end;
  begin
    update public.ai_agent_versions set max_output_tokens = 2000 where id = v_id;
    raise exception 'FAIL mudou max_output_tokens de versao ativa';
  exception when check_violation then
    raise notice 'PASS max_output_tokens imutavel em versao ativa';
  end;
end $$;

-- 4. usuário comum: a RLS só deixa editar draft, então o update na ativa afeta 0 linhas
do $$
declare v_id bigint; n bigint;
begin
  select id into v_id from public.ai_agent_versions where version = 9010;
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  update public.ai_agent_versions set model = 'outro-modelo' where id = v_id;
  get diagnostics n = row_count;
  reset role;
  if n <> 0 then raise exception 'FAIL admin atualizou % linha(s) de versao ativa', n; end if;
  if (select model from public.ai_agent_versions where id = v_id) <> 'claude-opus-5-5' then
    raise exception 'FAIL model da versao ativa mudou';
  end if;
  raise notice 'PASS admin nao muda model da versao ativa';
end $$;

rollback;
