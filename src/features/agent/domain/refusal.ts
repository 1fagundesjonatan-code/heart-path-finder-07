import type { FinishReason, UIMessageChunk } from "ai";

/** Recusa do modelo: o provider mapeia `stop_reason: "refusal"` da Anthropic para `content-filter`. */
export function isRefusal(finishReason: FinishReason | undefined): boolean {
  return finishReason === "content-filter";
}

export const REFUSAL_MESSAGE =
  "O agente não pôde responder a essa mensagem. Reformule ou tente de novo.";

/**
 * Antes do `finish` de uma recusa, injeta um chunk `error`: o `useChat` vai a `status: "error"`
 * e mostra o alerta com "Tentar de novo", em vez de terminar sem resposta nem aviso.
 */
export function surfaceRefusalAsError(
  stream: ReadableStream<UIMessageChunk>,
): ReadableStream<UIMessageChunk> {
  return stream.pipeThrough(
    new TransformStream<UIMessageChunk, UIMessageChunk>({
      transform(chunk, controller) {
        if (chunk.type === "finish" && isRefusal(chunk.finishReason)) {
          controller.enqueue({ type: "error", errorText: REFUSAL_MESSAGE });
        }
        controller.enqueue(chunk);
      },
    }),
  );
}
