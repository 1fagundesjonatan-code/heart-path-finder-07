import { createOpenAI } from "@ai-sdk/openai";
import { getOpenAiEnv } from "./env.server";
import { EMBEDDING_MODEL_ID, TRANSCRIPTION_MODEL_ID } from "./models";

// Único arquivo que importa @ai-sdk/openai: a OpenAI só faz embeddings e transcrição (ADR 0010).
function getProvider() {
  return createOpenAI({ apiKey: getOpenAiEnv().OPENAI_API_KEY });
}

export function embeddingModel() {
  return getProvider().embedding(EMBEDDING_MODEL_ID);
}

export function transcriptionModel() {
  return getProvider().transcription(TRANSCRIPTION_MODEL_ID);
}
