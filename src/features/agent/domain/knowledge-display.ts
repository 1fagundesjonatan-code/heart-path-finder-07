import { validateKnowledgeUpload } from "./upload-validation";

export type KnowledgeSourceType = "text" | "pdf" | "video" | "image";
export type KnowledgeStatus = "pending" | "processing" | "ready" | "failed";
export type KnowledgeStage =
  | "downloading"
  | "extracting_text"
  | "extracting_audio"
  | "transcribing"
  | "describing"
  | "chunking"
  | "embedding";

export type KnowledgeDocument = {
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

export const SOURCE_LABELS: Record<KnowledgeSourceType, string> = {
  text: "Texto",
  pdf: "PDF",
  video: "Vídeo",
  image: "Imagem",
};

export const STATUS_LABELS: Record<KnowledgeStatus, string> = {
  pending: "Na fila",
  processing: "Processando",
  ready: "Pronto",
  failed: "Falhou",
};

const STAGE_LABELS: Record<KnowledgeStage, string> = {
  downloading: "Baixando o arquivo",
  extracting_text: "Extraindo o texto",
  extracting_audio: "Extraindo o áudio",
  transcribing: "Transcrevendo",
  describing: "Descrevendo a imagem",
  chunking: "Dividindo em trechos",
  embedding: "Indexando para busca",
};

export const TITLE_MAX_CHARS = 150;

export function isProcessing(status: KnowledgeStatus): boolean {
  return status === "pending" || status === "processing";
}

export function hasPendingWork(documents: readonly KnowledgeDocument[] | undefined): boolean {
  return documents?.some((doc) => isProcessing(doc.status)) ?? false;
}

export function stageLabel(stage: KnowledgeStage | null): string | null {
  return stage ? STAGE_LABELS[stage] : null;
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${units[unit]}`;
}

export function titleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^./\\]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TITLE_MAX_CHARS);
}

export type FileCheck = { ok: true } | { ok: false; message: string };

export function checkKnowledgeFile(file: { mimeType: string; sizeBytes: number }): FileCheck {
  const result = validateKnowledgeUpload(file);
  if (!result.ok) return result;
  if (result.kind === "text") {
    return { ok: false, message: "Para texto, use a aba Texto e cole o conteúdo." };
  }
  return { ok: true };
}
