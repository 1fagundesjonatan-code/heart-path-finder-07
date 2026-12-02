import { describe, expect, test } from "vitest";
import { batchRanges, canReprocess, prepareChunks, toVectorLiteral } from "./knowledge-ingest";

describe("batchRanges", () => {
  test("divide em faixas contíguas sem passar do total", () => {
    expect(batchRanges(150, 64)).toEqual([
      { from: 0, to: 64 },
      { from: 64, to: 128 },
      { from: 128, to: 150 },
    ]);
  });

  test("zero chunks não gera lote", () => {
    expect(batchRanges(0)).toEqual([]);
  });

  test("total exato do lote gera uma faixa", () => {
    expect(batchRanges(64, 64)).toEqual([{ from: 0, to: 64 }]);
  });
});

describe("prepareChunks", () => {
  test("texto só com espaços não gera chunks", () => {
    expect(prepareChunks(" \n\u200b \t ").chunks).toEqual([]);
  });

  test("é determinístico para a mesma entrada", () => {
    const raw = "Eneagrama.\r\n\r\n\r\n" + "Palavra ".repeat(1200);
    expect(prepareChunks(raw)).toEqual(prepareChunks(raw));
    expect(prepareChunks(raw).chunks.length).toBeGreaterThan(1);
  });

  test("normaliza quebras antes de dividir", () => {
    expect(prepareChunks("a\r\n\r\n\r\n\r\nb").text).toBe("a\n\nb");
  });
});

describe("toVectorLiteral", () => {
  test("formata para o pgvector", () => {
    expect(toVectorLiteral([0.1, -2, 3e-7])).toBe("[0.1,-2,3e-7]");
  });
});

describe("canReprocess", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");

  test.each(["ready", "failed"] as const)("permite reprocessar %s", (status) => {
    expect(canReprocess(status, "2026-12-02T11:59:59Z", now)).toBe(true);
  });

  test("bloqueia processamento recente", () => {
    expect(canReprocess("processing", "2026-12-02T11:55:00Z", now)).toBe(false);
    expect(canReprocess("pending", "2026-12-02T11:55:00Z", now)).toBe(false);
  });

  test("libera processamento parado há mais de 15 minutos", () => {
    expect(canReprocess("processing", "2026-12-02T11:30:00Z", now)).toBe(true);
  });
});
