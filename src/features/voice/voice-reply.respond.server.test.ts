import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { FILLER_PHRASES, RECOVERY_PHRASE } from "./domain/turn-guard";
import type { TurnMetrics } from "./domain/voice-call-records";

type StreamArgs = { onError?: (event: { error: unknown }) => void; abortSignal?: AbortSignal };
const streamText = vi.hoisted(() => vi.fn());

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  streamText,
}));
vi.mock("@/integrations/ai/text.server", () => ({
  voiceTextModel: () => ({}),
  buildCachedInstructions: () => [],
  buildTextProviderOptions: () => ({}),
}));

const { createVoiceResponder } = await import("./voice-reply.server");

const version = {
  id: 7,
  persona: "p",
  type_guides: {},
  identity: {},
  knowledge_enabled: false,
};
const admin = {
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: version, error: null }) }) }),
  }),
} as unknown as SupabaseClient<Database>;

/** streamText falso: o textStream emite os pedaços (com atraso) ou, se `error`, só avisa o onError e termina vazio. */
function fakeStream(plan: { chunks?: { text: string; afterMs?: number }[]; error?: Error }) {
  return (args: StreamArgs) => ({
    textStream: (async function* () {
      if (plan.error) {
        args.onError?.({ error: plan.error });
        return;
      }
      for (const chunk of plan.chunks ?? []) {
        if (chunk.afterMs) await new Promise((r) => setTimeout(r, chunk.afterMs));
        yield chunk.text;
      }
    })(),
  });
}

function input(signal = new AbortController().signal) {
  const turns: TurnMetrics[] = [];
  return {
    turns,
    value: {
      caller: { key: "5511999990000", firstName: "Ana" },
      enneagramType: null,
      isReturning: false,
      turns: [{ role: "user" as const, content: "oi" }],
      signal,
      hooks: { onVersion: () => undefined, onTurn: (m: TurnMetrics) => void turns.push(m) },
    },
  };
}

async function collect(stream: AsyncIterable<string>) {
  const out: string[] = [];
  for await (const text of stream) out.push(text);
  return out;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  streamText.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("respond com a guarda anti-silêncio", () => {
  test("erro do provedor que o textStream engoliria vira recuperação falada, com errorCode", async () => {
    streamText.mockImplementation(fakeStream({ error: new Error("overloaded") }));
    const { value, turns } = input();
    const spoken = collect(createVoiceResponder(admin)(value));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await spoken).toEqual([RECOVERY_PHRASE]);
    expect(streamText).toHaveBeenCalledTimes(2);
    expect(turns[0]).toMatchObject({
      errorCode: "Error",
      retried: true,
      recovered: "model_error",
      filler: false,
    });
    expect(turns[0]?.firstTextMs).toBeNull();
    expect(console.error).toHaveBeenCalledWith(
      "voz: falha do modelo no turno",
      expect.objectContaining({ attempt: 1, errorCode: "Error" }),
    );
  });

  test("modelo lento: espera falada, depois o texto real, e o firstTextMs é o do modelo", async () => {
    streamText.mockImplementation(fakeStream({ chunks: [{ text: "Oi, Ana.", afterMs: 5_000 }] }));
    const { value, turns } = input();
    const spoken = collect(createVoiceResponder(admin)(value));
    await vi.advanceTimersByTimeAsync(6_000);
    const out = await spoken;
    expect(out).toHaveLength(2);
    expect(FILLER_PHRASES).toContain(out[0]);
    expect(out[1]).toBe("Oi, Ana.");
    expect(turns[0]).toMatchObject({
      errorCode: null,
      filler: true,
      retried: false,
      recovered: null,
    });
    expect(turns[0]?.firstTextMs).toBeGreaterThanOrEqual(5_000);
  });

  test("modelo rápido: sem espera e sem errorCode", async () => {
    streamText.mockImplementation(fakeStream({ chunks: [{ text: "Oi." }] }));
    const { value, turns } = input();
    expect(await collect(createVoiceResponder(admin)(value))).toEqual(["Oi."]);
    expect(turns[0]?.errorCode).toBeNull();
  });

  test("D-02: erro 4xx não repete a chamada e o Guia fala a recuperação em vez de ficar mudo", async () => {
    const unauthorized = Object.assign(new Error("invalid x-api-key"), { statusCode: 401 });
    streamText.mockImplementation(fakeStream({ error: unauthorized }));
    const { value, turns } = input();
    expect(await collect(createVoiceResponder(admin)(value))).toEqual([RECOVERY_PHRASE]);
    expect(streamText).toHaveBeenCalledTimes(1);
    expect(turns[0]).toMatchObject({
      errorCode: "Error",
      retried: false,
      recovered: "model_error",
    });
  });

  test("D-02: sobrecarga 529 tenta de novo e a segunda chamada fala", async () => {
    const overloaded = Object.assign(new Error("overloaded"), { statusCode: 529 });
    streamText
      .mockImplementationOnce(fakeStream({ error: overloaded }))
      .mockImplementationOnce(fakeStream({ chunks: [{ text: "Voltei." }] }));
    const { value, turns } = input();
    const spoken = collect(createVoiceResponder(admin)(value));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await spoken).toEqual(["Voltei."]);
    expect(turns[0]).toMatchObject({ errorCode: null, retried: true, recovered: null });
  });

  test("D-02: exceção lançada no meio do stream, antes de qualquer texto, também vira recuperação", async () => {
    streamText.mockImplementation(() => ({
      textStream: (async function* () {
        yield* [] as string[];
        throw new TypeError("fetch failed");
      })(),
    }));
    const { value } = input();
    const spoken = collect(createVoiceResponder(admin)(value));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await spoken).toEqual([RECOVERY_PHRASE]);
  });

  test("chamada do modelo usa maxRetries 0 (as novas tentativas são da guarda)", async () => {
    streamText.mockImplementation(fakeStream({ chunks: [{ text: "Oi." }] }));
    await collect(createVoiceResponder(admin)(input().value));
    expect(streamText.mock.calls[0]?.[0]).toMatchObject({ maxRetries: 0 });
  });
});
