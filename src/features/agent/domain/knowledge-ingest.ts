import { chunkText, normalizeExtractedText } from "./chunking";
import { AUDIO_SEGMENT_SECONDS, MAX_AUDIO_PARTS } from "./knowledge-media";

export const KNOWLEDGE_BUCKET = "ai-knowledge";
export const KNOWLEDGE_SUBMITTED_EVENT = "knowledge/document.submitted";

export const EMBED_BATCH_SIZE = 64;
/** Mesmo teto do check de `extracted_text` no banco. */
export const MAX_EXTRACTED_CHARS = 400_000;
export const MAX_TEXT_DOCUMENT_CHARS = 200_000;
export const MAX_PDF_PAGES = 500;
export const MAX_TITLE_CHARS = 150;
export const PREVIEW_TEXT_CHARS = 5_000;
export const PREVIEW_CHUNKS = 20;

export const KNOWLEDGE_SOURCE_TYPES = ["text", "pdf", "video", "image"] as const;
export const KNOWLEDGE_STATUSES = ["pending", "processing", "ready", "failed"] as const;
export const KNOWLEDGE_STAGES = [
  "downloading",
  "extracting_text",
  "extracting_audio",
  "transcribing",
  "describing",
  "chunking",
  "embedding",
] as const;

export type KnowledgeSourceType = (typeof KNOWLEDGE_SOURCE_TYPES)[number];
export type KnowledgeStatus = (typeof KNOWLEDGE_STATUSES)[number];
export type KnowledgeStage = (typeof KNOWLEDGE_STAGES)[number];

/** Contrato de listagem consumido pela UI de treinamento. */
export type KnowledgeDocumentDto = {
  id: string;
  title: string;
  sourceType: KnowledgeSourceType;
  status: KnowledgeStatus;
  stage: KnowledgeStage | null;
  errorMessage: string | null;
  enabled: boolean;
  sizeBytes: number | null;
  charCount: number | null;
  chunkCount: number | null;
  createdAt: string;
};

export type KnowledgeUploadTicket = { id: string; uploadUrl: string; token: string; path: string };

export type KnowledgeDocumentPreview = {
  extractedText: string;
  chunks: { index: number; content: string }[];
};

export const INGEST_MESSAGES = {
  emptyText: "O documento não tem texto para indexar.",
  scannedPdf: "PDF sem texto selecionável.",
  unreadablePdf: "Não foi possível ler o PDF. Verifique se o arquivo não está corrompido.",
  tooManyPages: `O PDF passa do limite de ${MAX_PDF_PAGES} páginas.`,
  tooLong: `O texto extraído passa do limite de ${MAX_EXTRACTED_CHARS.toLocaleString("pt-BR")} caracteres.`,
  fileMissing: "O arquivo não foi encontrado no armazenamento.",
  fileTooLarge: "O arquivo enviado passa do limite de tamanho.",
  noSpeech: "Não foi detectada fala no vídeo.",
  noAudioTrack: "O vídeo não tem faixa de áudio para transcrever.",
  unreadableVideo: "Não foi possível ler o vídeo. Verifique se o arquivo não está corrompido.",
  videoTooLong: `O áudio do vídeo passa de ${(MAX_AUDIO_PARTS * AUDIO_SEGMENT_SECONDS) / 3600} horas. Divida em partes menores.`,
  unreadableImage: "Não foi possível ler a imagem. Verifique se o arquivo não está corrompido.",
  imageRefused: "O modelo não pôde analisar esta imagem. Tente outra.",
  noImageContent: "Não foi possível extrair texto ou descrição da imagem.",
  unsupportedSource: "Este tipo de fonte ainda não é processado.",
  generic: "Não foi possível processar o documento. Tente reprocessar.",
  dispatchFailed: "Não foi possível iniciar o processamento. Tente reprocessar.",
} as const;

/** Erro esperado do pipeline: vira `failed` com mensagem para a equipe, sem retry. */
export class IngestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IngestError";
  }
}

/** Texto normalizado (determinístico) e seus trechos; a mesma entrada sempre gera os mesmos índices. */
export function prepareChunks(raw: string): { text: string; chunks: string[] } {
  const text = normalizeExtractedText(raw);
  return { text, chunks: chunkText(text) };
}

/** Faixas [from, to) de índices de chunk, uma por lote de embeddings. */
export function batchRanges(total: number, size: number = EMBED_BATCH_SIZE) {
  const ranges: { from: number; to: number }[] = [];
  for (let from = 0; from < total; from += size) {
    ranges.push({ from, to: Math.min(from + size, total) });
  }
  return ranges;
}

/** Formato de entrada do pgvector via PostgREST. */
export function toVectorLiteral(embedding: readonly number[]): string {
  return `[${embedding.join(",")}]`;
}

export const STALE_PROCESSING_MS = 15 * 60 * 1000;

/** Documento em processamento só pode ser reenviado se a execução parece morta (sem update há muito). */
export function canReprocess(status: KnowledgeStatus, updatedAt: string, now: number): boolean {
  if (status !== "processing" && status !== "pending") return true;
  return now - new Date(updatedAt).getTime() > STALE_PROCESSING_MS;
}

/** Mensagem para texto extraído vazio, conforme a fonte (PDF escaneado, vídeo mudo, imagem sem conteúdo). */
export function emptyExtractionMessage(sourceType: string): string {
  if (sourceType === "pdf") return INGEST_MESSAGES.scannedPdf;
  if (sourceType === "video") return INGEST_MESSAGES.noSpeech;
  if (sourceType === "image") return INGEST_MESSAGES.noImageContent;
  return INGEST_MESSAGES.emptyText;
}
