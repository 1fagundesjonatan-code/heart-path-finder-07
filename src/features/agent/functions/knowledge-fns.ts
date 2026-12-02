import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireRole } from "@/features/auth/functions/require-role";
import { inngest } from "@/integrations/inngest/client";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import { STAFF_ROLES } from "@/shared/roles";
import {
  canReprocess,
  INGEST_MESSAGES,
  KNOWLEDGE_BUCKET,
  KNOWLEDGE_SOURCE_TYPES,
  KNOWLEDGE_STAGES,
  KNOWLEDGE_STATUSES,
  KNOWLEDGE_SUBMITTED_EVENT,
  MAX_TEXT_DOCUMENT_CHARS,
  MAX_TITLE_CHARS,
  PREVIEW_CHUNKS,
  PREVIEW_TEXT_CHARS,
  type KnowledgeDocumentDto,
  type KnowledgeDocumentPreview,
  type KnowledgeUploadTicket,
} from "../domain/knowledge-ingest";
import { storageTarget, validateKnowledgeUpload } from "../domain/upload-validation";

const LIST_LIMIT = 200;
const LIST_COLUMNS =
  "id, title, source_type, status, stage, error_message, enabled, size_bytes, char_count, chunk_count, created_at";

const titleSchema = z.string().trim().min(1).max(MAX_TITLE_CHARS);
const idSchema = z.object({ id: z.string().uuid() });

const createTextSchema = z.object({
  title: titleSchema,
  text: z.string().trim().min(1).max(MAX_TEXT_DOCUMENT_CHARS),
});
const createUploadSchema = z.object({
  title: titleSchema,
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(100),
  sizeBytes: z.number().int().positive(),
});
const setEnabledSchema = idSchema.extend({ enabled: z.boolean() });
const renameSchema = idSchema.extend({ title: titleSchema });

const dtoRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  source_type: z.enum(KNOWLEDGE_SOURCE_TYPES),
  status: z.enum(KNOWLEDGE_STATUSES),
  stage: z.enum(KNOWLEDGE_STAGES).nullable(),
  error_message: z.string().nullable(),
  enabled: z.boolean(),
  size_bytes: z.number().nullable(),
  char_count: z.number().nullable(),
  chunk_count: z.number().nullable(),
  created_at: z.string(),
});

function fail(scope: string, error: { code?: string }, message: string): never {
  console.error(`${scope}: falha`, { code: error.code });
  throw new Error(message, { cause: error });
}

/**
 * Dispara a ingestão. Se o envio falhar o documento fica `failed` (e não `pending` para sempre):
 * a equipe vê o erro e pode reprocessar.
 */
async function dispatchIngestion(documentId: string): Promise<void> {
  try {
    await inngest.send({ name: KNOWLEDGE_SUBMITTED_EVENT, data: { documentId } });
  } catch (error) {
    console.error("knowledge: falha ao enviar evento de ingestão", {
      name: error instanceof Error ? error.name : "unknown",
    });
    await createServiceRoleClient()
      .from("ai_knowledge_documents")
      .update({ status: "failed", error_message: INGEST_MESSAGES.dispatchFailed })
      .eq("id", documentId);
    throw new Error(INGEST_MESSAGES.dispatchFailed, { cause: error });
  }
}

export const listKnowledgeDocumentsFn = createServerFn({ method: "GET" })
  .middleware([requireRole(STAFF_ROLES)])
  .handler(async ({ context }): Promise<KnowledgeDocumentDto[]> => {
    const { data, error } = await context.supabase
      .from("ai_knowledge_documents")
      .select(LIST_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(LIST_LIMIT);
    if (error) fail("listKnowledgeDocuments", error, "Não foi possível listar os documentos.");
    return data.map((row) => {
      const parsed = dtoRowSchema.parse(row);
      return {
        id: parsed.id,
        title: parsed.title,
        sourceType: parsed.source_type,
        status: parsed.status,
        stage: parsed.stage,
        errorMessage: parsed.error_message,
        enabled: parsed.enabled,
        sizeBytes: parsed.size_bytes,
        charCount: parsed.char_count,
        chunkCount: parsed.chunk_count,
        createdAt: parsed.created_at,
      };
    });
  });

export const createTextDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => createTextSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const { data: created, error } = await context.supabase
      .from("ai_knowledge_documents")
      .insert({
        title: data.title,
        source_type: "text",
        source_text: data.text,
        size_bytes: new TextEncoder().encode(data.text).length,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error) fail("createTextDocument", error, "Não foi possível salvar o documento.");
    await dispatchIngestion(created.id);
    return { id: created.id };
  });

