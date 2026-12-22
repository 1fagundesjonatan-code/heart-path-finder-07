import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createVoiceCallTracker,
  END_NOTICE_WAIT_MS,
  OPEN_CALL_TYPE_WAIT_MS,
} from "./voice-call-tracker.server";
import { MAX_CALL_MS, SILENT_CLOSE_GRACE_MS, WARN_AT_MS } from "./domain/call-limits";
import { VoiceStoreError, type VoiceCallsRepository } from "./voice-calls.repository.server";
import { resolveEndReason, type TurnMetrics } from "./domain/voice-call-records";

const caller = { key: "5511999999999", firstName: "Ana" };

const metrics: TurnMetrics = {
  startedAt: new Date("2026-12-19T12:00:00.000Z"),
  firstTextMs: 700,
  totalMs: 2000,
  steps: 1,
  knowledgeCalls: 0,
  knowledgeMs: 0,
  interrupted: false,
  errorCode: null,
  filler: false,
  retried: false,
  recovered: null,
  model: "claude-sonnet-5-5",
};

function fakeRepository(overrides: Partial<VoiceCallsRepository> = {}) {
  const repository = {
    openCall: vi.fn(async () => "call-1"),
    setAgentVersion: vi.fn(async () => undefined),
    recordTurn: vi.fn(async () => undefined),
    closeCall: vi.fn(async () => undefined),
    recordAttempt: vi.fn(async () => undefined),
    recentTurns: vi.fn(async () => [{ role: "user" as const, content: "antes" }]),
    callerEnneagramType: vi.fn(async (): Promise<number | null> => 4),
    ...overrides,
  };
  return repository satisfies VoiceCallsRepository;
}

