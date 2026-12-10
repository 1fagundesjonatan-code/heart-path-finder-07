import type { FinishReason } from "ai";
import { isRefusal } from "./refusal";

export type GenerationOutcome =
  | { kind: "text"; text: string; truncated: boolean }
  | { kind: "refused" }
  /** Sem texto aproveitável (raciocínio consumiu o limite de saída ou o modelo calou). */
  | { kind: "empty"; truncated: boolean };

/**
 * Lê o fim de uma geração. Recusa vence tudo: o texto parcial é descartado. `length` com texto é
 * enviado mesmo cortado (e marcado como `truncated` no uso); `length` sem texto é falha.
 */
export function classifyGeneration(input: {
  finishReason: FinishReason;
  text: string;
}): GenerationOutcome {
  if (isRefusal(input.finishReason)) return { kind: "refused" };
  const truncated = input.finishReason === "length";
  const text = input.text.trim();
  return text ? { kind: "text", text: input.text, truncated } : { kind: "empty", truncated };
}

/** `timeout` quando o abort vem do `AbortSignal.timeout`, direto ou como `cause`. */
export function providerErrorCode(error: unknown): "timeout" | "provider_error" {
  const isTimeout = (value: unknown) => value instanceof Error && value.name === "TimeoutError";
  return isTimeout(error) || (error instanceof Error && isTimeout(error.cause))
    ? "timeout"
    : "provider_error";
}

/**
 * Cause seguro para relançar: `APICallError` carrega `requestBodyValues` e `responseBody` (o
 * prompt e a mensagem do cliente) e o Inngest persiste a cause. Fica só o que ajuda a diagnosticar.
 */
export function toSafeCause(error: unknown): { name: string; statusCode?: number } {
  if (!(error instanceof Error)) return { name: "UnknownError" };
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  return typeof statusCode === "number" ? { name: error.name, statusCode } : { name: error.name };
}

/**
 * Modelo que de fato respondeu. Com `fallbacks: "default"` a Anthropic pode servir a resposta por
 * outro modelo; isso aparece em `providerMetadata.anthropic.iterations` como `fallback_message`
 * com `model` (forma conferida no spike). Sem fallback, vale o `modelId` da resposta.
 */
export function resolveRespondingModel(
  modelId: string,
  providerMetadata: Record<string, unknown> | undefined,
): string {
  const anthropic = providerMetadata?.anthropic;
  const iterations =
    typeof anthropic === "object" && anthropic !== null
      ? (anthropic as { iterations?: unknown }).iterations
      : undefined;
  if (!Array.isArray(iterations)) return modelId;
  const fallback = iterations
    .filter(
      (item): item is { type: string; model: string } =>
        typeof item === "object" &&
        item !== null &&
        (item as { type?: unknown }).type === "fallback_message" &&
        typeof (item as { model?: unknown }).model === "string",
    )
    .at(-1);
  return fallback?.model ?? modelId;
}