export const createUploadFn = createServerFn({ method: "POST" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => createUploadSchema.parse(data))
  .handler(async ({ data, context }): Promise<KnowledgeUploadTicket> => {
    const check = validateKnowledgeUpload(data);
    if (!check.ok) throw new Error(check.message);
    const target = storageTarget(data.mimeType);
    if (check.kind === "text" || !target) {
      throw new Error("Para texto, use a aba Texto e cole o conteúdo.");
    }

    // o caminho não usa o nome enviado: evita colisão e conteúdo controlado pelo usuário no storage
    const path = `uploads/${crypto.randomUUID()}.${target.extension}`;
    const { data: created, error } = await context.supabase
      .from("ai_knowledge_documents")
      .insert({
        title: data.title,
        source_type: check.kind,
        storage_path: path,
        mime_type: target.mime,
        size_bytes: data.sizeBytes,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error) fail("createUpload", error, "Não foi possível registrar o documento.");

    const admin = createServiceRoleClient();
    const signed = await admin.storage.from(KNOWLEDGE_BUCKET).createSignedUploadUrl(path);
    if (signed.error) {
      await context.supabase.from("ai_knowledge_documents").delete().eq("id", created.id);
      console.error("createUpload: falha ao assinar URL", { message: signed.error.message });
      throw new Error("Não foi possível preparar o envio do arquivo.", { cause: signed.error });
    }
    return {
      id: created.id,
      uploadUrl: signed.data.signedUrl,
      token: signed.data.token,
      path,
    };
  });

export const confirmUploadFn = createServerFn({ method: "POST" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => idSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { data: doc, error } = await context.supabase
      .from("ai_knowledge_documents")
      .select("storage_path, status")
      .eq("id", data.id)
      .maybeSingle();
    if (error) fail("confirmUpload", error, "Não foi possível ler o documento.");
    if (!doc?.storage_path) throw new Error("Documento não encontrado.");
    if (doc.status !== "pending") return { ok: true };

    const info = await createServiceRoleClient()
      .storage.from(KNOWLEDGE_BUCKET)
      .info(doc.storage_path);
    if (info.error || !info.data) {
      throw new Error("O envio do arquivo não foi concluído. Tente enviar de novo.");
    }
    await dispatchIngestion(data.id);
    return { ok: true };
  });

export const setDocumentEnabledFn = createServerFn({ method: "POST" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => setEnabledSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { data: updated, error } = await context.supabase
      .from("ai_knowledge_documents")
      .update({ enabled: data.enabled })
      .eq("id", data.id)
      .select("id");
    if (error) fail("setDocumentEnabled", error, "Não foi possível alterar o documento.");
    if (updated.length === 0) throw new Error("Documento não encontrado.");
    return { ok: true };
  });

export const renameDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => renameSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { data: updated, error } = await context.supabase
      .from("ai_knowledge_documents")
      .update({ title: data.title })
      .eq("id", data.id)
      .select("id");
    if (error) fail("renameDocument", error, "Não foi possível renomear o documento.");
    if (updated.length === 0) throw new Error("Documento não encontrado.");
    return { ok: true };
  });

/** Reprocessa reaproveitando a fonte (texto ou arquivo): refaz extração, chunks e embeddings. */
export const reprocessDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => idSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { data: doc, error } = await context.supabase
      .from("ai_knowledge_documents")
      .select("status, updated_at")
      .eq("id", data.id)
      .maybeSingle();
    if (error) fail("reprocessDocument", error, "Não foi possível ler o documento.");
    if (!doc) throw new Error("Documento não encontrado.");
    const status = z.enum(KNOWLEDGE_STATUSES).parse(doc.status);
    if (!canReprocess(status, doc.updated_at, Date.now())) {
      throw new Error("O documento ainda está sendo processado.");
    }

    // estado do pipeline não é gravável pela equipe (grant de coluna): só service role
    const reset = await createServiceRoleClient()
      .from("ai_knowledge_documents")
      .update({ status: "pending", stage: null, error_message: null })
      .eq("id", data.id);
    if (reset.error) fail("reprocessDocument", reset.error, "Não foi possível reprocessar.");
    await dispatchIngestion(data.id);
    return { ok: true };
  });

export const deleteDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => idSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { data: doc, error } = await context.supabase
      .from("ai_knowledge_documents")
      .select("storage_path")
      .eq("id", data.id)
      .maybeSingle();
    if (error) fail("deleteDocument", error, "Não foi possível ler o documento.");
    if (!doc) throw new Error("Documento não encontrado.");

    const removed = await context.supabase
      .from("ai_knowledge_documents")
      .delete()
      .eq("id", data.id);
    if (removed.error)
      fail("deleteDocument", removed.error, "Não foi possível apagar o documento.");

    if (doc.storage_path) {
      const storage = await createServiceRoleClient()
        .storage.from(KNOWLEDGE_BUCKET)
        .remove([doc.storage_path]);
      // a linha já foi apagada: objeto órfão é logado, não bloqueia a exclusão
      if (storage.error) {
        console.error("deleteDocument: falha ao remover objeto", {
          message: storage.error.message,
        });
      }
    }
    return { ok: true };
  });

export const getDocumentPreviewFn = createServerFn({ method: "GET" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => idSchema.parse(data))
  .handler(async ({ data, context }): Promise<KnowledgeDocumentPreview> => {
    const [doc, chunks] = await Promise.all([
      context.supabase
        .from("ai_knowledge_documents")
        .select("extracted_text")
        .eq("id", data.id)
        .maybeSingle(),
      context.supabase
        .from("ai_knowledge_chunks")
        .select("chunk_index, content")
        .eq("document_id", data.id)
        .order("chunk_index")
        .limit(PREVIEW_CHUNKS),
    ]);
    if (doc.error) fail("getDocumentPreview", doc.error, "Não foi possível ler o documento.");
    if (chunks.error) fail("getDocumentPreview", chunks.error, "Não foi possível ler os trechos.");
    if (!doc.data) throw new Error("Documento não encontrado.");
    return {
      extractedText: (doc.data.extracted_text ?? "").slice(0, PREVIEW_TEXT_CHARS),
      chunks: chunks.data.map((c) => ({ index: c.chunk_index, content: c.content })),
    };
  });
