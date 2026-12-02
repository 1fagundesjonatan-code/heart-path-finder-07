-- Base de conhecimento (migration 20261202000200).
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

-- fixture (postgres): 3 documentos, chunks com vetores unitarios ortogonais
--   d1 ready+enabled (e1), d2 ready+disabled (e2), d3 pending (e3)
insert into public.ai_knowledge_documents (id, title, source_type, source_text, status, enabled) values
  ('d0000000-0000-0000-0000-000000000001', 'Doc pronto',     'text', 'a', 'ready',   true),
  ('d0000000-0000-0000-0000-000000000002', 'Doc desligado',  'text', 'b', 'ready',   false),
  ('d0000000-0000-0000-0000-000000000003', 'Doc pendente',   'text', 'c', 'pending', true);

insert into public.ai_knowledge_chunks (document_id, chunk_index, content, embedding)
select d.id, 0, 'chunk ' || k,
       (select array_agg((case when g = k then 1 else 0 end)::real order by g) from generate_series(1, 1536) g)::extensions.vector
  from (values ('d0000000-0000-0000-0000-000000000001'::uuid, 1),
               ('d0000000-0000-0000-0000-000000000002'::uuid, 2),
               ('d0000000-0000-0000-0000-000000000003'::uuid, 3)) as d(id, k);

-- 1. anon: nada
do $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    perform count(*) from public.ai_knowledge_documents;
    raise exception 'FAIL anon leu documentos';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem select em documentos';
  end;
  begin
    perform count(*) from public.ai_knowledge_chunks;
    raise exception 'FAIL anon leu chunks';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem select em chunks';
  end;
  begin
    perform * from public.match_ai_knowledge(array_fill(0::real, array[1536])::extensions.vector);
    raise exception 'FAIL anon executou busca';
  exception when insufficient_privilege then
    raise notice 'PASS anon sem execute na busca';
  end;
  reset role;
end $$;

-- 2. client: nada, nem pela funcao
do $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
  set local role authenticated;
  select count(*) into n from public.ai_knowledge_documents;
  if n <> 0 then raise exception 'FAIL client viu documentos'; end if;
  select count(*) into n from public.ai_knowledge_chunks;
  if n <> 0 then raise exception 'FAIL client viu chunks'; end if;
  raise notice 'PASS client nao le documentos nem chunks';

  begin
    perform * from public.match_ai_knowledge(array_fill(0::real, array[1536])::extensions.vector);
    raise exception 'FAIL client buscou';
  exception when insufficient_privilege then
    raise notice 'PASS client barrado na busca (42501)';
  end;

  begin
    insert into public.ai_knowledge_documents (title, source_type, source_text, created_by)
    values ('x', 'text', 'y', 'a0000000-0000-0000-0000-000000000003');
    raise exception 'FAIL client criou documento';
  exception when insufficient_privilege then
    raise notice 'PASS client nao cria documento';
  end;
  reset role;
end $$;

-- 3. collaborator (staff): CRUD de documento sem tocar no estado do pipeline
do $$
declare
  v_id   uuid;
  v_rows integer;
  n      bigint;
  v_cols text;
begin
  perform set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  set local role authenticated;

  select count(*) into n from public.ai_knowledge_documents;
  if n <> 3 then raise exception 'FAIL staff nao viu documentos (%)', n; end if;
  select count(*) into n from public.ai_knowledge_chunks;
  if n <> 3 then raise exception 'FAIL staff nao viu chunks'; end if;
  raise notice 'PASS staff le documentos e chunks';

  insert into public.ai_knowledge_documents (title, source_type, source_text, created_by)
  values ('Novo', 'text', 'conteudo', 'a0000000-0000-0000-0000-000000000002')
  returning id into v_id;
  raise notice 'PASS staff cria documento (status pending por default)';

  begin
    insert into public.ai_knowledge_documents (title, source_type, source_text, created_by, status)
    values ('Forjado', 'text', 'x', 'a0000000-0000-0000-0000-000000000002', 'ready');
    raise exception 'FAIL staff criou documento ready';
  exception when insufficient_privilege then
    raise notice 'PASS staff nao forja status (grant de coluna)';
  end;

  begin
    insert into public.ai_knowledge_documents (title, source_type, source_text, created_by)
    values ('Outro dono', 'text', 'x', 'a0000000-0000-0000-0000-000000000001');
    raise exception 'FAIL staff criou documento em nome de outro';
  exception when insufficient_privilege then
    raise notice 'PASS created_by precisa ser o proprio usuario';
  end;

  begin
    insert into public.ai_knowledge_documents (title, source_type) values ('Sem fonte', 'pdf');
    raise exception 'FAIL pdf sem storage_path aceito';
  exception when check_violation or insufficient_privilege then
    raise notice 'PASS pdf exige storage_path';
  end;

  update public.ai_knowledge_documents set title = 'Novo 2', enabled = false where id = v_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'FAIL staff nao editou titulo/enabled'; end if;
  raise notice 'PASS staff liga/desliga e renomeia';

  begin
    update public.ai_knowledge_documents set status = 'ready' where id = v_id;
    raise exception 'FAIL staff mudou status';
  exception when insufficient_privilege then
    raise notice 'PASS staff nao muda status';
  end;
  begin
    update public.ai_knowledge_documents set extracted_text = 'x' where id = v_id;
    raise exception 'FAIL staff gravou extracted_text';
  exception when insufficient_privilege then
    raise notice 'PASS staff nao grava extracted_text';
  end;

  begin
    perform embedding from public.ai_knowledge_chunks limit 1;
    raise exception 'FAIL staff leu embedding';
  exception when insufficient_privilege then
    raise notice 'PASS staff nao le a coluna embedding';
  end;
  begin
    insert into public.ai_knowledge_chunks (document_id, chunk_index, content, embedding)
    values (v_id, 0, 'x', array_fill(0::real, array[1536])::extensions.vector);
    raise exception 'FAIL staff escreveu chunk';
  exception when insufficient_privilege then
    raise notice 'PASS staff nao escreve chunks';
  end;

  -- busca como staff: so o doc ready+enabled (e1)
  select string_agg(r.document_title, ',') into v_cols
    from public.match_ai_knowledge(
      (select array_agg((case when g = 1 then 1 else 0 end)::real order by g) from generate_series(1, 1536) g)::extensions.vector,
      5, 0.0) r;
  if v_cols is distinct from 'Doc pronto' then raise exception 'FAIL busca staff devolveu % ', v_cols; end if;
  raise notice 'PASS busca ignora documento desligado e nao pronto';

  delete from public.ai_knowledge_documents where id = v_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'FAIL staff nao apagou documento'; end if;
  raise notice 'PASS staff apaga documento';
  reset role;
