import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  buildAttempt,
  buildAttemptInsert,
  ATTEMPT_SAMPLE_GLOBAL_PER_MINUTE,
  createAttemptRecorder,
  createAttemptSampler,
  phoneHashOf,
} from "./voice-attempts";

describe("registro de tentativas de ligação (D-07)", () => {
  test("preenche o que não veio com null", () => {
    expect(buildAttempt({ outcome: "paused" })).toEqual({
      outcome: "paused",
      platform: null,
      errorCode: null,
      conversationId: null,
      phoneHash: null,
    });
  });

  test("error_code respeita o limite de 60 caracteres do banco", () => {
    expect(
      buildAttempt({ outcome: "token_error", errorCode: "E".repeat(100) }).errorCode,
    ).toHaveLength(60);
  });

  test("a linha do insert usa as colunas do banco", () => {
    const attempt = buildAttempt({
      outcome: "bind_not_found",
      platform: "ios",
      conversationId: "conv_1",
      phoneHash: "a".repeat(64),
    });
    expect(buildAttemptInsert(attempt)).toEqual({
      outcome: "bind_not_found",
      platform: "ios",
      error_code: null,
      conversation_id: "conv_1",
      phone_hash: "a".repeat(64),
    });
  });

  test("grava sem esperar: record volta antes de a gravação terminar", () => {
    let finish: () => void = () => undefined;
    const write = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const recorder = createAttemptRecorder({ write, onFailure: vi.fn() });
    expect(recorder.record({ outcome: "session_created" })).toBeUndefined();
    expect(write).toHaveBeenCalledWith(expect.objectContaining({ outcome: "session_created" }));
    finish();
  });

  test("falha assíncrona da gravação vai para onFailure e não lança", async () => {
    const onFailure = vi.fn();
    const failure = new Error("banco fora");
    const recorder = createAttemptRecorder({ write: () => Promise.reject(failure), onFailure });
    expect(() => recorder.record({ outcome: "rate_limited" })).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onFailure).toHaveBeenCalledWith(
      failure,
      expect.objectContaining({ outcome: "rate_limited" }),
    );
  });

  test("falha síncrona do write também não lança", () => {
    const onFailure = vi.fn();
    const recorder = createAttemptRecorder({
      write: () => {
        throw new Error("sincrono");
      },
      onFailure,
    });
    expect(() => recorder.record({ outcome: "draining" })).not.toThrow();
    expect(onFailure).toHaveBeenCalledTimes(1);
  });
});

describe("hash do telefone", () => {
  const key = "k".repeat(64);

  test("é o HMAC-SHA256 em hex (64 caracteres), com a chave do servidor", () => {
    const hash = phoneHashOf("5511999990000", key);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(createHmac("sha256", key).update("5511999990000").digest("hex"));
  });

  test("o mesmo telefone dá o mesmo hash, e chaves diferentes dão hashes diferentes", () => {
    expect(phoneHashOf("5511999990000", key)).toBe(phoneHashOf("5511999990000", key));
    expect(phoneHashOf("5511999990000", key)).not.toBe(
      phoneHashOf("5511999990000", "outra".repeat(10)),
    );
  });

  test("sem chave não há hash (nunca um hash sem chave)", () => {
    expect(phoneHashOf("5511999990000", null)).toBeNull();
  });
});

describe("amostragem das tentativas anônimas", () => {
  const t0 = 1_000_000;

  test("só a primeira de cada desfecho por IP por minuto é gravada", () => {
    const sampler = createAttemptSampler();
    expect(sampler.shouldRecord("invalid_request", "1.1.1.1", t0)).toBe(true);
    expect(sampler.shouldRecord("invalid_request", "1.1.1.1", t0 + 1_000)).toBe(false);
    expect(sampler.shouldRecord("invalid_request", "1.1.1.1", t0 + 59_000)).toBe(false);
    expect(sampler.shouldRecord("invalid_request", "1.1.1.1", t0 + 60_001)).toBe(true);
  });

  test("outro IP e outro desfecho têm a própria cota", () => {
    const sampler = createAttemptSampler();
    expect(sampler.shouldRecord("draining", "1.1.1.1", t0)).toBe(true);
    expect(sampler.shouldRecord("draining", "2.2.2.2", t0)).toBe(true);
    expect(sampler.shouldRecord("paused", "1.1.1.1", t0)).toBe(true);
  });

  test("session_created e token_error nunca são amostrados (já passaram pelo limite de sessões)", () => {
    const sampler = createAttemptSampler();
    for (let i = 0; i < 5; i += 1) {
      expect(sampler.shouldRecord("session_created", "1.1.1.1", t0)).toBe(true);
      expect(sampler.shouldRecord("token_error", "1.1.1.1", t0)).toBe(true);
    }
  });

  test("IPs variados não passam do teto global por minuto", () => {
    const sampler = createAttemptSampler();
    const recorded = Array.from({ length: ATTEMPT_SAMPLE_GLOBAL_PER_MINUTE + 40 }, (_, i) =>
      sampler.shouldRecord("bind_not_found", `10.0.0.${i}`, t0),
    ).filter(Boolean);
    expect(recorded).toHaveLength(ATTEMPT_SAMPLE_GLOBAL_PER_MINUTE);
    expect(sampler.shouldRecord("bind_not_found", "9.9.9.9", t0 + 60_001)).toBe(true);
  });

  test("um flood de invalid_request não esconde bind_not_found nem draining", () => {
    const sampler = createAttemptSampler();
    for (let i = 0; i < ATTEMPT_SAMPLE_GLOBAL_PER_MINUTE + 40; i += 1) {
      sampler.shouldRecord("invalid_request", `10.0.0.${i}`, t0);
    }
    expect(sampler.shouldRecord("invalid_request", "8.8.8.8", t0)).toBe(false);
    expect(sampler.shouldRecord("bind_not_found", "8.8.8.8", t0)).toBe(true);
    expect(sampler.shouldRecord("draining", "8.8.8.8", t0)).toBe(true);
  });

  describe("aviso de descarte", () => {
    beforeEach(() => {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
    });
    afterEach(() => vi.restoreAllMocks());

    test("avisa com a contagem, no máximo uma vez por minuto, sem dado pessoal", () => {
      const sampler = createAttemptSampler();
      sampler.shouldRecord("invalid_request", "1.1.1.1", t0);
      for (let i = 1; i <= 5; i += 1) sampler.shouldRecord("invalid_request", "1.1.1.1", t0 + i);
      expect(console.warn).toHaveBeenCalledTimes(1);
      expect(console.warn).toHaveBeenCalledWith(expect.any(String), { dropped: 1 });

      sampler.shouldRecord("invalid_request", "1.1.1.1", t0 + 60_000);
      sampler.shouldRecord("invalid_request", "1.1.1.1", t0 + 60_001);
      expect(console.warn).toHaveBeenCalledTimes(2);
      expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("1.1.1.1");
    });

    test("não avisa quando nada é descartado", () => {
      const sampler = createAttemptSampler();
      sampler.shouldRecord("session_created", "1.1.1.1", t0);
      sampler.shouldRecord("invalid_request", "1.1.1.1", t0);
      expect(console.warn).not.toHaveBeenCalled();
    });
  });
});
