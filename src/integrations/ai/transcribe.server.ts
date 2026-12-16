import { transcribe } from "ai";
import { transcriptionModel } from "./openai.server";

const DEFAULT_TIMEOUT_MS = 60_000;

export type Transcription = { text: string; seconds: number | null };

/** Transcreve áudio em pt (OpenAI `gpt-transcribe`). Erros do provedor sobem com `cause`. */
export async function transcribeAudio(
  bytes: Uint8Array,
  { timeoutMs = DEFAULT_TIMEOUT_MS }: { timeoutMs?: number } = {},
): Promise<Transcription> {
  const result = await transcribe({
    model: transcriptionModel(),
    audio: bytes,
    abortSignal: AbortSignal.timeout(timeoutMs),
    providerOptions: { openai: { languages: ["pt"] } },
  });
  return { text: result.text, seconds: result.durationInSeconds ?? null };
}
