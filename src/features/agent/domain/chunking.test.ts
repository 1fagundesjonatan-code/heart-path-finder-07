import { describe, expect, test } from "vitest";
import { chunkText, normalizeExtractedText } from "./chunking";

const opts = { targetTokens: 25, overlapTokens: 5 }; // 100 e 20 caracteres

describe("chunkText", () => {
  test("vazio e só espaços devolvem lista vazia", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("  \n\n ")).toEqual([]);
  });

  test("texto menor que um chunk vira um chunk", () => {
    expect(chunkText("  Olá mundo ", opts)).toEqual(["Olá mundo"]);
  });

  test("respeita o alvo e sobrepõe chunks consecutivos", () => {
    const text = Array.from({ length: 80 }, (_, i) => `palavra${i}`).join(" ");
    const chunks = chunkText(text, opts);
    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(100);
    for (let i = 1; i < chunks.length; i++) {
      const firstWord = chunks[i]!.split(" ")[0]!;
      expect(chunks[i - 1]).toContain(firstWord);
    }
    expect(chunks.at(-1)).toContain("palavra79");
  });

  test("prefere quebrar em parágrafo", () => {
    const a = "a".repeat(70);
    const b = "b".repeat(70);
    const chunks = chunkText(`${a}\n\n${b}`, opts);
    expect(chunks[0]).toBe(a);
  });

  test("não corta emoji ao meio", () => {
    const chunks = chunkText("😀".repeat(200), opts);
    for (const chunk of chunks) {
      expect(chunk).toBe(Array.from(chunk).join(""));
      expect(chunk).not.toMatch(
        /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/,
      );
    }
  });

  test("texto sem nenhum espaço avança e termina", () => {
    const chunks = chunkText("x".repeat(1000), opts);
    expect(chunks.length).toBeGreaterThan(8);
    expect(chunks.every((c) => c.length <= 100)).toBe(true);
  });

  test("é determinístico", () => {
    const text = "Frase um. Frase dois. ".repeat(60);
    expect(chunkText(text, opts)).toEqual(chunkText(text, opts));
  });

  test("padrões usam 500 tokens", () => {
    const chunks = chunkText("palavra ".repeat(1000));
    expect(chunks.length).toBeGreaterThan(1);
    expect(Math.max(...chunks.map((c) => c.length))).toBeLessThanOrEqual(2000);
  });

  test("rejeita sobreposição maior ou igual ao alvo", () => {
    expect(() => chunkText("a", { targetTokens: 10, overlapTokens: 10 })).toThrow(RangeError);
    expect(() => chunkText("a", { targetTokens: 0 })).toThrow(RangeError);
  });
});

describe("normalizeExtractedText", () => {
  test("normaliza quebras, espaços e linhas em branco", () => {
    expect(normalizeExtractedText("a  b\t c \r\n\r\n\r\n\r\nd \n e")).toBe("a b c\n\nd\ne");
  });

  test("remove caracteres de controle e zero width, mantendo acento e emoji", () => {
    expect(normalizeExtractedText("\u0000ca​fé\u0007 😀﻿")).toBe("café 😀");
  });

  test("compõe unicode em NFC", () => {
    expect(normalizeExtractedText("café")).toBe("café");
  });

  test("vazio continua vazio", () => {
    expect(normalizeExtractedText(" \n\t ")).toBe("");
  });
});
