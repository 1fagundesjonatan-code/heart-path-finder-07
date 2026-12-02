import type { SupabaseClient } from "@supabase/supabase-js";
import { embedMany } from "ai";
import { NonRetriableError, type GetStepTools } from "inngest";
import { z } from "zod";
import {
  EMBEDDING_MODEL_ID,
  TRANSCRIPTION_MODEL_ID,
  VISION_MODEL_ID,
} from "@/integrations/ai/models";
import { embeddingModel } from "@/integrations/ai/provider.server";
import { recordUsage } from "@/integrations/ai/usage.server";
import { inngest } from "@/integrations/inngest/client";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  batchRanges,
  emptyExtractionMessage,
  IngestError,
  INGEST_MESSAGES,
  KNOWLEDGE_BUCKET,
  KNOWLEDGE_SUBMITTED_EVENT,
  MAX_EXTRACTED_CHARS,
  prepareChunks,
  toVectorLiteral,
  type KnowledgeSourceType,
  type KnowledgeStage,
} from "../domain/knowledge-ingest";
import {
  assembleTranscript,
  MAX_AUDIO_PARTS,
  resolveImageMediaType,
  tempAudioFolder,
} from "../domain/knowledge-media";
import { KNOWLEDGE_UPLOAD_MAX_BYTES } from "../domain/upload-validation";
import { describeImage } from "./extract-image.server";
import { extractPdfText } from "./extract-pdf.server";
import { extractAudioParts, transcribeAudioPart } from "./extract-video.server";

type Admin = SupabaseClient<Database>;
type StepTools = GetStepTools<typeof inngest>;

const eventSchema = z.object({ documentId: z.string().uuid() });

type StartedDocument = {
  id: string;
  sourceType: string;
  storagePath: string | null;
  createdBy: string | null;
};

type Outcome<T> = { ok: true; value: T } | { ok: false };

type ExtractContext = { admin: Admin; step: StepTools; doc: StartedDocument };

/**
 * Ponto de extensão por `source_type`: devolve o texto extraído (conteúdo, transcrição ou
 * descrição). Cada extrator define seus steps do Inngest; o resto do pipeline (salvar, chunk,
 * embedding, finalize) é comum.
 */
type Extractor = {
  initialStage: KnowledgeStage;
  run: (ctx: ExtractContext) => Promise<Outcome<string>>;
};

async function updateDocument(
  admin: Admin,
  id: string,
  patch: Database["public"]["Tables"]["ai_knowledge_documents"]["Update"],
) {
  const { error } = await admin.from("ai_knowledge_documents").update(patch).eq("id", id);
  if (error) {
    console.error("ingest: falha ao atualizar documento", { code: error.code });
    throw new Error("Falha ao atualizar o documento.", { cause: error });
  }
}

const setStage = (admin: Admin, id: string, stage: KnowledgeStage) =>
  updateDocument(admin, id, { stage });

const markFailed = (admin: Admin, id: string, message: string) =>
  updateDocument(admin, id, { status: "failed", error_message: message });

/** Erro esperado (IngestError) vira documento `failed` com mensagem; qualquer outro sobe para o retry. */
async function guard<T>(
  admin: Admin,
  documentId: string,
  work: () => Promise<T>,
): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (cause) {
    if (!(cause instanceof IngestError)) throw cause;
    await markFailed(admin, documentId, cause.message);
    return { ok: false };
  }
}

async function downloadFile(
  admin: Admin,
  path: string,
  maxBytes: number,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  const { data, error } = await admin.storage.from(KNOWLEDGE_BUCKET).download(path);
  if (error || !data) {
    console.error("ingest: falha ao baixar arquivo", { message: error?.message });
    throw new IngestError(INGEST_MESSAGES.fileMissing);
  }
  if (data.size > maxBytes) throw new IngestError(INGEST_MESSAGES.fileTooLarge);
  return { bytes: new Uint8Array(await data.arrayBuffer()), contentType: data.type };
}

function requireStoragePath(doc: StartedDocument): string {
  if (!doc.storagePath) throw new IngestError(INGEST_MESSAGES.fileMissing);
  return doc.storagePath;
}

