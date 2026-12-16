import { describe, expect, test } from "vitest";
import { buildCachedInstructions, buildTextProviderOptions } from "./text.server";

describe("buildTextProviderOptions", () => {
  test("traz effort, fallbacks default e cache de topo", () => {
    expect(buildTextProviderOptions("low")).toEqual({
      anthropic: { effort: "low", fallbacks: "default", cacheControl: { type: "ephemeral" } },
    });
  });

  test("repassa o effort pedido", () => {
    expect(buildTextProviderOptions("high").anthropic.effort).toBe("high");
  });

  test("sem cache, omite cacheControl", () => {
    expect(buildTextProviderOptions("low", { cache: false }).anthropic).not.toHaveProperty(
      "cacheControl",
    );
  });

  test.each(["thinking", "temperature", "topP", "topK", "toolChoice", "budgetTokens"])(
    "nunca define %s (o Opus 5.5 responde 400)",
    (key) => {
      const { anthropic } = buildTextProviderOptions("medium");
      expect(anthropic).not.toHaveProperty(key);
    },
  );
});

describe("buildCachedInstructions", () => {
  test("bloco estável primeiro, com ponto de cache explícito", () => {
    const [stable] = buildCachedInstructions("persona", "etapa do lead");
    expect(stable).toEqual({
      role: "system",
      content: "persona",
      providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
    });
  });

  test("bloco variável vem depois e sem ponto de cache", () => {
    const messages = buildCachedInstructions("persona", "etapa do lead");
    expect(messages).toHaveLength(2);
    expect(messages[1]).toEqual({ role: "system", content: "etapa do lead" });
  });

  test("sem bloco variável (ou só espaços), devolve só o estável", () => {
    expect(buildCachedInstructions("persona")).toHaveLength(1);
    expect(buildCachedInstructions("persona", "   ")).toHaveLength(1);
  });
});
