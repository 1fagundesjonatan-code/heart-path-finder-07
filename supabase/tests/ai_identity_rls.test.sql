-- Identidade do agente (migration 20261202000100).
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

-- 1. check de chaves e tamanho (como postgres)
do $$
begin
  insert into public.ai_agent_versions (version, persona, model, identity)
  values (9001, 'p', 'm', '{"name":"Aria","tone":"calmo"}');
  raise notice 'PASS identity valida aceita';

  begin
    insert into public.ai_agent_versions (version, persona, model, identity)
    values (9002, 'p', 'm', '{"hack":"x"}');
    raise exception 'FAIL chave desconhecida aceita';
  exception when check_violation then
    raise notice 'PASS chave desconhecida rejeitada';
  end;

  begin
    insert into public.ai_agent_versions (version, persona, model, identity)
    values (9003, 'p', 'm', '[]');
    raise exception 'FAIL identity array aceita';
  exception when check_violation then
    raise notice 'PASS identity nao-objeto rejeitada';
  end;

  begin
    insert into public.ai_agent_versions (version, persona, model, identity)
    values (9004, 'p', 'm', jsonb_build_object('name', repeat('x', 8100)));
    raise exception 'FAIL identity gigante aceita';
  exception when check_violation then
    raise notice 'PASS identity > 8000 bytes rejeitada';
  end;
end $$;

-- 2. client e anon: nada
do $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
  set local role authenticated;
  select count(*) into n from public.ai_agent_versions;
  if n <> 0 then raise exception 'FAIL client viu versoes'; end if;
  update public.ai_agent_versions set identity = '{"name":"x"}' where version = 9001;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL client editou identity'; end if;
  raise notice 'PASS client nao edita identity';
  reset role;

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    perform count(*) from public.ai_agent_versions;
    raise exception 'FAIL anon leu versoes';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem acesso';
  end;
  reset role;
end $$;

-- 3. collaborator edita identity do rascunho; admin publica; ativa fica imutavel
do $$
declare
  v_id   bigint;
  v_rows integer;
  v_identity jsonb;
begin
  select id into v_id from public.ai_agent_versions where version = 9001;

  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  set local role authenticated;
  update public.ai_agent_versions set identity = '{"name":"Aria","role":"guia"}' where id = v_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'FAIL collaborator nao editou identity do rascunho'; end if;
  raise notice 'PASS collaborator edita identity do rascunho';
  reset role;

  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  perform public.ai_publish_agent_version(v_id);
  select identity into v_identity from public.ai_agent_versions where id = v_id;
  if v_identity ->> 'role' is distinct from 'guia' then raise exception 'FAIL publicar nao levou a identity'; end if;
  raise notice 'PASS publicar leva a identity junto';
  reset role;

  -- ativa: RLS esconde do update (0 linhas) para staff
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  set local role authenticated;
  update public.ai_agent_versions set identity = '{"name":"Outro"}' where id = v_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then raise exception 'FAIL collaborator editou identity da ativa'; end if;
  raise notice 'PASS identity da ativa nao editavel pela equipe';
  reset role;

  -- trigger de imutabilidade pega mesmo quem bypassa a RLS (postgres)
  begin
    update public.ai_agent_versions set identity = '{"name":"Outro"}' where id = v_id;
    raise exception 'FAIL guard deixou mudar identity da ativa';
  exception when check_violation then
    raise notice 'PASS guard bloqueia identity fora de draft';
  end;
end $$;

rollback;