/** Idempotente: apaga as partes de áudio que o step de vídeo deixou no Storage. */
async function removeTempAudio(admin: Admin, documentId: string) {
  const folder = tempAudioFolder(documentId);
  const bucket = admin.storage.from(KNOWLEDGE_BUCKET);
  const listed = await bucket.list(folder, { limit: 1000 });
  if (listed.error) {
    console.error("ingest: falha ao listar áudio temporário", { message: listed.error.message });
    throw new Error("Falha ao listar o áudio temporário.", { cause: listed.error });
  }
  if (listed.data.length === 0) return;
  const removed = await bucket.remove(listed.data.map((file) => `${folder}/${file.name}`));
  if (removed.error) {
    console.error("ingest: falha ao apagar áudio temporário", { message: removed.error.message });
    throw new Error("Falha ao apagar o áudio temporário.", { cause: removed.error });
  }
}

async function uploadAudioParts(
  admin: Admin,
  documentId: string,
  parts: { name: string; bytes: Uint8Array }[],
) {
  await removeTempAudio(admin, documentId);
  const bucket = admin.storage.from(KNOWLEDGE_BUCKET);
  for (const part of parts) {
    const { error } = await bucket.upload(
      `${tempAudioFolder(documentId)}/${part.name}`,
      part.bytes,
      {
        contentType: "audio/mpeg",
        upsert: true,
      },
    );
    if (error) {
      console.error("ingest: falha ao gravar áudio temporário", { message: error.message });
      throw new Error("Falha ao gravar o áudio temporário.", { cause: error });
    }
  }
}

/**
 * Vídeo em steps separados (cada um é uma invocação curta): extrair e subir o áudio em partes,
 * uma transcrição por parte e limpeza. O áudio intermediário vai ao Storage porque os steps
 * podem rodar em instâncias diferentes (o /tmp não é compartilhado).
 */
async function extractVideo({ admin, step, doc }: ExtractContext): Promise<Outcome<string>> {
  const audio = await step.run("extract-audio", () =>
    guard(admin, doc.id, async () => {
      const { bytes } = await downloadFile(
        admin,
        requireStoragePath(doc),
        KNOWLEDGE_UPLOAD_MAX_BYTES.video,
      );
      await setStage(admin, doc.id, "extracting_audio");
      const parts = await extractAudioParts(bytes);
      if (parts.length === 0) throw new IngestError(INGEST_MESSAGES.noSpeech);
      if (parts.length > MAX_AUDIO_PARTS) throw new IngestError(INGEST_MESSAGES.videoTooLong);
      await uploadAudioParts(admin, doc.id, parts);
      return parts.map((part) => part.name);
    }),
  );
  if (!audio.ok) return audio;

  await step.run("stage-transcribing", () => setStage(admin, doc.id, "transcribing"));
  const transcripts: string[] = [];
  for (const [index, name] of audio.value.entries()) {
    const part = await step.run(`transcribe-${index}`, () =>
      guard(admin, doc.id, async () => {
        const { bytes } = await downloadFile(
          admin,
          `${tempAudioFolder(doc.id)}/${name}`,
          KNOWLEDGE_UPLOAD_MAX_BYTES.video,
        );
        const startedAt = Date.now();
        const text = await transcribeAudioPart(bytes);
        await recordUsage({
          feature: "transcription",
          model: TRANSCRIPTION_MODEL_ID,
          status: "ok",
          document_id: doc.id,
          user_id: doc.createdBy,
          latency_ms: Date.now() - startedAt,
        });
        return text;
      }),
    );
    if (!part.ok) {
      await step.run("cleanup-audio", () => removeTempAudio(admin, doc.id));
      return part;
    }
    transcripts.push(part.value);
  }

  await step.run("cleanup-audio", () => removeTempAudio(admin, doc.id));
  return { ok: true, value: assembleTranscript(transcripts) };
}

