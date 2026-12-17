import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";

const generateTextMock = vi.hoisted(() => vi.fn());
const recordUsageMock = vi.hoisted(() => vi.fn());
const markSafetyMock = vi.hoisted(() => vi.fn(async () => undefined));
const recordSafetyMock = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateText: generateTextMock,
}));
vi.mock("@/integrations/ai/usage.server", () => ({ recordUsage: recordUsageMock }));
vi.mock("@/integrations/ai/text.server", () => ({
  textModel: () => "modelo-fake",
  textProviderOptions: () => ({ anthropic: { effort: "low" } }),
  buildCachedInstructions: (stable: string, variable?: string) => [stable, variable],
}));
vi.mock("../safety-events.server", () => ({
  markWhatsappConversationSafety: markSafetyMock,
  recordSafetyTrigger: recordSafetyMock,
}));
vi.mock("@/integrations/supabase/admin-client.server", () => ({
  createServiceRoleClient: () => ({}),
}));
vi.mock("../knowledge/search.server", () => ({ createSearchKnowledgeTool: () => ({}) }));

import { createReplyGenerator, recordWhatsappCrisis } from "./generate-reply.server";

type VersionRow = {
  id: number;
  persona: string;
  type_guides: unknown;
  identity: unknown;
  knowledge_enabled: boolean;
  model: string;
  max_output_tokens: number;
};

const activeVersion: VersionRow = {
  id: 7,
  persona: "Persona",
  type_guides: {},
  identity: {},
  knowledge_enabled: false,
  model: "claude-opus-5-5",
  max_output_tokens: 4000,
};

function fakeAdmin(version: VersionRow | null, flaggedAt: string | null = null) {
  const rowsByTable: Record<string, unknown> = {
    ai_agent_versions: version,
    whatsapp_conversations: { safety_flagged_at: flaggedAt },
  };
  return {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: rowsByTable[table] ?? null, error: null }),
        then: (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ count: 0, error: null }).then(resolve),
      };
      return query;
    },
  } as unknown as SupabaseClient<Database>;
}

function generation(over: Record<string, unknown> = {}) {
  return {
    text: "Olá!",
    finishReason: "stop",
    response: { modelId: "claude-opus-5-5" },
    totalUsage: {
      inputTokens: 1000,
      outputTokens: 80,
      inputTokenDetails: { cacheReadTokens: 900 },
    },
    ...over,
  };
}

const input = {
  conversationId: "c1",
  turns: [{ role: "user" as const, content: "oi" }],
  lead: { id: "l1", stage: "new" as const },
};

beforeEach(() => {
  generateTextMock.mockReset();
  recordUsageMock.mockReset();
  markSafetyMock.mockClear();
  recordSafetyMock.mockClear();
});

