import { createOpenAI } from "@ai-sdk/openai";
import { getOpenAiEnv } from "./env.server";
import { EMBEDDING_MODEL_ID, TRANSCRIPTION_MODEL_ID, type ComparisonModelId } from "./models";

// Único arquivo que importa @ai-sdk/openai: embeddings, transcrição e, só no comparador do
// rascunho do admin, o texto de comparação (ADR 0010 e 0015).
function getProvider() {
  return createOpenAI({ apiKey: getOpenAiEnv().OPENAI_API_KEY });
}

export function embeddingModel() {
  return getProvider().embedding(EMBEDDING_MODEL_ID);
}

export function transcriptionModel() {
  return getProvider().transcription(TRANSCRIPTION_MODEL_ID);
}

/** Texto de comparação no rascunho (nunca em produção). */
export function comparisonModel(id: ComparisonModelId) {
  return getProvider()(id);
}
