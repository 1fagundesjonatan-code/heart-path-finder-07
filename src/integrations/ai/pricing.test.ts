import { describe, expect, test } from "vitest";
import { estimateCostUsd, MODEL_PRICES, type ModelPrice } from "./pricing";

const prices: Record<string, ModelPrice> = { m: { input: 1, output: 4, cachedInput: 0.1 } };

describe("estimateCostUsd", () => {
  test("calcula sem cache", () => {
    const cost = estimateCostUsd(
      "m",
      { inputTokens: 1_000_000, outputTokens: 500_000, cachedInputTokens: 0 },
      prices,
    );
    expect(cost).toBeCloseTo(3);
  });

  test("cobra tokens em cache pelo preço de cache", () => {
    const cost = estimateCostUsd(
      "m",
      { inputTokens: 1_000_000, outputTokens: 0, cachedInputTokens: 600_000 },
      prices,
    );
    expect(cost).toBeCloseTo(0.4 + 0.06);
  });

  test("devolve null para modelo sem preço", () => {
    expect(
      estimateCostUsd("x", { inputTokens: 10, outputTokens: 10, cachedInputTokens: 0 }, prices),
    ).toBeNull();
  });

  test("cache maior que a entrada não gera custo negativo", () => {
    const cost = estimateCostUsd(
      "m",
      { inputTokens: 100, outputTokens: 0, cachedInputTokens: 200 },
      prices,
    );
    expect(cost).toBeGreaterThanOrEqual(0);
  });
});

describe("MODEL_PRICES", () => {
  test("Claude Opus 5.5 custa US$ 4 de entrada, 20 de saída e 0,20 de leitura de cache por 1M", () => {
    expect(MODEL_PRICES["claude-opus-5-5"]).toEqual({ input: 4, output: 20, cachedInput: 0.2 });
  });

  test("estima o custo do Opus 5.5 com leitura de cache", () => {
    const cost = estimateCostUsd("claude-opus-5-5", {
      inputTokens: 12_000,
      outputTokens: 1_000,
      cachedInputTokens: 10_000,
    });
    // 2000 x 4 + 10000 x 0,2 + 1000 x 20, por 1M
    expect(cost).toBeCloseTo((8_000 + 2_000 + 20_000) / 1_000_000);
  });

  test("modelo de fallback sem preço devolve null, nunca zero", () => {
    expect(
      estimateCostUsd("claude-sonnet-5", {
        inputTokens: 10,
        outputTokens: 10,
        cachedInputTokens: 0,
      }),
    ).toBeNull();
  });
});