describe("createReplyGenerator", () => {
  test("resposta normal devolve o texto e grava uso com tokens e cache", async () => {
    generateTextMock.mockResolvedValue(generation());
    const result = await createReplyGenerator(fakeAdmin(activeVersion))(input);

    expect(result).toEqual({ kind: "text", text: "Olá!" });
    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "ok",
        model: "claude-opus-5-5",
        input_tokens: 1000,
        output_tokens: 80,
        cached_input_tokens: 900,
        whatsapp_conversation_id: "c1",
      }),
    );
    expect(recordUsageMock.mock.calls[0]![0]).not.toHaveProperty("error_code");
  });

  test("grava o modelo que de fato respondeu (fallback da Anthropic)", async () => {
    generateTextMock.mockResolvedValue(generation({ response: { modelId: "claude-fallback" } }));
    await createReplyGenerator(fakeAdmin(activeVersion))(input);
    expect(recordUsageMock.mock.calls[0]![0].model).toBe("claude-fallback");
  });

  test("recusa vira refused e grava uso como erro refusal, com tokens", async () => {
    generateTextMock.mockResolvedValue(generation({ finishReason: "content-filter", text: "pa" }));
    const result = await createReplyGenerator(fakeAdmin(activeVersion))(input);

    expect(result).toEqual({ kind: "refused" });
    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "error", error_code: "refusal", input_tokens: 1000 }),
    );
  });

  test("texto cortado por limite é enviado e marcado como truncated", async () => {
    generateTextMock.mockResolvedValue(generation({ finishReason: "length", text: "meio" }));
    const result = await createReplyGenerator(fakeAdmin(activeVersion))(input);

    expect(result).toEqual({ kind: "text", text: "meio" });
    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "ok", error_code: "truncated" }),
    );
  });

  test("texto vazio com length é terminal (no_response, sem lançar) e grava truncated", async () => {
    generateTextMock.mockResolvedValue(generation({ finishReason: "length", text: "" }));
    const result = await createReplyGenerator(fakeAdmin(activeVersion))(input);

    expect(result).toEqual({ kind: "no_response" });
    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "error", error_code: "truncated", output_tokens: 80 }),
    );
  });

  test("texto vazio sem length ainda lança, para o Inngest tentar de novo", async () => {
    generateTextMock.mockResolvedValue(generation({ finishReason: "stop", text: "" }));
    await expect(createReplyGenerator(fakeAdmin(activeVersion))(input)).rejects.toThrow(/vazia/);
    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "error", error_code: "empty" }),
    );
  });

  test("a cause relançada não carrega o corpo da requisição nem da resposta", async () => {
    const apiError = Object.assign(new Error("falhou"), {
      name: "AI_APICallError",
      statusCode: 529,
      requestBodyValues: { messages: [{ content: "mensagem privada do cliente" }] },
      responseBody: "eco: mensagem privada do cliente",
    });
    generateTextMock.mockImplementation(async () => {
      throw apiError;
    });

    const failure = await createReplyGenerator(fakeAdmin(activeVersion))(input).then(
      () => null,
      (error: Error) => error,
    );
    expect(failure?.cause).toEqual({ name: "AI_APICallError", statusCode: 529 });
    expect(JSON.stringify(failure?.cause)).not.toContain("privada");
  });

  test("fallback_message em providerMetadata grava o modelo do fallback", async () => {
    generateTextMock.mockResolvedValue(
      generation({
        providerMetadata: {
          anthropic: {
            iterations: [{ type: "fallback_message", model: "claude-fallback", inputTokens: 5 }],
          },
        },
      }),
    );
    await createReplyGenerator(fakeAdmin(activeVersion))(input);
    expect(recordUsageMock.mock.calls[0]![0].model).toBe("claude-fallback");
  });

  test("timeout grava error_code timeout e relança com a causa reduzida", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const timeout = Object.assign(new Error("tempo"), { name: "TimeoutError" });
    generateTextMock.mockImplementation(async () => {
      throw timeout;
    });

    await expect(createReplyGenerator(fakeAdmin(activeVersion))(input)).rejects.toMatchObject({
      cause: { name: "TimeoutError" },
    });
    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "error", error_code: "timeout" }),
    );
  });

  test("outro erro do provedor grava provider_error", async () => {
    generateTextMock.mockImplementation(async () => {
      throw new Error("529");
    });
    await expect(createReplyGenerator(fakeAdmin(activeVersion))(input)).rejects.toThrow();
    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ error_code: "provider_error" }),
    );
  });

  test("modelo gpt na versão ativa lança sem chamar o provedor", async () => {
    const admin = fakeAdmin({ ...activeVersion, model: "gpt-5.4-mini" });
    await expect(createReplyGenerator(admin)(input)).rejects.toThrow(/Modelo/);
    expect(generateTextMock).not.toHaveBeenCalled();
  });

  test("sem versão ativa devolve no_active_version sem chamar o provedor", async () => {
    const result = await createReplyGenerator(fakeAdmin(null))(input);
    expect(result).toEqual({ kind: "no_active_version" });
    expect(generateTextMock).not.toHaveBeenCalled();
  });

  test("não envia temperature, topP nem toolChoice ao modelo", async () => {
    generateTextMock.mockResolvedValue(generation());
    await createReplyGenerator(fakeAdmin(activeVersion))(input);
    const call = generateTextMock.mock.calls[0]![0];
    for (const key of ["temperature", "topP", "topK", "toolChoice"]) {
      expect(call).not.toHaveProperty(key);
    }
    expect(call.maxOutputTokens).toBe(4000);
  });

  test("roteiro do lead vai num bloco separado depois do estável", async () => {
    generateTextMock.mockResolvedValue(generation());
    const leadTools = vi.fn(async () => ({ tools: {}, instructions: "ROTEIRO DO LEAD" }));
    await createReplyGenerator(fakeAdmin(activeVersion), leadTools)(input);
    const [stable, variable] = generateTextMock.mock.calls[0]![0].instructions;
    expect(variable).toBe("ROTEIRO DO LEAD");
    expect(stable).not.toContain("ROTEIRO DO LEAD");
  });

  test("conversa marcada: prompt sem Eneagrama, com bloco de cuidado, e sem roteiro nem ferramentas do lead", async () => {
    generateTextMock.mockResolvedValue(generation());
    const leadTools = vi.fn(async () => ({ tools: {}, instructions: "ROTEIRO DO LEAD" }));
    const version = { ...activeVersion, type_guides: { "9": "GUIA_9" } };
    await createReplyGenerator(fakeAdmin(version, "2026-12-15T10:00:00Z"), leadTools)(input);

    const call = generateTextMock.mock.calls[0]![0];
    const [stable, variable] = call.instructions;
    expect(leadTools).not.toHaveBeenCalled();
    expect(call.tools).toBeUndefined();
    expect(variable).toContain("MODO DE CUIDADO");
    expect(variable).not.toContain("ROTEIRO DO LEAD");
    expect(stable).toContain("Não presuma o tipo");
  });

  test("conversa não marcada: sem bloco de cuidado", async () => {
    generateTextMock.mockResolvedValue(generation());
    await createReplyGenerator(fakeAdmin(activeVersion))(input);
    const [, variable] = generateTextMock.mock.calls[0]![0].instructions;
    expect(variable).not.toContain("MODO DE CUIDADO");
  });
});

describe("recordWhatsappCrisis", () => {
  test("marca a conversa, conta o acionamento anônimo e registra o uso de crise", async () => {
    await recordWhatsappCrisis("c1");
    expect(markSafetyMock).toHaveBeenCalledWith(expect.anything(), "c1");
    expect(recordSafetyMock).toHaveBeenCalledWith("whatsapp", "user_text");
    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ crisis_detected: true, whatsapp_conversation_id: "c1" }),
    );
  });
});
