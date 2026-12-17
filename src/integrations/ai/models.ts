/** Única fonte dos modelos de texto aceitos. Versões do agente só podem gravar ids desta lista. */
export const TEXT_MODEL_IDS = ["claude-opus-5-5"] as const;
export type TextModelId = (typeof TEXT_MODEL_IDS)[number];

export const TEXT_MODEL_LABELS: Record<TextModelId, string> = {
  "claude-opus-5-5": "Claude Opus 5.5",
};

/** Modelo de todo texto do agente: chat do admin, WhatsApp e leitura de imagens. */
export const DEFAULT_TEXT_MODEL_ID: TextModelId = "claude-opus-5-5";

/** Ligação de voz: precisa responder em cerca de 1 s; fora da lista das versões do agente de propósito. */
export const VOICE_TEXT_MODEL_ID = "claude-sonnet-5-5";

/** OCR e descrição de imagens da base de conhecimento (o Claude lê imagem). */
export const VISION_MODEL_ID: TextModelId = DEFAULT_TEXT_MODEL_ID;

/** OpenAI, restrita a embeddings e transcrição (a Anthropic não oferece nenhum dos dois). */
export const EMBEDDING_MODEL_ID = "text-embedding-3-small";
/** whisper-1 e gpt-4o-transcribe saem do ar em 26/02/2027. */
export const TRANSCRIPTION_MODEL_ID = "gpt-transcribe";

export function isTextModelId(value: unknown): value is TextModelId {
  return typeof value === "string" && (TEXT_MODEL_IDS as readonly string[]).includes(value);
}
