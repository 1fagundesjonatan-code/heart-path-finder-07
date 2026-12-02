-- =====================================================================
-- 0200 (2026-12-02): base de conhecimento do agente (pgvector)
-- Depende de: 20261127000100 (ai_usage), 20261124000100/0700 (is_staff,
-- has_any_role, set_updated_at, audit_row_change).
--
--  * ai_knowledge_documents: um documento, vários tipos de origem (text,
--    pdf, video, image). O texto extraído fica em extracted_text para
--    reprocessar sem pagar transcrição de novo.
--  * ai_knowledge_chunks: chunks com embedding vector(1536) + HNSW cosseno.
--  * match_ai_knowledge(): busca por função (PostgREST não roda operadores
--    pgvector). security definer porque o agente do WhatsApp roda em job sem
--    JWT de usuário (service_role).
--  * Bucket privado 'ai-knowledge': sem policy em storage.objects. Upload por
--    URL assinada criada no servidor (service_role ignora RLS).
--  * Matriz: staff (admin e collaborator) gerencia documentos e lê chunks;
--    pipeline (service_role) atualiza o estado do documento e escreve chunks.
-- =====================================================================

begin;

create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------------
-- ai_usage: novas features e vínculo com o documento
-- (whatsapp_conversation_id entra na migration 0300)
-- ---------------------------------------------------------------------
alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('chat', 'embedding', 'whatsapp', 'transcription', 'vision'));

alter table public.ai_usage
  add column document_id uuid;

-- ---------------------------------------------------------------------
-- ai_knowledge_documents
-- ---------------------------------------------------------------------
create table public.ai_knowledge_documents (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(title) between 1 and 160),
  source_type    text not null check (source_type in ('text', 'pdf', 'video', 'image')),
  storage_path   text check (storage_path is null or char_length(storage_path) <= 300),
  mime_type      text check (mime_type is null or char_length(mime_type) <= 100),
  size_bytes     bigint check (size_bytes is null or size_bytes >= 0),
  source_text    text check (source_text is null or char_length(source_text) <= 200000),
  extracted_text text check (extracted_text is null or char_length(extracted_text) <= 400000),
  status         text not null default 'pending' check (status in ('pending', 'processing', 'ready', 'failed')),
  stage          text check (stage in ('downloading', 'extracting_text', 'extracting_audio', 'transcribing', 'describing', 'chunking', 'embedding')),
  error_message  text check (error_message is null or char_length(error_message) <= 500),
  char_count     integer check (char_count is null or char_count >= 0),
  chunk_count    integer check (chunk_count is null or chunk_count >= 0),
  enabled        boolean not null default true,
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint ai_knowledge_documents_source_check check (
    (source_type = 'text' and source_text is not null)
    or (source_type <> 'text' and storage_path is not null)
  )
);

create index ai_knowledge_documents_created_idx on public.ai_knowledge_documents (created_at desc);
create index ai_knowledge_documents_created_by_idx
  on public.ai_knowledge_documents (created_by) where created_by is not null;

alter table public.ai_usage
  add constraint ai_usage_document_fk
  foreign key (document_id) references public.ai_knowledge_documents (id) on delete set null;
create index ai_usage_document_idx on public.ai_usage (document_id) where document_id is not null;

create trigger ai_knowledge_documents_set_updated_at
  before update on public.ai_knowledge_documents
  for each row execute function public.set_updated_at();

create trigger audit_ai_knowledge_documents
  after insert or update or delete on public.ai_knowledge_documents
  for each row execute function public.audit_row_change('source_text', 'extracted_text');

alter table public.ai_knowledge_documents enable row level security;

revoke all on table public.ai_knowledge_documents from anon, authenticated, service_role;
grant select, delete on table public.ai_knowledge_documents to authenticated;
-- estado do pipeline (status, stage, extracted_text, contagens) não é gravável pela equipe
grant insert (title, source_type, storage_path, mime_type, size_bytes, source_text, created_by)
  on table public.ai_knowledge_documents to authenticated;
grant update (title, enabled) on table public.ai_knowledge_documents to authenticated;

grant select on table public.ai_knowledge_documents to service_role;
grant update (status, stage, error_message, extracted_text, char_count, chunk_count)
  on table public.ai_knowledge_documents to service_role;

create policy ai_knowledge_documents_select on public.ai_knowledge_documents
  for select to authenticated
  using ((select public.is_staff()));

create policy ai_knowledge_documents_insert on public.ai_knowledge_documents
  for insert to authenticated
  with check (
    (select public.is_staff())
    and created_by = (select auth.uid())
    and status = 'pending'
  );

create policy ai_knowledge_documents_update on public.ai_knowledge_documents
  for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy ai_knowledge_documents_delete on public.ai_knowledge_documents
  for delete to authenticated
  using ((select public.is_staff()));

-- ---------------------------------------------------------------------
-- ai_knowledge_chunks
-- ---------------------------------------------------------------------
create table public.ai_knowledge_chunks (
  id          bigint generated always as identity primary key,
  document_id uuid not null references public.ai_knowledge_documents (id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  content     text not null check (char_length(content) <= 4000),
  embedding   extensions.vector(1536) not null,
  unique (document_id, chunk_index)
);

create index ai_knowledge_chunks_embedding_idx
  on public.ai_knowledge_chunks using hnsw (embedding extensions.vector_cosine_ops);

alter table public.ai_knowledge_chunks enable row level security;

revoke all on table public.ai_knowledge_chunks from anon, authenticated, service_role;
-- o vetor (6 KB por linha) não trafega para a equipe
grant select (id, document_id, chunk_index, content) on table public.ai_knowledge_chunks to authenticated;
grant select, insert, delete on table public.ai_knowledge_chunks to service_role;

create policy ai_knowledge_chunks_select on public.ai_knowledge_chunks
  for select to authenticated
  using ((select public.is_staff()));

-- ---------------------------------------------------------------------
-- Busca vetorial
-- Pega 4x o pedido pelo índice HNSW e só então filtra por documento ligado e
-- pronto, para o filtro do join não impedir o uso do índice.
-- ---------------------------------------------------------------------
create function public.match_ai_knowledge(
  p_query_embedding extensions.vector(1536),
  p_match_count     integer default 5,
  p_min_similarity  double precision default 0.3
)
returns table (
  chunk_id       bigint,
  document_id    uuid,
  document_title text,
  content        text,
  similarity     double precision
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_count constant integer := least(greatest(coalesce(p_match_count, 5), 1), 10);
begin
  if auth.role() is distinct from 'service_role' and not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with nearest as (
    select c.id, c.document_id, c.content,
           c.embedding operator(extensions.<=>) p_query_embedding as distance
      from public.ai_knowledge_chunks c
     order by c.embedding operator(extensions.<=>) p_query_embedding
     limit v_count * 4
  )
  select n.id, n.document_id, d.title, n.content, 1 - n.distance
    from nearest n
    join public.ai_knowledge_documents d on d.id = n.document_id
   where d.enabled
     and d.status = 'ready'
     and 1 - n.distance >= p_min_similarity
   order by n.distance
   limit v_count;
end;
$$;

revoke all on function public.match_ai_knowledge(extensions.vector, integer, double precision) from public, anon;
grant execute on function public.match_ai_knowledge(extensions.vector, integer, double precision)
  to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Bucket privado de uploads (pdf, vídeo, imagem; mp3 intermediário em tmp/)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ai-knowledge', 'ai-knowledge', false, 209715200,
  array['application/pdf', 'video/mp4', 'video/quicktime', 'image/png', 'image/jpeg', 'image/webp', 'audio/mpeg']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;
