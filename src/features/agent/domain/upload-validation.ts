export type KnowledgeUploadKind = "pdf" | "video" | "image" | "text";

const MB = 1024 * 1024;

const RULES: Record<
  KnowledgeUploadKind,
  { mimes: readonly string[]; maxBytes: number; label: string }
> = {
  pdf: { mimes: ["application/pdf"], maxBytes: 25 * MB, label: "PDF" },
  video: {
    mimes: ["video/mp4", "video/quicktime"],
    maxBytes: 200 * MB,
    label: "vídeo",
  },
  image: { mimes: ["image/png", "image/jpeg", "image/webp"], maxBytes: 10 * MB, label: "imagem" },
  text: { mimes: ["text/plain", "text/markdown"], maxBytes: 1 * MB, label: "texto" },
};

export const KNOWLEDGE_UPLOAD_MAX_BYTES = Object.fromEntries(
  Object.entries(RULES).map(([kind, rule]) => [kind, rule.maxBytes]),
) as Record<KnowledgeUploadKind, number>;

export type UploadValidation =
  { ok: true; kind: KnowledgeUploadKind } | { ok: false; message: string };

export function validateKnowledgeUpload(file: {
  mimeType: string;
  sizeBytes: number;
}): UploadValidation {
  const mime = file.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  const kind = (Object.keys(RULES) as KnowledgeUploadKind[]).find((k) =>
    RULES[k].mimes.includes(mime),
  );

  if (!kind) {
    return {
      ok: false,
      message:
        "Tipo de arquivo não suportado. Use PDF, vídeo (MP4, MOV), imagem (PNG, JPG, WebP) ou texto.",
    };
  }
  if (!Number.isFinite(file.sizeBytes) || file.sizeBytes <= 0) {
    return { ok: false, message: "O arquivo está vazio." };
  }
  const { maxBytes, label } = RULES[kind];
  if (file.sizeBytes > maxBytes) {
    return {
      ok: false,
      message: `Arquivo de ${label} acima do limite de ${Math.round(maxBytes / MB)} MB.`,
    };
  }
  return { ok: true, kind };
}

/** Traduz a falha do Storage no envio; o limite do plano do Supabase pode ser menor que o do app. */
export function describeUploadError(error: {
  message?: string;
  statusCode?: string | number;
}): string {
  const tooLarge =
    String(error.statusCode) === "413" ||
    /exceed|too large|maximum allowed/i.test(error.message ?? "");
  return tooLarge
    ? "O arquivo passa do tamanho máximo aceito pelo armazenamento. Envie um arquivo menor ou comprima o vídeo."
    : "Não foi possível enviar o arquivo. Tente de novo.";
}

const EXTENSION_BY_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Tipo normalizado e extensão do objeto no Storage (o nome enviado pelo usuário nunca entra no caminho). */
export function storageTarget(mimeType: string): { mime: string; extension: string } | null {
  const mime = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = EXTENSION_BY_MIME[mime];
  return extension ? { mime, extension } : null;
}