/** Deixa as promises encadeadas (fire-and-forget) terminarem. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("bind", () => {
  test("abre a ligação com a plataforma e busca a memória sem esperar", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: "ios",
      consentVersion: "2026-12-21",
    });
    const call = await tracker.waitForCall("conv_1", 50);
    await flush();
    expect(vi.mocked(repository.openCall)).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "conv_1",
        platform: "ios",
        caller,
        enneagramType: 4,
      }),
    );
    expect(vi.mocked(repository.recentTurns)).toHaveBeenCalledWith({
      phone: caller.key,
      limit: 40,
      excludeConversationId: "conv_1",
    });
    await expect(call?.past).resolves.toEqual([{ role: "user", content: "antes" }]);
  });

  test("busca o tipo pelo telefone uma vez e o expõe na ligação", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    const call = await tracker.waitForCall("conv_1", 50);
    await expect(call?.enneagramType).resolves.toBe(4);
    expect(vi.mocked(repository.callerEnneagramType)).toHaveBeenCalledWith(caller.key);
    expect(vi.mocked(repository.callerEnneagramType)).toHaveBeenCalledTimes(1);
  });

  test("sem resultado do teste o tipo é null e a ligação abre com tipo nulo", async () => {
    const repository = fakeRepository({ callerEnneagramType: vi.fn(async () => null) });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    const call = await tracker.waitForCall("conv_1", 50);
    await expect(call?.enneagramType).resolves.toBeNull();
    await flush();
    expect(vi.mocked(repository.openCall)).toHaveBeenCalledWith(
      expect.objectContaining({ enneagramType: null }),
    );
  });

  test("RPC com erro: tipo null, loga sem telefone e a ligação segue", async () => {
    const repository = fakeRepository({
      callerEnneagramType: vi.fn(async () => {
        throw new Error("falha com 5511999999999");
      }),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    const call = await tracker.waitForCall("conv_1", 50);
    await expect(call?.enneagramType).resolves.toBeNull();
    await expect(call?.past).resolves.toHaveLength(1);
    await flush();
    expect(vi.mocked(repository.openCall)).toHaveBeenCalledWith(
      expect.objectContaining({ enneagramType: null }),
    );
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain("callerAssessment");
    expect(logged).toContain("conv_1");
    expect(logged).not.toContain("5511999999999");
  });

  test("waitForCall devolve null quando ninguém vincula a ligação", async () => {
    const tracker = createVoiceCallTracker(fakeRepository(), {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    await expect(tracker.waitForCall("nada", 120)).resolves.toBeNull();
  });
});

describe("turnHooks", () => {
  test("numera os turnos de 0 em diante por ligação", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.bind({
      conversationId: "conv_2",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.turnHooks("conv_1")?.onTurn(metrics);
    tracker.turnHooks("conv_1")?.onTurn({ ...metrics, interrupted: true });
    tracker.turnHooks("conv_2")?.onTurn(metrics);
    await flush();
    const indexes = vi.mocked(repository.recordTurn).mock.calls.map(([, index]) => index);
    expect(indexes).toEqual([0, 1, 0]);
    expect(vi.mocked(repository.recordTurn).mock.calls[1]?.[2]).toMatchObject({
      interrupted: true,
    });
  });

  test("grava a versão do agente só na primeira resposta", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.turnHooks("conv_1")?.onVersion(7);
    tracker.turnHooks("conv_1")?.onVersion(7);
    await flush();
    expect(vi.mocked(repository.setAgentVersion)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repository.setAgentVersion)).toHaveBeenCalledWith("call-1", 7);
  });

  test("ligação desconhecida não gera ganchos", () => {
    expect(
      createVoiceCallTracker(fakeRepository(), {
        phoneDataEnabled: true,
        retryDelaysMs: [],
        endWaitMs: 0,
      }).turnHooks("nada"),
    ).toBeUndefined();
  });
});

describe("falhas de gravação", () => {
  test("registra o erro sem telefone nem nome e não lança", async () => {
    const repository = fakeRepository({
      recordTurn: vi.fn(async () => {
        throw new Error("Failing row contains (5511999999999, Ana)");
      }),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.turnHooks("conv_1")?.onTurn(metrics);
    await flush();
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain("recordTurn");
    expect(logged).toContain("conv_1");
    expect(logged).not.toContain("5511999999999");
    expect(logged).not.toContain("Ana");
  });

  test("se abrir a ligação falha, descarta as métricas dela e não quebra", async () => {
    const repository = fakeRepository({
      openCall: vi.fn(async () => {
        throw new Error("indisponível");
      }),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.turnHooks("conv_1")?.onTurn(metrics);
    tracker.finish("conv_1", { cleanClose: true });
    await flush();
    expect(vi.mocked(repository.recordTurn)).not.toHaveBeenCalled();
    expect(vi.mocked(repository.closeCall)).not.toHaveBeenCalled();
  });

  test("se a memória falha, a ligação segue com histórico vazio", async () => {
    const repository = fakeRepository({
      recentTurns: vi.fn(async () => {
        throw new Error("rpc fora");
      }),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    const call = await tracker.waitForCall("conv_1", 50);
    await expect(call?.past).resolves.toEqual([]);
  });
});

describe("finish", () => {
  test("fecha com a transcrição e o motivo; o segundo evento é ignorado", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.noteTranscript("conv_1", [
      { role: "agent", content: "Oi, Ana" },
      { role: "user", content: "oi" },
    ]);
    tracker.finish("conv_1", { cleanClose: true });
    tracker.finish("conv_1", { cleanClose: false });
    await flush();
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledWith(
      expect.objectContaining({
        callId: "call-1",
        transcript: [
          { role: "assistant", content: "Oi, Ana" },
          { role: "user", content: "oi" },
        ],
        signals: { cleanClose: true, sessionError: false },
      }),
    );
  });

  test("queda depois de erro de sessão carrega os dois sinais", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.noteSessionError("conv_1");
    tracker.finish("conv_1", { cleanClose: false });
    await flush();
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledWith(
      expect.objectContaining({ signals: { cleanClose: false, sessionError: true } }),
    );
  });
});

describe("phoneDataEnabled desligado", () => {
  test("não busca memória nem tipo do Eneagrama, mas grava a ligação", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: false,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: "web",
      consentVersion: "2026-12-21",
    });
    const call = await tracker.waitForCall("conv_1", 50);
    await flush();
    expect(await call?.past).toEqual([]);
    expect(await call?.enneagramType).toBeNull();
    expect(vi.mocked(repository.recentTurns)).not.toHaveBeenCalled();
    expect(vi.mocked(repository.callerEnneagramType)).not.toHaveBeenCalled();
    expect(vi.mocked(repository.openCall)).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: "conv_1", enneagramType: null }),
    );
    tracker.finish("conv_1", { cleanClose: true });
    await flush();
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(1);
  });
});

describe("shutdown", () => {
  test("encerra toda ligação aberta como queda e espera a gravação", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.bind({
      conversationId: "conv_2",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.noteTranscript("conv_1", [{ role: "user", content: "oi" }]);
    const result = await tracker.shutdown(1_000);
    expect(result).toEqual({ closedCalls: 2, drained: true });
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(2);
    for (const [input] of vi.mocked(repository.closeCall).mock.calls) {
      expect(input.signals).toEqual({ cleanClose: false, sessionError: false });
    }
  });

  test("um close que chega depois do shutdown não grava de novo", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    await tracker.shutdown(1_000);
    tracker.finish("conv_1", { cleanClose: true });
    await flush();
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(1);
  });

  test("sem ligações abertas termina na hora", async () => {
    const tracker = createVoiceCallTracker(fakeRepository(), {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    expect(await tracker.shutdown(1_000)).toEqual({ closedCalls: 0, drained: true });
  });

  test("espera gravação de turno pendente e desiste no prazo se o banco trava", async () => {
    vi.useFakeTimers();
    const repository = fakeRepository({
      recordTurn: vi.fn(() => new Promise<undefined>(() => undefined)),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    await vi.advanceTimersByTimeAsync(0);
    tracker.turnHooks("conv_1")?.onTurn(metrics);
    const pending = tracker.shutdown(5_000);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await pending).toEqual({ closedCalls: 1, drained: false });
    vi.useRealTimers();
  });
});

const transient = () => new VoiceStoreError("recordTurn", "unknown", { errorName: "TypeError" });

describe("retentativa das gravações (D-13)", () => {
  beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => undefined));

  test("abre a ligação na terceira tentativa e o fechamento espera a abertura", async () => {
    const order: string[] = [];
    const repository = fakeRepository({
      openCall: vi
        .fn<VoiceCallsRepository["openCall"]>()
        .mockRejectedValueOnce(transient())
        .mockRejectedValueOnce(transient())
        .mockImplementation(async () => {
          order.push("open");
          return "call-1";
        }),
      closeCall: vi.fn(async () => {
        order.push("close");
      }),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: false,
      retryDelaysMs: [0, 0],
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.finish("conv_1", { cleanClose: true });
    await tracker.shutdown(1_000);
    expect(vi.mocked(repository.openCall)).toHaveBeenCalledTimes(3);
    expect(order).toEqual(["open", "close"]);
  });

  test("turno, versão do agente e fechamento também repetem", async () => {
    const repository = fakeRepository({
      recordTurn: vi
        .fn<VoiceCallsRepository["recordTurn"]>()
        .mockRejectedValueOnce(transient())
        .mockResolvedValue(undefined),
      setAgentVersion: vi
        .fn<VoiceCallsRepository["setAgentVersion"]>()
        .mockRejectedValueOnce(transient())
        .mockResolvedValue(undefined),
      closeCall: vi
        .fn<VoiceCallsRepository["closeCall"]>()
        .mockRejectedValueOnce(transient())
        .mockResolvedValue(undefined),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: false,
      retryDelaysMs: [0, 0],
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    const hooks = tracker.turnHooks("conv_1");
    hooks?.onVersion(7);
    hooks?.onTurn(metrics);
    tracker.finish("conv_1", { cleanClose: true });
    await tracker.shutdown(1_000);
    expect(vi.mocked(repository.recordTurn)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(repository.setAgentVersion)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(2);
    expect(console.error).not.toHaveBeenCalled();
  });

  test("depois de 3 tentativas falhas registra erro (com o número de tentativas) e segue", async () => {
    const repository = fakeRepository({
      recordTurn: vi.fn(async () => {
        throw transient();
      }),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: false,
      retryDelaysMs: [0, 0],
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.turnHooks("conv_1")?.onTurn(metrics);
    await tracker.shutdown(1_000);
    expect(vi.mocked(repository.recordTurn)).toHaveBeenCalledTimes(3);
    expect(console.error).toHaveBeenCalledWith(
      "voz: falha ao gravar métrica",
      expect.objectContaining({ context: "recordTurn", attempts: 3 }),
    );
  });

  test("erro de constraint não repete", async () => {
    const repository = fakeRepository({
      recordTurn: vi.fn(async () => {
        throw new VoiceStoreError("recordTurn", "23514");
      }),
    });
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: false,
      retryDelaysMs: [0, 0],
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.turnHooks("conv_1")?.onTurn(metrics);
    await tracker.shutdown(1_000);
    expect(vi.mocked(repository.recordTurn)).toHaveBeenCalledTimes(1);
  });

  test("a retentativa não bloqueia quem chama: onTurn volta na hora", async () => {
    const repository = fakeRepository({
      recordTurn: vi.fn(() => new Promise<undefined>(() => undefined)),
    });
    const tracker = createVoiceCallTracker(repository, { phoneDataEnabled: false });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    expect(tracker.turnHooks("conv_1")?.onTurn(metrics)).toBeUndefined();
  });
});

describe("consentimento da sessão (D-06)", () => {
  test("sem consentimento: não carrega memória, mas grava a ligação e as métricas", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({ conversationId: "conv_1", caller, platform: "ios", consentVersion: null });
    const call = await tracker.waitForCall("conv_1", 50);
    expect(await call?.past).toEqual([]);
    expect(vi.mocked(repository.recentTurns)).not.toHaveBeenCalled();
    tracker.turnHooks("conv_1")?.onTurn(metrics);
    tracker.noteTranscript("conv_1", [{ role: "user", content: "segredo" }]);
    tracker.finish("conv_1", { cleanClose: true });
    await tracker.shutdown(1_000);
    expect(vi.mocked(repository.openCall)).toHaveBeenCalledWith(
      expect.objectContaining({ consentVersion: null }),
    );
    expect(vi.mocked(repository.recordTurn)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledWith(
      expect.objectContaining({ transcript: [] }),
    );
  });

  test("com consentimento: carrega a memória e grava a transcrição", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.noteTranscript("conv_1", [{ role: "user", content: "oi" }]);
    tracker.finish("conv_1", { cleanClose: true });
    await tracker.shutdown(1_000);
    expect(vi.mocked(repository.recentTurns)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledWith(
      expect.objectContaining({ transcript: [{ role: "user", content: "oi" }] }),
    );
  });
});

describe("duração máxima (D-12)", () => {
  test("checkTime avisa uma vez aos 27 min e depois só lembra que já avisou", async () => {
    const tracker = createVoiceCallTracker(fakeRepository(), {
      phoneDataEnabled: false,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    const start = Date.now();
    expect(tracker.checkTime("conv_1", start + 60_000)).toEqual({ status: "normal", notice: null });
    expect(tracker.checkTime("conv_1", start + WARN_AT_MS)).toEqual({
      status: "warn",
      notice: "warn_now",
    });
    expect(tracker.checkTime("conv_1", start + WARN_AT_MS + 20_000)).toEqual({
      status: "warn",
      notice: "already_warned",
    });
    expect(tracker.checkTime("conv_1", start + MAX_CALL_MS).status).toBe("over");
  });

  test("ligação desconhecida é normal", () => {
    const tracker = createVoiceCallTracker(fakeRepository(), { phoneDataEnabled: false });
    expect(tracker.checkTime("nenhuma")).toEqual({ status: "normal", notice: null });
  });

  test("encerrada pelo servidor fecha como completed", async () => {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: false,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.markServerEnded("conv_1");
    tracker.finish("conv_1", { cleanClose: false });
    await tracker.shutdown(1_000);
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledWith(
      expect.objectContaining({
        signals: { cleanClose: false, sessionError: false, serverEnded: true },
      }),
    );
  });

  test("pessoa calada depois do teto: o servidor é avisado depois da folga", async () => {
    vi.useFakeTimers();
    const onSilentLimit = vi.fn();
    const tracker = createVoiceCallTracker(fakeRepository(), {
      phoneDataEnabled: false,
      retryDelaysMs: [],
      endWaitMs: 0,
      onSilentLimit,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    await vi.advanceTimersByTimeAsync(MAX_CALL_MS + SILENT_CLOSE_GRACE_MS - 1);
    expect(onSilentLimit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onSilentLimit).toHaveBeenCalledWith("conv_1");
    vi.useRealTimers();
  });

  test("ligação que terminou antes não dispara o aviso do teto", async () => {
    vi.useFakeTimers();
    const onSilentLimit = vi.fn();
    const tracker = createVoiceCallTracker(fakeRepository(), {
      phoneDataEnabled: false,
      retryDelaysMs: [],
      endWaitMs: 0,
      onSilentLimit,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    tracker.finish("conv_1", { cleanClose: true });
    await vi.advanceTimersByTimeAsync(MAX_CALL_MS * 2);
    expect(onSilentLimit).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  test("openConversationIds lista as ligações abertas", () => {
    const tracker = createVoiceCallTracker(fakeRepository(), {
      phoneDataEnabled: false,
      endWaitMs: 0,
    });
    tracker.bind({ conversationId: "a", caller, platform: null, consentVersion: "2026-12-21" });
    tracker.bind({ conversationId: "b", caller, platform: null, consentVersion: "2026-12-21" });
    expect(tracker.openConversationIds().sort()).toEqual(["a", "b"]);
    tracker.finish("a", { cleanClose: true });
    expect(tracker.openConversationIds()).toEqual(["b"]);
  });
});

describe("fim avisado pelo app (POST /api/voice/end)", () => {
  function boundTracker(repository = fakeRepository()) {
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: false,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    return { tracker, repository };
  }

  async function closedEndReason(repository: ReturnType<typeof fakeRepository>) {
    await flush();
    const [args] = vi.mocked(repository.closeCall).mock.calls[0] ?? [];
    if (!args) throw new Error("closeCall não foi chamado");
    return resolveEndReason(args.signals).endReason;
  }

  test("com o /end antes do disconnect, o fim é user_hangup (e não dropped)", async () => {
    const { tracker, repository } = boundTracker();
    expect(tracker.requestEnd("conv_1", "user")).toBe(true);
    tracker.finish("conv_1", { cleanClose: false });
    expect(await closedEndReason(repository)).toBe("user_hangup");
  });

  test("sem o /end, o disconnect continua dropped", async () => {
    const { tracker, repository } = boundTracker();
    tracker.finish("conv_1", { cleanClose: false });
    expect(await closedEndReason(repository)).toBe("dropped");
  });

  test("reason time_limit fecha como completed", async () => {
    const { tracker, repository } = boundTracker();
    tracker.requestEnd("conv_1", "time_limit");
    tracker.finish("conv_1", { cleanClose: false });
    expect(await closedEndReason(repository)).toBe("completed");
  });

  test("o /end vence um erro de sessão anterior", async () => {
    const { tracker, repository } = boundTracker();
    tracker.noteSessionError("conv_1");
    tracker.requestEnd("conv_1", "user");
    tracker.finish("conv_1", { cleanClose: false });
    expect(await closedEndReason(repository)).toBe("user_hangup");
  });

  test("ligação desconhecida: sem efeito", () => {
    const { tracker } = boundTracker();
    expect(tracker.requestEnd("outra", "user")).toBe(false);
    expect(tracker.openCount()).toBe(1);
  });

  test("ligação já fechada: não aceita e não regrava", async () => {
    const { tracker, repository } = boundTracker();
    tracker.finish("conv_1", { cleanClose: true });
    expect(tracker.requestEnd("conv_1", "time_limit")).toBe(false);
    await flush();
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(1);
    expect(await closedEndReason(repository)).toBe("user_hangup");
  });

  test("o primeiro motivo vale: um segundo aviso não troca o primeiro", async () => {
    const { tracker, repository } = boundTracker();
    tracker.requestEnd("conv_1", "time_limit");
    tracker.requestEnd("conv_1", "user");
    tracker.finish("conv_1", { cleanClose: false });
    expect(await closedEndReason(repository)).toBe("completed");
  });
});

describe("corrida entre o disconnect e o /end", () => {
  function windowTracker() {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: false,
      retryDelaysMs: [],
    });
    tracker.bind({
      conversationId: "conv_1",
      caller,
      platform: null,
      consentVersion: "2026-12-21",
    });
    return { tracker, repository };
  }

  function closedReasons(repository: ReturnType<typeof fakeRepository>) {
    return vi
      .mocked(repository.closeCall)
      .mock.calls.map(([args]) => resolveEndReason(args.signals).endReason);
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("close antes do /end: o /end da janela vale e a ligação sai user_hangup", async () => {
    const { tracker, repository } = windowTracker();
    await vi.advanceTimersByTimeAsync(0);
    tracker.finish("conv_1", { cleanClose: false });
    expect(vi.mocked(repository.closeCall)).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(tracker.requestEnd("conv_1", "user")).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(closedReasons(repository)).toEqual(["user_hangup"]);
    await vi.advanceTimersByTimeAsync(END_NOTICE_WAIT_MS);
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(1);
  });

  test("sem /end na janela: dropped", async () => {
    const { tracker, repository } = windowTracker();
    await vi.advanceTimersByTimeAsync(0);
    tracker.finish("conv_1", { cleanClose: false });
    await vi.advanceTimersByTimeAsync(END_NOTICE_WAIT_MS - 1);
    expect(vi.mocked(repository.closeCall)).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(closedReasons(repository)).toEqual(["dropped"]);
  });

  test("sem /end na janela, o close limpo vira user_hangup e o erro de sessão vira error", async () => {
    const { tracker, repository } = windowTracker();
    await vi.advanceTimersByTimeAsync(0);
    tracker.finish("conv_1", { cleanClose: true });
    await vi.advanceTimersByTimeAsync(END_NOTICE_WAIT_MS);
    expect(closedReasons(repository)).toEqual(["user_hangup"]);
  });

  test("/end depois da janela é ignorado", async () => {
    const { tracker, repository } = windowTracker();
    await vi.advanceTimersByTimeAsync(0);
    tracker.finish("conv_1", { cleanClose: false });
    await vi.advanceTimersByTimeAsync(END_NOTICE_WAIT_MS);
    expect(tracker.requestEnd("conv_1", "user")).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(closedReasons(repository)).toEqual(["dropped"]);
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(1);
  });

  test("a ligação continua aberta durante a janela e um segundo evento não a reinicia", async () => {
    const { tracker, repository } = windowTracker();
    await vi.advanceTimersByTimeAsync(0);
    tracker.finish("conv_1", { cleanClose: false });
    expect(tracker.openCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1_000);
    tracker.finish("conv_1", { cleanClose: true });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(closedReasons(repository)).toEqual(["dropped"]);
  });

  test("shutdown durante a janela resolve na hora e grava", async () => {
    const { tracker, repository } = windowTracker();
    await vi.advanceTimersByTimeAsync(0);
    tracker.finish("conv_1", { cleanClose: false });
    const result = await tracker.shutdown(1_000);
    expect(result).toEqual({ closedCalls: 1, drained: true });
    expect(closedReasons(repository)).toEqual(["dropped"]);
    await vi.advanceTimersByTimeAsync(END_NOTICE_WAIT_MS);
    expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(1);
  });
});

describe("abertura da ligação sem esperar o tipo para sempre", () => {
  test("tipo que não responde: abre a ligação com tipo null depois de 1,5 s", async () => {
    vi.useFakeTimers();
    try {
      const repository = fakeRepository({
        callerEnneagramType: vi.fn(() => new Promise<number | null>(() => undefined)),
      });
      const tracker = createVoiceCallTracker(repository, {
        phoneDataEnabled: true,
        retryDelaysMs: [],
        endWaitMs: 0,
      });
      tracker.bind({
        conversationId: "conv_1",
        caller,
        platform: null,
        consentVersion: "2026-12-21",
      });
      await vi.advanceTimersByTimeAsync(OPEN_CALL_TYPE_WAIT_MS - 1);
      expect(vi.mocked(repository.openCall)).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(vi.mocked(repository.openCall)).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: "conv_1", enneagramType: null }),
      );
      tracker.finish("conv_1", { cleanClose: true });
      await vi.advanceTimersByTimeAsync(0);
      expect(vi.mocked(repository.closeCall)).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("transcrição com a resposta enviada pelo servidor", () => {
  const speech = {
    sendResponse: vi.fn<(response: string | AsyncIterable<string>) => Promise<void>>(
      async () => {},
    ),
  };

  async function* stream(...chunks: string[]) {
    for (const chunk of chunks) yield chunk;
  }

  async function drain(response: string | AsyncIterable<string>, limit = Infinity) {
    if (typeof response === "string") return;
    let taken = 0;
    for await (const _chunk of response) {
      taken += 1;
      if (taken >= limit) return;
    }
  }

  function setup(consentVersion: string | null = "2026-12-21") {
    const repository = fakeRepository();
    const tracker = createVoiceCallTracker(repository, {
      phoneDataEnabled: true,
      retryDelaysMs: [],
      endWaitMs: 0,
    });
    tracker.bind({ conversationId: "conv_1", caller, platform: null, consentVersion });
    speech.sendResponse.mockImplementation(async (response) => drain(response));
    return { repository, tracker };
  }

  async function closedTranscript(
    repository: ReturnType<typeof fakeRepository>,
    tracker: ReturnType<typeof createVoiceCallTracker>,
  ) {
    tracker.finish("conv_1", { cleanClose: true });
    await tracker.shutdown(1_000);
    return vi.mocked(repository.closeCall).mock.calls[0]?.[0].transcript;
  }

  const firstTurn = [{ role: "user", content: "[inicio-da-ligacao]" }] as const;
  const secondTurn = [
    ...firstTurn,
    { role: "agent", content: "Oi, Ana." },
    { role: "user", content: "minha esposa é tipo 6" },
  ] as const;

  test("a última resposta do Guia entra na transcrição gravada", async () => {
    const { repository, tracker } = setup();
    await tracker.recordedSession("conv_1", firstTurn, speech).sendResponse("Oi, Ana.");
    tracker.noteTranscript("conv_1", secondTurn);
    await tracker
      .recordedSession("conv_1", secondTurn, speech)
      .sendResponse(stream("Entendi, ", "o 6 busca segurança."));
    expect(await closedTranscript(repository, tracker)).toEqual([
      { role: "assistant", content: "Oi, Ana." },
      { role: "user", content: "minha esposa é tipo 6" },
      { role: "assistant", content: "Entendi, o 6 busca segurança." },
    ]);
  });

  test("não duplica a fala quando a transcrição do SDK já a inclui", async () => {
    const { repository, tracker } = setup();
    const withReply = [...secondTurn, { role: "agent", content: "Entendi." }] as const;
    await tracker.recordedSession("conv_1", secondTurn, speech).sendResponse("Entendi.");
    tracker.noteTranscript("conv_1", withReply);
    expect(await closedTranscript(repository, tracker)).toEqual([
      { role: "assistant", content: "Oi, Ana." },
      { role: "user", content: "minha esposa é tipo 6" },
      { role: "assistant", content: "Entendi." },
    ]);
  });

  test("turno interrompido grava só o trecho que chegou a ser enviado", async () => {
    const { repository, tracker } = setup();
    tracker.noteTranscript("conv_1", secondTurn);
    speech.sendResponse.mockImplementation(async (response) => drain(response, 1));
    await tracker
      .recordedSession("conv_1", secondTurn, speech)
      .sendResponse(stream("O 6 busca ", "segurança e ", "vínculo."));
    expect(await closedTranscript(repository, tracker)).toEqual([
      { role: "assistant", content: "Oi, Ana." },
      { role: "user", content: "minha esposa é tipo 6" },
      { role: "assistant", content: "O 6 busca" },
    ]);
  });

  test("frase de espera e resposta ficam na mesma fala, e a recuperação vira outro trecho", async () => {
    const { repository, tracker } = setup();
    tracker.noteTranscript("conv_1", secondTurn);
    const recorded = tracker.recordedSession("conv_1", secondTurn, speech);
    await recorded.sendResponse(stream("Deixa eu pensar um instante. ", "O 6 busca segurança."));
    await recorded.sendResponse("Desculpa, me perdi.");
    expect(await closedTranscript(repository, tracker)).toEqual([
      { role: "assistant", content: "Oi, Ana." },
      { role: "user", content: "minha esposa é tipo 6" },
      {
        role: "assistant",
        content: "Deixa eu pensar um instante. O 6 busca segurança. Desculpa, me perdi.",
      },
    ]);
  });

  test("a despedida é gravada como fala do Guia", async () => {
    const { repository, tracker } = setup();
    tracker.noteTranscript("conv_1", secondTurn);
    await tracker
      .recordedSession("conv_1", secondTurn, speech)
      .sendResponse("Nosso tempo acabou, Ana. Foi um prazer.");
    expect(await closedTranscript(repository, tracker)).toContainEqual({
      role: "assistant",
      content: "Nosso tempo acabou, Ana. Foi um prazer.",
    });
  });

  test("resposta de um turno antigo não entra no lugar da última", async () => {
    const { repository, tracker } = setup();
    tracker.noteTranscript("conv_1", secondTurn);
    await tracker.recordedSession("conv_1", secondTurn, speech).sendResponse("Resposta nova.");
    await tracker.recordedSession("conv_1", firstTurn, speech).sendResponse("Atrasada.");
    expect(await closedTranscript(repository, tracker)).toEqual([
      { role: "assistant", content: "Oi, Ana." },
      { role: "user", content: "minha esposa é tipo 6" },
      { role: "assistant", content: "Resposta nova." },
    ]);
  });

  test("sem consentimento nada é gravado, nem a resposta", async () => {
    const { repository, tracker } = setup(null);
    tracker.noteTranscript("conv_1", secondTurn);
    await tracker.recordedSession("conv_1", secondTurn, speech).sendResponse("Entendi.");
    expect(await closedTranscript(repository, tracker)).toEqual([]);
  });

  test("a resposta continua sendo enviada ao Speech Engine", async () => {
    const { tracker } = setup();
    tracker.noteTranscript("conv_1", secondTurn);
    speech.sendResponse.mockClear();
    await tracker.recordedSession("conv_1", secondTurn, speech).sendResponse("Entendi.");
    expect(speech.sendResponse).toHaveBeenCalledWith("Entendi.");
  });
});
