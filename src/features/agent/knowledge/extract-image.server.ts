import { generateText } from "ai";
import { VISION_MODEL_ID } from "@/integrations/ai/models";
import { buildTextProviderOptions, textModel } from "@/integrations/ai/text.server";
import { INGEST_MESSAGES, IngestError } from "../domain/knowledge-ingest";
import { IMAGE_EXTRACTION_PROMPT, type ImageMediaType } from "../domain/knowledge-media";

const VISION_TIMEOUT_MS = 90_000;

export type ImageExtraction = { text: string; inputTokens: number; outputTokens: number };

/** OCR e descrição objetiva da imagem, em texto pronto para virar chunks. */
export async function describeImage(
  bytes: Uint8Array,
  mediaType: ImageMediaType,
): Promise<ImageExtraction> {
  const { text, usage, finishReason } = await generateText({
    model: textModel(VISION_MODEL_ID),
    abortSignal: AbortSignal.timeout(VISION_TIMEOUT_MS),
    // OCR não pede raciocínio profundo e a ingestão não é sensível a latência; sem cache (imagem não se repete).
    providerOptions: buildTextProviderOptions("low", { cache: false }),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: IMAGE_EXTRACTION_PROMPT },
          { type: "file", mediaType, data: bytes },
        ],
      },
    ],
  });
  if (finishReason === "content-filter") throw new IngestError(INGEST_MESSAGES.imageRefused);
  return {
    text,
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
  };
}
