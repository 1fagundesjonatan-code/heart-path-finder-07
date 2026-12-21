import { describe, expect, test } from "vitest";
import { createRateLimiter, evaluateRateLimit, type RateLimitRule } from "./rate-limit";

const HOUR = 3_600_000;
const rule: RateLimitRule = { limit: 3, windowMs: HOUR };

describe("evaluateRateLimit", () => {
  test("aceita até o limite e soma o instante sem mutar a lista recebida", () => {
    const hits = Object.freeze([1_000, 2_000]);
    const result = evaluateRateLimit(hits, 3_000, rule);
    expect(result.decision).toEqual({ allowed: true });
    expect(result.hits).toEqual([1_000, 2_000, 3_000]);
    expect(hits).toEqual([1_000, 2_000]);
  });

  test("nega no limite e diz quando a tentativa mais antiga sai da janela", () => {
    const result = evaluateRateLimit([1_000, 2_000, 3_000], 10_000, rule);
    expect(result.decision).toEqual({ allowed: false, retryAfterMs: 1_000 + HOUR - 10_000 });
    expect(result.hits).toEqual([1_000, 2_000, 3_000]);
  });

  test("libera de novo quando a tentativa mais antiga sai da janela", () => {
    const result = evaluateRateLimit([1_000, 2_000, 3_000], 1_000 + HOUR + 1, rule);
    expect(result.decision).toEqual({ allowed: true });
    expect(result.hits).toEqual([2_000, 3_000, 1_000 + HOUR + 1]);
  });

  test("tentativa exatamente na borda da janela já não conta", () => {
    const result = evaluateRateLimit([1_000, 1_000, 1_000], 1_000 + HOUR, rule);
    expect(result.decision).toEqual({ allowed: true });
  });

  test("limite zero nega sempre, com espera positiva", () => {
    const result = evaluateRateLimit([], 5, { limit: 0, windowMs: 10 });
    expect(result.decision).toEqual({ allowed: false, retryAfterMs: 10 });
  });
});

describe("createRateLimiter", () => {
  const rules = {
    ip: { limit: 2, windowMs: HOUR },
    phone: { limit: 1, windowMs: HOUR },
  };

  test("conta cada chave separadamente", () => {
    const limiter = createRateLimiter(rules);
    expect(limiter.check([{ scope: "ip", key: "1.1.1.1" }], 0)).toEqual({ allowed: true });
    expect(limiter.check([{ scope: "ip", key: "1.1.1.1" }], 1)).toEqual({ allowed: true });
    expect(limiter.check([{ scope: "ip", key: "1.1.1.1" }], 2).allowed).toBe(false);
    expect(limiter.check([{ scope: "ip", key: "2.2.2.2" }], 2)).toEqual({ allowed: true });
  });

  test("escopos diferentes com a mesma chave não se misturam", () => {
    const limiter = createRateLimiter(rules);
    limiter.check([{ scope: "phone", key: "x" }], 0);
    expect(limiter.check([{ scope: "ip", key: "x" }], 1)).toEqual({ allowed: true });
  });

  test("uma chave negada não gasta a cota das outras", () => {
    const limiter = createRateLimiter(rules);
    limiter.check([{ scope: "phone", key: "5547" }], 0);
    const denied = limiter.check(
      [
        { scope: "ip", key: "1.1.1.1" },
        { scope: "phone", key: "5547" },
      ],
      1,
    );
    expect(denied.allowed).toBe(false);
    expect(limiter.check([{ scope: "ip", key: "1.1.1.1" }], 2)).toEqual({ allowed: true });
    expect(limiter.check([{ scope: "ip", key: "1.1.1.1" }], 3)).toEqual({ allowed: true });
    expect(limiter.check([{ scope: "ip", key: "1.1.1.1" }], 4).allowed).toBe(false);
  });

  test("devolve a maior espera entre as chaves negadas", () => {
    const limiter = createRateLimiter({
      ip: { limit: 1, windowMs: 1_000 },
      phone: { limit: 1, windowMs: 5_000 },
    });
    const both = [
      { scope: "ip", key: "a" },
      { scope: "phone", key: "b" },
    ] as const;
    limiter.check(both, 0);
    expect(limiter.check(both, 100)).toEqual({ allowed: false, retryAfterMs: 4_900 });
  });

  test("varre chaves vencidas ao bater no teto e volta a aceitar", () => {
    const limiter = createRateLimiter(rules, 2);
    limiter.check([{ scope: "ip", key: "a" }], 0);
    limiter.check([{ scope: "ip", key: "b" }], 0);
    expect(limiter.check([{ scope: "ip", key: "c" }], HOUR + 1)).toEqual({ allowed: true });
  });

  test("no teto, sem nada vencido, nega chave nova mas segue atendendo as conhecidas", () => {
    const limiter = createRateLimiter(rules, 2);
    limiter.check([{ scope: "ip", key: "a" }], 0);
    limiter.check([{ scope: "ip", key: "b" }], 0);
    expect(limiter.check([{ scope: "ip", key: "c" }], 1).allowed).toBe(false);
    expect(limiter.check([{ scope: "ip", key: "a" }], 1)).toEqual({ allowed: true });
  });
});
