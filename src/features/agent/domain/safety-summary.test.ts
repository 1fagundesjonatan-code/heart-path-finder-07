import { describe, expect, test } from "vitest";
import { summarizeSafetyCounters } from "./safety-summary";

describe("summarizeSafetyCounters", () => {
  test("sem linhas devolve total zero", () => {
    expect(summarizeSafetyCounters([])).toEqual({ total: 0, byChannel: [] });
  });

  test("soma por canal, ordena do maior para o menor e totaliza", () => {
    const out = summarizeSafetyCounters([
      { channel: "whatsapp", count: 2 },
      { channel: "playground", count: 5 },
      { channel: "whatsapp", count: 1 },
    ]);
    expect(out.byChannel).toEqual([
      { channel: "playground", count: 5 },
      { channel: "whatsapp", count: 3 },
    ]);
    expect(out.total).toBe(8);
  });

  test("empate desempata pelo nome do canal", () => {
    const out = summarizeSafetyCounters([
      { channel: "whatsapp", count: 1 },
      { channel: "app", count: 1 },
    ]);
    expect(out.byChannel.map((c) => c.channel)).toEqual(["app", "whatsapp"]);
  });
});