end $$;

-- 4. service_role: atualiza estado e escreve chunks; busca sem JWT de usuario
do $$
declare
  v_rows integer;
  n      bigint;
  v_res  text;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;

  update public.ai_knowledge_documents
     set status = 'processing', stage = 'embedding', char_count = 1, chunk_count = 1
   where id = 'd0000000-0000-0000-0000-000000000003';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'FAIL service_role nao atualizou estado'; end if;
  raise notice 'PASS service_role atualiza estado do pipeline';

  begin
    update public.ai_knowledge_documents set title = 'x' where id = 'd0000000-0000-0000-0000-000000000003';
    raise exception 'FAIL service_role editou titulo';
  exception when insufficient_privilege then
    raise notice 'PASS service_role sem update fora das colunas de pipeline';
  end;
  begin
    insert into public.ai_knowledge_documents (title, source_type, source_text) values ('x', 'text', 'y');
    raise exception 'FAIL service_role criou documento';
  exception when insufficient_privilege then
    raise notice 'PASS service_role nao cria documento';
  end;

  delete from public.ai_knowledge_chunks where document_id = 'd0000000-0000-0000-0000-000000000003';
  insert into public.ai_knowledge_chunks (document_id, chunk_index, content, embedding)
  values ('d0000000-0000-0000-0000-000000000003', 0, 'novo',
          (select array_agg((case when g = 3 then 1 else 0 end)::real order by g) from generate_series(1, 1536) g)::extensions.vector);
  raise notice 'PASS service_role reescreve chunks';

  begin
    insert into public.ai_knowledge_chunks (document_id, chunk_index, content, embedding)
    values ('d0000000-0000-0000-0000-000000000003', 0, 'dup',
            array_fill(0::real, array[1536])::extensions.vector);
    raise exception 'FAIL chunk duplicado aceito';
  exception when unique_violation then
    raise notice 'PASS (document_id, chunk_index) unico';
  end;

  select string_agg(r.document_title, ',') into v_res
    from public.match_ai_knowledge(
      (select array_agg((case when g = 1 then 1 else 0 end)::real order by g) from generate_series(1, 1536) g)::extensions.vector,
      5, 0.5) r;
  if v_res is distinct from 'Doc pronto' then raise exception 'FAIL busca service_role devolveu %', v_res; end if;
  raise notice 'PASS service_role busca e respeita similaridade minima';

  insert into public.ai_usage (feature, model, status, document_id)
  values ('transcription', 'gpt-transcribe', 'ok', 'd0000000-0000-0000-0000-000000000001');
  raise notice 'PASS ai_usage aceita feature transcription com document_id';
  reset role;
end $$;

-- 5. busca usa o HNSW (planner forcado: com 3 linhas o seqscan ganharia)
do $$
declare
  v_plan text := '';
  v_line text;
begin
  set local enable_seqscan = off;
  for v_line in
    execute 'explain select id from public.ai_knowledge_chunks order by embedding operator(extensions.<=>) '
         || quote_literal('[' || array_to_string(array_fill(0::real, array[1536]), ',') || ']') || '::extensions.vector limit 10'
  loop
    v_plan := v_plan || v_line || E'\n';
  end loop;
  if v_plan not like '%ai_knowledge_chunks_embedding_idx%' then
    raise exception 'FAIL plano nao usa o HNSW: %', v_plan;
  end if;
  raise notice 'PASS EXPLAIN usa ai_knowledge_chunks_embedding_idx';
end $$;

-- 6. bucket privado e sem policy para usuarios
do $$
declare n bigint;
begin
  if not exists (select 1 from storage.buckets where id = 'ai-knowledge' and public = false) then
    raise exception 'FAIL bucket ai-knowledge ausente ou publico';
  end if;
  raise notice 'PASS bucket ai-knowledge privado';

  select count(*) into n from pg_policies
   where schemaname = 'storage' and tablename = 'objects'
     and (qual like '%ai-knowledge%' or with_check like '%ai-knowledge%');
  if n <> 0 then raise exception 'FAIL existe policy de storage para ai-knowledge'; end if;
  raise notice 'PASS sem policy em storage.objects para ai-knowledge (so URL assinada)';
end $$;

rollback;
