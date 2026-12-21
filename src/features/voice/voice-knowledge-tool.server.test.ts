import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { createSearchKnowledgeTool } from "@/features/agent/knowledge/search.server";
import {
  KNOWLEDGE_SEARCH_TIMEOUT_MS,
  KNOWLEDGE_UNAVAILABLE_RESULT,
  withKnowledgeDeadline,
  type KnowledgeSearchCache,
} from "./voice-knowledge-tool.server";

type Base = ReturnType<typeof createSearchKnowledgeTool>;
type Execute = (query: { query: string }, signal?: AbortSignal) => Promise<unknown>;

const found = { results: [{ title: "Doc", content: "Trecho", similarity: 0.8 }] };

/** Tool base falsa: `run` recebe o abortSignal que a voz repassa por baixo. */
function fakeBase(run: (signal: AbortSignal | undefined) => Promise<unknown>) {
  const base = {
    description: "d",
    inputSchema: {},
    execute: vi.fn((_input: unknown, options: { abortSignal?: AbortSignal }) =>
      run(options.abortSignal),
    ),
  };
  return base as unknown as Base & { execute: ReturnType<typeof vi.fn> };
}

function setup(base: Base, deadlineMs?: number, cache?: KnowledgeSearchCache) {
  const timing = { current: { calls: 0, totalMs: 0 } };
  const wrapped = withKnowledgeDeadline(base, timing, deadlineMs, cache);
  const execute = wrapped.execute as unknown as (
    input: { query: string },
    options: { abortSignal?: AbortSignal; toolCallId: string; messages: never[] },
  ) => Promise<unknown>;
  const call: Execute = (input, abortSignal) =>
    execute(input, { toolCallId: "t1", messages: [], abortSignal });
  return { call, timing };
}

let info: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers();
  info = vi.spyOn(console, "info").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("prazo da busca na base de conhecimento (voz)", () => {
  test("o prazo é de 2500 ms", () => {
    expect(KNOWLEDGE_SEARCH_TIMEOUT_MS).toBe(2_500);
  });

  test("devolve o resultado quando a busca termina antes do prazo", async () => {
    const { call, timing } = setup(fakeBase(async () => found));

    await expect(call({ query: "x" })).resolves.toEqual(found);

    expect(timing.current.calls).toBe(1);
    expect(info).toHaveBeenCalledWith("voz: searchKnowledge", {
      ms: expect.any(Number),
      timedOut: false,
      failed: false,
      aborted: false,
    });
  });

  test("passa do prazo: devolve 'indisponível', não lança e cancela o trabalho por baixo", async () => {
    let received: AbortSignal | undefined;
    const base = fakeBase((signal) => {
      received = signal;
      return new Promise(() => undefined);
    });
    const { call } = setup(base);

    const pending = call({ query: "x" });
    await vi.advanceTimersByTimeAsync(KNOWLEDGE_SEARCH_TIMEOUT_MS);

    await expect(pending).resolves.toBe(KNOWLEDGE_UNAVAILABLE_RESULT);
    expect(received?.aborted).toBe(true);
    expect(info).toHaveBeenCalledWith("voz: searchKnowledge", {
      ms: KNOWLEDGE_SEARCH_TIMEOUT_MS,
      timedOut: true,
      failed: false,
      aborted: false,
    });
  });

  test("não estoura antes do prazo", async () => {
    const base = fakeBase(() => new Promise((resolve) => setTimeout(() => resolve(found), 2_000)));
    const { call } = setup(base);

    const pending = call({ query: "x" });
    await vi.advanceTimersByTimeAsync(2_000);

    await expect(pending).resolves.toEqual(found);
  });

  test("erro da busca vira 'indisponível', sem lançar nem vazar a mensagem no log", async () => {
    const base = fakeBase(async () => {
      throw new Error("segredo da consulta do usuário");
    });
    const { call } = setup(base);

    await expect(call({ query: "x" })).resolves.toBe(KNOWLEDGE_UNAVAILABLE_RESULT);

    expect(info).toHaveBeenCalledWith("voz: searchKnowledge", {
      ms: expect.any(Number),
      timedOut: false,
      failed: true,
      aborted: false,
    });
    expect(JSON.stringify(info.mock.calls)).not.toContain("segredo");
  });

  test("o resultado 'indisponível' orienta a responder sem citar a base e não traz trechos", () => {
    expect(KNOWLEDGE_UNAVAILABLE_RESULT.results).toEqual([]);
    expect(KNOWLEDGE_UNAVAILABLE_RESULT.message).toContain("sem citar a base");
  });

  test("a pessoa falando por cima (abort externo) também cancela a busca", async () => {
    const outer = new AbortController();
    let received: AbortSignal | undefined;
    const base = fakeBase((signal) => {
      received = signal;
      return new Promise((_, reject) =>
        signal?.addEventListener("abort", () => reject(new Error("abortado"))),
      );
    });
    const { call } = setup(base);

    const pending = call({ query: "x" }, outer.signal);
    outer.abort();

    await expect(pending).resolves.toBe(KNOWLEDGE_UNAVAILABLE_RESULT);
    expect(received?.aborted).toBe(true);
    expect(info).toHaveBeenCalledWith("voz: searchKnowledge", {
      ms: expect.any(Number),
      timedOut: false,
      failed: false,
      aborted: true,
    });
  });

  test("conta cada chamada e soma o tempo para as métricas do turno", async () => {
    const { call, timing } = setup(fakeBase(async () => found));

    await call({ query: "a" });
    await call({ query: "b" });

    expect(timing.current.calls).toBe(2);
  });
});

describe("nova tentativa do modelo no mesmo turno (cache da busca)", () => {
  test("a mesma consulta é buscada, contada e cobrada uma vez só", async () => {
    const base = fakeBase(async () => found);
    const cache: KnowledgeSearchCache = new Map();
    const first = setup(base, undefined, cache);
    const retry = setup(base, undefined, cache);

    await expect(first.call({ query: "Medo de errar" })).resolves.toEqual(found);
    await expect(retry.call({ query: "  medo de errar " })).resolves.toEqual(found);

    expect(base.execute).toHaveBeenCalledTimes(1);
    expect(first.timing.current.calls).toBe(1);
    expect(retry.timing.current.calls).toBe(0);
  });

  test("consulta diferente busca de novo", async () => {
    const base = fakeBase(async () => found);
    const cache: KnowledgeSearchCache = new Map();
    const { call } = setup(base, undefined, cache);
    await call({ query: "a" });
    await call({ query: "b" });
    expect(base.execute).toHaveBeenCalledTimes(2);
  });

  test("busca que estourou o prazo não é repetida pela nova tentativa", async () => {
    const base = fakeBase(() => new Promise(() => undefined));
    const cache: KnowledgeSearchCache = new Map();
    const { call } = setup(base, 100, cache);
    const first = call({ query: "x" });
    await vi.advanceTimersByTimeAsync(100);
    await expect(first).resolves.toEqual(KNOWLEDGE_UNAVAILABLE_RESULT);
    await expect(call({ query: "x" })).resolves.toEqual(KNOWLEDGE_UNAVAILABLE_RESULT);
    expect(base.execute).toHaveBeenCalledTimes(1);
  });
});
