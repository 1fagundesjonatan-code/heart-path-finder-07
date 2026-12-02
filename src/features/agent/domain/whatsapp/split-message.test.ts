import { describe, expect, test } from "vitest";
import { formatForWhatsApp, splitForWhatsApp, WHATSAPP_MAX_CHARS } from "./split-message";

describe("splitForWhatsApp", () => {
  test("vazio devolve lista vazia", () => {
    expect(splitForWhatsApp("  \n ")).toEqual([]);
  });

  test("menor que o limite fica inteiro", () => {
    expect(splitForWhatsApp("Olá!")).toEqual(["Olá!"]);
  });

  test("exatamente 4096 fica em uma parte; 4097 vira duas", () => {
    expect(splitForWhatsApp("a".repeat(WHATSAPP_MAX_CHARS))).toHaveLength(1);
    expect(splitForWhatsApp("a".repeat(WHATSAPP_MAX_CHARS + 1))).toHaveLength(2);
  });

  test("prefere quebrar em parágrafo", () => {
    const a = "a".repeat(60);
    const b = "b".repeat(60);
    expect(splitForWhatsApp(`${a}\n\n${b}`, 100)).toEqual([a, b]);
  });

  test("sem parágrafo quebra em palavra e nunca passa do limite", () => {
    const text = Array.from({ length: 200 }, (_, i) => `w${i}`).join(" ");
    const parts = splitForWhatsApp(text, 100);
    expect(parts.every((p) => p.length <= 100)).toBe(true);
    expect(parts.join(" ")).toBe(text);
  });

  test("sem nenhum ponto de quebra corta no limite sem perder conteúdo", () => {
    const parts = splitForWhatsApp("x".repeat(250), 100);
    expect(parts.map((p) => p.length)).toEqual([100, 100, 50]);
  });

  test("emoji não é cortado ao meio", () => {
    const parts = splitForWhatsApp("😀".repeat(101), 100);
    expect(parts.join("")).toBe("😀".repeat(101));
    for (const part of parts) expect(part).not.toMatch(/^[\udc00-\udfff]|[\ud800-\udbff]$/);
  });
});

describe("formatForWhatsApp", () => {
  test("negrito, itálico e tachado", () => {
    expect(formatForWhatsApp("**forte** e __forte2__, *itálico* e ~~riscado~~")).toBe(
      "*forte* e *forte2*, _itálico_ e ~riscado~",
    );
  });

  test("títulos viram negrito", () => {
    expect(formatForWhatsApp("# Título\n\n## **Sub**\ntexto")).toBe("*Título*\n\n*Sub*\ntexto");
  });

  test("listas com asterisco viram hífen e hífen é mantido", () => {
    expect(formatForWhatsApp("* um\n+ dois\n- três")).toBe("- um\n- dois\n- três");
  });

  test("links e tabelas", () => {
    expect(formatForWhatsApp("veja [o site](https://x.com) e [https://y.com](https://y.com)")).toBe(
      "veja o site (https://x.com) e https://y.com",
    );
    expect(formatForWhatsApp("| a | b |\n|---|---|\n| 1 | 2 |")).toBe("a | b\n1 | 2");
  });

  test("régua horizontal some e linhas em branco colapsam", () => {
    expect(formatForWhatsApp("a\n\n---\n\n\n\nb")).toBe("a\n\nb");
  });

  test("código fica intacto", () => {
    const input = "use `**x**` e\n```\n# não título\n* item\n```";
    expect(formatForWhatsApp(input)).toBe(input);
  });

  test("texto simples, vazio e emoji passam", () => {
    expect(formatForWhatsApp("")).toBe("");
    expect(formatForWhatsApp("2 * 3 = 6 😀")).toBe("2 * 3 = 6 😀");
  });
});
