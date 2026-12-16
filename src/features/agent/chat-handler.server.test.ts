import type { SupabaseClient } from "@supabase/supabase-js";
import type { TextStreamPart, ToolSet } from "ai";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";

const streamTextMock = vi.hoisted(() => vi.fn());
const recordUsageMock = vi.hoisted(() => vi.fn());

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  streamText: streamTextMock,
}));
vi.mock("@/integrations/ai/usage.server", () => ({ recordUsage: recordUsageMock }));
vi.mock("@/integrations/ai/env.server", () => ({
  getAiEnv: () => ({ AI_DAILY_MESSAGE_LIMIT: 50 }),
}));
vi.mock("@/integrations/ai/text.server", () => ({
  textModel: () => "modelo-fake",
  textProviderOptions: () => ({ anthropic: { effort: "low" } }),
  buildCachedInstructions: (stable: string) => [stable],
}));
vi.mock("./knowledge/search.server", () => ({ createSearchKnowledgeTool: () => ({}) }));
vi.mock("./domain/normalize-turns", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./domain/normalize-turns")>();
  return { ...actual, normalizeTurns: vi.fn(actual.normalizeTurns) };
});

import { handleChatRequest } from "./chat-handler.server";
import { normalizeTurns } from "./domain/normalize-turns";
import { REFUSAL_MESSAGE } from "./domain/refusal";

const CONVERSATION_ID = "11111111-1111-4111-8111-111111111111";

type Row = Record<string, unknown>;

/** Cliente Supabase falso: devolve linhas fixas por tabela e registra os upserts de mensagens. */
function fakeSupabase(history: Row[] = []) {
  const savedMessages: Row[] = [];
  const conversation = {
    id: CONVERSATION_ID,
    title: "Conversa",
    agent_version_id: 5,
    simulated_type: null,
  };
  const version = {
    persona: "Persona",
    type_guides: {},
    identity: {},
    knowledge_enabled: false,
    model: "claude-opus-5-5",
    max_output_tokens: 4000,
  };

  function query(table: string) {
    let op = "select";
    const q = {
      select: () => q,
      eq: () => q,
      neq: () => q,
      gte: () => q,
      order: () => q,
      limit: () => q,
      insert: () => ((op = "insert"), q),
      update: () => ((op = "update"), q),
      upsert: (row: Row) => {
        op = "upsert";
        savedMessages.push(row);
        return q;
      },
      maybeSingle: () => q,
      single: () => q,
      then: (resolve: (value: unknown) => unknown) => {
        const byTable: Record<string, unknown> = {
          ai_conversations:
            op === "select" || op === "insert"
              ? { data: conversation, error: null }
              : { error: null },
          ai_agent_versions: { data: version, error: null },
          ai_usage: { count: 0, error: null },
          ai_messages: op === "select" ? { data: history, error: null } : { error: null },
        };
        return Promise.resolve(byTable[table] ?? { data: null, error: null }).then(resolve);
      },
    };
    return q;
  }
  const client = { from: query } as unknown as SupabaseClient<Database>;
  return { client, savedMessages };
}

function request(text = "Oi, tudo bem?") {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    body: JSON.stringify({
      id: CONVERSATION_ID,
      message: { id: "msg-user-1", role: "user", parts: [{ type: "text", text }] },
      config: { agentVersionId: 5, simulatedType: null },
    }),
  });
}

type Usage = {
  inputTokens: number;
  outputTokens: number;
  inputTokenDetails: { cacheReadTokens: number };
};
const usage: Usage = {
  inputTokens: 100,
  outputTokens: 20,
  inputTokenDetails: { cacheReadTokens: 80 },
};

function textParts(finishReason: string, text = "resposta parcial"): TextStreamPart<ToolSet>[] {
  return [
    { type: "start" },
    { type: "start-step", request: {}, warnings: [] },
    { type: "text-start", id: "t1" },
    { type: "text-delta", id: "t1", text },
    { type: "text-end", id: "t1" },
    { type: "finish", finishReason, rawFinishReason: undefined, totalUsage: usage },
  ] as unknown as TextStreamPart<ToolSet>[];
}

type StreamOptions = {
  messages: unknown;
  onEnd: (event: Record<string, unknown>) => void;
  onError: (event: { error: unknown }) => void;
};

