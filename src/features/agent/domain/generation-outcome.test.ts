import { describe, expect, test } from "vitest";
import {
  classifyGeneration,
  providerErrorCode,
  resolveRespondingModel,
  toSafeCause,
} from "./generation-outcome";

describe("classifyGeneration", () => {
  test("recusa descarta até o texto parcial", () => {
    expect(classifyGeneration({ finishReason: "content-filter", text: "parcial" })).toEqual({
      kind: "refused",
    });
  });

  test("resposta normal devolve o texto", () => {
    expect(classifyGeneration({ finishReason: "stop", text: "oi" })).toEqual({
      kind: "text",
      text: "oi",
      truncated: false,
    });
  });

  test("length com texto devolve o texto marcado como cortado", () => {
    expect(classifyGeneration({ finishReason: "length", text: "meio" })).toEqual({
      kind: "text",
      text: "meio",
      truncated: true,
    });
  });

  test("length sem texto é vazio e cortado (o raciocínio consumiu o limite)", () => {
    expect(classifyGeneration({ finishReason: "length", text: "" })).toEqual({
      kind: "empty",
      truncated: true,
    });
  });

  test("texto só com espaços é vazio", () => {
    expect(classifyGeneration({ finishReason: "stop", text: "  \n" })).toEqual({
      kind: "empty",
      truncated: false,
    });
  });
});

describe("providerErrorCode", () => {
  test("TimeoutError direto ou na causa vira timeout", () => {
    const timeout = Object.assign(new Error("t"), { name: "TimeoutError" });
    expect(providerErrorCode(timeout)).toBe("timeout");
    expect(providerErrorCode(new Error("falha", { cause: timeout }))).toBe("timeout");
  });

  test("qualquer outro erro é provider_error", () => {
    expect(providerErrorCode(new Error("429"))).toBe("provider_error");
    expect(providerErrorCode("texto")).toBe("provider_error");
    expect(providerErrorCode(null)).toBe("provider_error");
  });
});

describe("toSafeCause", () => {
  test("mantém só name e statusCode, sem corpo da requisição nem da resposta", () => {
    const error = Object.assign(new Error("falhou: texto do cliente"), {
      name: "AI_APICallError",
      statusCode: 529,
      requestBodyValues: { messages: [{ content: "segredo do cliente" }] },
      responseBody: "eco: segredo do cliente",
    });
    const safe = toSafeCause(error);
    expect(safe).toEqual({ name: "AI_APICallError", statusCode: 529 });
    expect(JSON.stringify(safe)).not.toContain("segredo");
  });

  test("erro sem status e valor que não é Error", () => {
    expect(toSafeCause(new TypeError("x"))).toEqual({ name: "TypeError" });
    expect(toSafeCause("texto do cliente")).toEqual({ name: "UnknownError" });
  });
});

describe("resolveRespondingModel", () => {
  test("sem fallback, usa o modelId da resposta", () => {
    const meta = {
      anthropic: { iterations: [{ type: "message", inputTokens: 1, outputTokens: 2 }] },
    };
    expect(resolveRespondingModel("claude-opus-5-5", meta)).toBe("claude-opus-5-5");
  });

  test("com fallback_message, usa o modelo do fallback", () => {
    const meta = {
      anthropic: {
        iterations: [
          { type: "message", inputTokens: 1, outputTokens: 0 },
          { type: "fallback_message", model: "claude-outro", inputTokens: 1, outputTokens: 2 },
        ],
      },
    };
    expect(resolveRespondingModel("claude-opus-5-5", meta)).toBe("claude-outro");
  });

  test.each([undefined, {}, { anthropic: null }, { anthropic: { iterations: null } }])(
    "metadado ausente ou fora do formato (%j) mantém o modelId",
    (meta) => {
      expect(resolveRespondingModel("claude-opus-5-5", meta)).toBe("claude-opus-5-5");
    },
  );
});
