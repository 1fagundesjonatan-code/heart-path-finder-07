import { describe, expect, test } from "vitest";
import { AGENT_REPLYING_TTL_MS, isAgentReplying } from "./agent-replying";

const now = Date.parse("2026-12-07T12:00:00Z");

describe("isAgentReplying", () => {
  test("null não está respondendo", () => {
    expect(isAgentReplying(null, now)).toBe(false);
  });

  test("marcador recente está respondendo", () => {
    expect(isAgentReplying(new Date(now - 30_000).toISOString(), now)).toBe(true);
  });

  test("marcador com 2 min ou mais expirou", () => {
    expect(isAgentReplying(new Date(now - AGENT_REPLYING_TTL_MS).toISOString(), now)).toBe(false);
  });

  test("data inválida não quebra", () => {
    expect(isAgentReplying("abc", now)).toBe(false);
  });
});