/** `streamText` falso: entrega as partes e dispara o `onEnd` quando o handler consome o stream. */
function mockStream(finishReason: string, extra: Record<string, unknown> = {}, text?: string) {
  streamTextMock.mockImplementation((options: StreamOptions) => ({
    stream: new ReadableStream({
      start(controller) {
        for (const part of textParts(finishReason, text)) controller.enqueue(part);
        controller.close();
      },
    }),
    consumeStream: async () =>
      options.onEnd({
        totalUsage: usage,
        finishReason,
        response: { modelId: "claude-opus-5-5" },
        providerMetadata: undefined,
        ...extra,
      }),
  }));
}

beforeEach(() => {
  streamTextMock.mockReset();
  recordUsageMock.mockReset();
  vi.mocked(normalizeTurns).mockClear();
});

describe("handleChatRequest", () => {
  test("recusa chega como chunk error e a resposta parcial não é salva", async () => {
    mockStream("content-filter");
    const { client, savedMessages } = fakeSupabase();

    const response = await handleChatRequest(request(), { supabase: client, userId: "u1" });
    const body = await response.text();

    expect(body).toContain('"type":"error"');
    expect(body).toContain(REFUSAL_MESSAGE);
    expect(savedMessages.map((m) => m.role)).toEqual(["user"]);
  });

  test("resposta normal é salva e não leva chunk de erro", async () => {
    mockStream("stop", {}, "Olá!");
    const { client, savedMessages } = fakeSupabase();

    const body = await (
      await handleChatRequest(request(), { supabase: client, userId: "u1" })
    ).text();

    expect(body).not.toContain('"type":"error"');
    expect(savedMessages.map((m) => m.role)).toEqual(["user", "assistant"]);
  });

  test("histórico com reasoning antigo e começando no agente sai limpo para o modelo", async () => {
    mockStream("stop", {}, "Olá!");
    const { client } = fakeSupabase([
      // order desc: a mais recente primeiro
      { id: "h3", role: "assistant", parts: [{ type: "reasoning", text: "só pensamento" }] },
      { id: "h2", role: "user", parts: [{ type: "text", text: "pergunta antiga" }] },
      {
        id: "h1",
        role: "assistant",
        parts: [
          { type: "reasoning", text: "pensando" },
          { type: "text", text: "resposta antiga" },
        ],
      },
    ]);

    await (await handleChatRequest(request(), { supabase: client, userId: "u1" })).text();

    const messages = streamTextMock.mock.calls[0]![0].messages as {
      role: string;
      content: { type: string }[] | string;
    }[];
    expect(messages[0]?.role).toBe("user");
    expect(messages.at(-1)?.role).toBe("user");
    expect(JSON.stringify(messages)).toContain("pergunta antiga");
    expect(JSON.stringify(messages)).not.toContain("resposta antiga"); // assistente inicial descartado
    expect(JSON.stringify(messages)).not.toContain("reasoning");
    expect(JSON.stringify(messages)).not.toContain("pensando");
  });

  test("normalizeTurns vazio vira erro 500 sem chamar o modelo", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(normalizeTurns).mockReturnValueOnce([]);
    const { client } = fakeSupabase();

    const response = await handleChatRequest(request(), { supabase: client, userId: "u1" });

    expect(response.status).toBe(500);
    expect(streamTextMock).not.toHaveBeenCalled();
  });

  test("uso: recusa grava error/refusal com tokens", async () => {
    mockStream("content-filter");
    const { client } = fakeSupabase();
    await (await handleChatRequest(request(), { supabase: client, userId: "u1" })).text();

    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        error_code: "refusal",
        input_tokens: 100,
        output_tokens: 20,
        cached_input_tokens: 80,
      }),
    );
  });

  test("uso: resposta cortada por limite grava ok com truncated", async () => {
    mockStream("length");
    const { client } = fakeSupabase();
    await (await handleChatRequest(request(), { supabase: client, userId: "u1" })).text();

    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "ok", error_code: "truncated" }),
    );
  });

  test("uso: fallback da Anthropic grava o modelo do fallback", async () => {
    mockStream("stop", {
      providerMetadata: {
        anthropic: { iterations: [{ type: "fallback_message", model: "claude-fallback" }] },
      },
    });
    const { client } = fakeSupabase();
    await (await handleChatRequest(request(), { supabase: client, userId: "u1" })).text();

    expect(recordUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "ok", model: "claude-fallback" }),
    );
  });
});
