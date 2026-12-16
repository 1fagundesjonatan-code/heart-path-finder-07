import type { TextModelId } from "./models";

/** Dólares por 1M de tokens. */
export type ModelPrice = { input: number; output: number; cachedInput: number };

/**
 * Sem preço, o custo é `null` e a UI mostra "custo indisponível", nunca zero (vale para o modelo
 * de fallback da Anthropic, transcrição e embeddings). A escrita de cache é cobrada acima da
 * entrada normal, mas o `ai_usage` não tem coluna de escrita: aqui ela conta como entrada comum.
 */
export const MODEL_PRICES: Partial<Record<TextModelId, ModelPrice>> = {
  "claude-opus-5-5": { input: 4, output: 20, cachedInput: 0.2 },
};

export type TokenCounts = { inputTokens: number; outputTokens: number; cachedInputTokens: number };

export function estimateCostUsd(
  model: string,
  usage: TokenCounts,
  prices: Partial<Record<string, ModelPrice>> = MODEL_PRICES,
): number | null {
  const price = prices[model];
  if (!price) return null;
  const uncachedInput = Math.max(usage.inputTokens - usage.cachedInputTokens, 0);
  return (
    (uncachedInput * price.input +
      usage.cachedInputTokens * price.cachedInput +
      usage.outputTokens * price.output) /
    1_000_000
  );
}
