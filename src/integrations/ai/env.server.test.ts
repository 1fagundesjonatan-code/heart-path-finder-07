import { afterEach, describe, expect, test, vi } from "vitest";
import { getAiEnv, getAnthropicEnv, getOpenAiEnv } from "./env.server";

afterEach(() => vi.unstubAllEnvs());

describe("getAnthropicEnv", () => {
  test("falha sem ANTHROPIC_API_KEY e nomeia a variável", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(() => getAnthropicEnv()).toThrow(/ANTHROPIC_API_KEY/);
  });

  test("rejeita chave curta demais", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "curta");
    expect(() => getAnthropicEnv()).toThrow(/ANTHROPIC_API_KEY/);
  });

  test("aceita chave válida", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "chave-de-teste-00000000000000");
    expect(getAnthropicEnv().ANTHROPIC_API_KEY).toBe("chave-de-teste-00000000000000");
  });
});

describe("getOpenAiEnv", () => {
  test("falha sem OPENAI_API_KEY e nomeia a variável", () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(() => getOpenAiEnv()).toThrow(/OPENAI_API_KEY/);
  });
});

describe("getAiEnv", () => {
  test("aplica os padrões: effort low e limite diário de 50", () => {
    vi.stubEnv("AI_TEXT_EFFORT", "");
    vi.stubEnv("AI_DAILY_MESSAGE_LIMIT", "");
    const env = getAiEnv();
    expect(env.AI_TEXT_EFFORT).toBe("low");
    expect(env.AI_DAILY_MESSAGE_LIMIT).toBe(50);
  });

  test("aceita effort da lista", () => {
    vi.stubEnv("AI_TEXT_EFFORT", "medium");
    expect(getAiEnv().AI_TEXT_EFFORT).toBe("medium");
  });

  test("rejeita effort fora da lista", () => {
    vi.stubEnv("AI_TEXT_EFFORT", "xhigh");
    expect(() => getAiEnv()).toThrow(/AI_TEXT_EFFORT/);
  });

  test("texto não exige nenhuma chave de provedor", () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(() => getAiEnv()).not.toThrow();
  });
});
