import { createHmac } from "node:crypto";
import { describe, expect, test, vi } from "vitest";
import {
  buildAttempt,
  buildAttemptInsert,
  createAttemptRecorder,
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
