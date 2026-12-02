import { generateText } from "ai";
import { VISION_MODEL_ID } from "@/integrations/ai/models";
import { chatModel } from "@/integrations/ai/provider.server";
import { IMAGE_EXTRACTION_PROMPT, type ImageMediaType } from "../domain/knowledge-media";

const VISION_TIMEOUT_MS = 90_000;

export type ImageExtraction = { text: string; inputTokens: number; outputTokens: number };

/** OCR e descrição objetiva da imagem, em texto pronto para virar chunks. */
export async function describeImage(
  bytes: Uint8Array,
  mediaType: ImageMediaType,
): Promise<ImageExtraction> {
  const { text, usage } = await generateText({
    model: chatModel(VISION_MODEL_ID),
    abortSignal: AbortSignal.timeout(VISION_TIMEOUT_MS),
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
  return {
    text,
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
  };
}
