import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  countActiveCalls,
  createDrain,
  DRAIN_MAX_MS,
  DRAIN_POLL_MS,
  PENDING_SESSION_GRACE_MS,
} from "./drain";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("drenagem no desligamento", () => {
  test("antes do SIGTERM não está drenando", () => {
    const drain = createDrain({ openCalls: () => 0 });
    expect(drain.isDraining()).toBe(false);
  });

  test("sem ligações abertas termina na hora", async () => {
    const drain = createDrain({ openCalls: () => 0 });
    await expect(drain.start()).resolves.toEqual({ remainingCalls: 0, waitedMs: 0 });
    expect(drain.isDraining()).toBe(true);
  });

  test("passa a recusar sessões novas assim que começa, e espera as ligações terminarem sozinhas", async () => {
    let open = 2;
    const drain = createDrain({ openCalls: () => open });
    const result = drain.start();
    expect(drain.isDraining()).toBe(true);

    await vi.advanceTimersByTimeAsync(60_000);
    open = 1;
    await vi.advanceTimersByTimeAsync(30_000);
    open = 0;
    await vi.advanceTimersByTimeAsync(DRAIN_POLL_MS);
    const { remainingCalls, waitedMs } = await result;

    expect(remainingCalls).toBe(0);
    expect(waitedMs).toBeGreaterThanOrEqual(90_000);
    expect(waitedMs).toBeLessThan(DRAIN_MAX_MS);
  });

  test("ligação que não acaba é entregue ao fim do teto de 240 s", async () => {
    const drain = createDrain({ openCalls: () => 3 });
    const result = drain.start();
    await vi.advanceTimersByTimeAsync(DRAIN_MAX_MS + DRAIN_POLL_MS);
    const { remainingCalls, waitedMs } = await result;
    expect(remainingCalls).toBe(3);
    expect(waitedMs).toBeGreaterThanOrEqual(DRAIN_MAX_MS);
    expect(waitedMs).toBeLessThanOrEqual(DRAIN_MAX_MS + DRAIN_POLL_MS);
  });

  test("o teto é de 240 s, abaixo dos 300 s do Render", () => {
    expect(DRAIN_MAX_MS).toBe(240_000);
  });

  test("chamar start de novo reaproveita a mesma espera", async () => {
    const openCalls = vi.fn(() => 0);
    const drain = createDrain({ openCalls });
    const first = drain.start();
    const second = drain.start();
    expect(second).toBe(first);
    await first;
  });
});

describe("contagem de ligações ativas", () => {
  const now = 1_000_000;
  const count = (overrides: Partial<Parameters<typeof countActiveCalls>[0]> = {}) =>
    countActiveCalls({
      boundConversationIds: [],
      connectedConversationIds: [],
      pendingCreatedAts: [],
      now,
      ...overrides,
    });

  test("sem nada aberto é zero", () => {
    expect(count()).toBe(0);
  });

  test("conta as ligações vinculadas (openCount do rastreador)", () => {
    expect(count({ boundConversationIds: ["a", "b"] })).toBe(2);
  });

  test("a mesma ligação vinculada e conectada conta uma vez", () => {
    expect(count({ boundConversationIds: ["a"], connectedConversationIds: ["a"] })).toBe(1);
  });

  test("conexão do ElevenLabs sem /bind (ou com /bind 404) conta como ligação aberta", () => {
    expect(count({ connectedConversationIds: ["sem-bind"] })).toBe(1);
  });

  test("sessão criada há pouco conta como ligação a caminho", () => {
    expect(count({ pendingCreatedAts: [now - 1_000] })).toBe(1);
  });

  test("sessão pendente passada a graça de 30 s deixa de contar", () => {
    expect(PENDING_SESSION_GRACE_MS).toBe(30_000);
    expect(count({ pendingCreatedAts: [now - PENDING_SESSION_GRACE_MS + 1] })).toBe(1);
    expect(count({ pendingCreatedAts: [now - PENDING_SESSION_GRACE_MS] })).toBe(0);
    expect(count({ pendingCreatedAts: [now - 10 * 60_000] })).toBe(0);
  });

  test("soma abertas, conectadas sem bind e a caminho", () => {
    expect(
      count({
        boundConversationIds: ["a"],
        connectedConversationIds: ["a", "b"],
        pendingCreatedAts: [now - 5_000, now - 60_000],
      }),
    ).toBe(3);
  });

  test("a graça pode ser trocada", () => {
    expect(count({ pendingCreatedAts: [now - 5_000], graceMs: 1_000 })).toBe(0);
  });
});