async function extractImage({ admin, step, doc }: ExtractContext): Promise<Outcome<string>> {
  return step.run("extract", () =>
    guard(admin, doc.id, async () => {
      const path = requireStoragePath(doc);
      const { bytes, contentType } = await downloadFile(
        admin,
        path,
        KNOWLEDGE_UPLOAD_MAX_BYTES.image,
      );
      const mediaType = resolveImageMediaType(contentType, path);
      if (!mediaType) throw new IngestError(INGEST_MESSAGES.unreadableImage);
      await setStage(admin, doc.id, "describing");
      const startedAt = Date.now();
      const result = await describeImage(bytes, mediaType);
      await recordUsage({
        feature: "vision",
        model: VISION_MODEL_ID,
        status: "ok",
        document_id: doc.id,
        user_id: doc.createdBy,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        latency_ms: Date.now() - startedAt,
      });
      return result.text;
    }),
  );
}

async function extractPdf({ admin, step, doc }: ExtractContext): Promise<Outcome<string>> {
  return step.run("extract", () =>
    guard(admin, doc.id, async () => {
      const { bytes } = await downloadFile(
        admin,
        requireStoragePath(doc),
        KNOWLEDGE_UPLOAD_MAX_BYTES.pdf,
      );
      await setStage(admin, doc.id, "extracting_text");
      return extractPdfText(bytes);
    }),
  );
}

async function extractPastedText({ admin, step, doc }: ExtractContext): Promise<Outcome<string>> {
  return step.run("extract", () =>
    guard(admin, doc.id, async () => {
      const { data, error } = await admin
        .from("ai_knowledge_documents")
        .select("source_text")
        .eq("id", doc.id)
        .single();
      if (error) {
        console.error("ingest: falha ao ler texto de origem", { code: error.code });
        throw new Error("Falha ao ler o texto de origem.", { cause: error });
      }
      return data.source_text ?? "";
    }),
  );
}

const EXTRACTORS: Partial<Record<KnowledgeSourceType, Extractor>> = {
  text: { initialStage: "extracting_text", run: extractPastedText },
  pdf: { initialStage: "downloading", run: extractPdf },
  image: { initialStage: "downloading", run: extractImage },
  video: { initialStage: "downloading", run: extractVideo },
};

export function findExtractor(sourceType: string): Extractor | undefined {
  return (EXTRACTORS as Record<string, Extractor | undefined>)[sourceType];
}

async function loadExtractedText(admin: Admin, id: string): Promise<string> {
  const { data, error } = await admin
    .from("ai_knowledge_documents")
    .select("extracted_text")
    .eq("id", id)
    .single();
  if (error) {
    console.error("ingest: falha ao ler texto extraído", { code: error.code });
    throw new Error("Falha ao ler o texto extraído.", { cause: error });
  }
  return data.extracted_text ?? "";
}

async function start(admin: Admin, documentId: string): Promise<Outcome<StartedDocument>> {
  const { data: doc, error } = await admin
    .from("ai_knowledge_documents")
    .select("id, source_type, storage_path, created_by")
    .eq("id", documentId)
    .maybeSingle();
  if (error) {
    console.error("ingest: falha ao carregar documento", { code: error.code });
    throw new Error("Falha ao carregar o documento.", { cause: error });
  }
  if (!doc) throw new NonRetriableError("Documento não existe mais");

  return guard(admin, documentId, async () => {
    const extractor = findExtractor(doc.source_type);
    if (!extractor) throw new IngestError(INGEST_MESSAGES.unsupportedSource);
    await updateDocument(admin, documentId, {
      status: "processing",
      stage: extractor.initialStage,
      error_message: null,
    });
    return {
      id: doc.id,
      sourceType: doc.source_type,
      storagePath: doc.storage_path,
      createdBy: doc.created_by,
    };
  });
}

async function saveExtractedText(
  admin: Admin,
  doc: StartedDocument,
  raw: string,
): Promise<Outcome<number>> {
  return guard(admin, doc.id, async () => {
    const { text } = prepareChunks(raw);
    if (!text) throw new IngestError(emptyExtractionMessage(doc.sourceType));
    if (text.length > MAX_EXTRACTED_CHARS) throw new IngestError(INGEST_MESSAGES.tooLong);
    await updateDocument(admin, doc.id, { extracted_text: text, char_count: text.length });
    return text.length;
  });
}

async function embedBatch(
  admin: Admin,
  documentId: string,
  createdBy: string | null,
  range: { from: number; to: number },
) {
  const { chunks } = prepareChunks(await loadExtractedText(admin, documentId));
  const values = chunks.slice(range.from, range.to);
  const { embeddings, usage } = await embedMany({ model: embeddingModel(), values });

  // apaga a faixa antes de inserir: repetir o step após falha parcial não duplica
  const removed = await admin
    .from("ai_knowledge_chunks")
    .delete()
    .eq("document_id", documentId)
    .gte("chunk_index", range.from)
    .lt("chunk_index", range.to);
  if (removed.error) {
    console.error("ingest: falha ao limpar chunks", { code: removed.error.code });
    throw new Error("Falha ao limpar chunks.", { cause: removed.error });
  }

  const inserted = await admin.from("ai_knowledge_chunks").insert(
    values.map((content, i) => ({
      document_id: documentId,
      chunk_index: range.from + i,
      content,
      embedding: toVectorLiteral(embeddings[i] ?? []),
    })),
  );
  if (inserted.error) {
    console.error("ingest: falha ao gravar chunks", { code: inserted.error.code });
    throw new Error("Falha ao gravar chunks.", { cause: inserted.error });
  }

  await recordUsage({
    feature: "embedding",
    model: EMBEDDING_MODEL_ID,
    status: "ok",
    document_id: documentId,
    user_id: createdBy,
    input_tokens: usage.tokens,
  });
}

async function finalize(admin: Admin, documentId: string, total: number) {
  const stale = await admin
    .from("ai_knowledge_chunks")
    .delete()
    .eq("document_id", documentId)
    .gte("chunk_index", total);
  if (stale.error) {
    console.error("ingest: falha ao limpar chunks antigos", { code: stale.error.code });
    throw new Error("Falha ao limpar chunks antigos.", { cause: stale.error });
  }
  await updateDocument(admin, documentId, {
    status: "ready",
    stage: null,
    error_message: null,
    chunk_count: total,
  });
}

export const ingestKnowledgeDocument = inngest.createFunction(
  {
    id: "knowledge/document.ingest",
    triggers: [{ event: KNOWLEDGE_SUBMITTED_EVENT }],
    retries: 3,
    concurrency: [{ limit: 2 }, { key: "event.data.documentId", limit: 1 }],
    onFailure: async ({ event }) => {
      const original = eventSchema.safeParse(event.data.event.data);
      if (!original.success) return;
      const admin = createServiceRoleClient();
      await markFailed(admin, original.data.documentId, INGEST_MESSAGES.generic);
      await removeTempAudio(admin, original.data.documentId);
    },
  },
  async ({ event, step }) => {
    const { documentId } = eventSchema.parse(event.data);
    const admin = createServiceRoleClient();
    const failed = { documentId, status: "failed" as const };

    const started = await step.run("start", () => start(admin, documentId));
    if (!started.ok) return failed;
    const doc = started.value;

    const extractor = findExtractor(doc.sourceType);
    if (!extractor) return failed;
    const extracted = await extractor.run({ admin, step, doc });
    if (!extracted.ok) return failed;

    const saved = await step.run("save-text", () => saveExtractedText(admin, doc, extracted.value));
    if (!saved.ok) return failed;

    const { total } = await step.run("plan", async () => {
      await setStage(admin, documentId, "chunking");
      const { chunks } = prepareChunks(await loadExtractedText(admin, documentId));
      await setStage(admin, documentId, "embedding");
      return { total: chunks.length };
    });

    for (const range of batchRanges(total)) {
      await step.run(`embed-${range.from}`, () =>
        embedBatch(admin, documentId, doc.createdBy, range),
      );
    }

    await step.run("finalize", () => finalize(admin, documentId, total));
    return { documentId, status: "ready" as const, chunkCount: total };
  },
);
