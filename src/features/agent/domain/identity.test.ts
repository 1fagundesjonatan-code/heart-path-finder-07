import { describe, expect, test } from "vitest";
import { formatIdentity, IDENTITY_LIMITS, identitySchema } from "./identity";

describe("identitySchema", () => {
  test("aceita objeto vazio e parcial", () => {
    expect(identitySchema.safeParse({}).success).toBe(true);
    expect(identitySchema.safeParse({ name: "Sol" }).success).toBe(true);
  });

  test.each(Object.entries(IDENTITY_LIMITS))("limite do campo %s", (key, max) => {
    expect(identitySchema.safeParse({ [key]: "a".repeat(max) }).success).toBe(true);
    expect(identitySchema.safeParse({ [key]: "a".repeat(max + 1) }).success).toBe(false);
  });

  test("rejeita chave extra e idioma fora do enum", () => {
    expect(identitySchema.safeParse({ extra: "x" }).success).toBe(false);
    expect(identitySchema.safeParse({ language: "fr" }).success).toBe(false);
  });

  test("rejeita tipo errado", () => {
    expect(identitySchema.safeParse({ name: 42 }).success).toBe(false);
  });
});

describe("formatIdentity", () => {
  test("vazia, espaços e undefined não geram texto", () => {
    expect(formatIdentity({})).toBe("");
    expect(formatIdentity({ name: "   ", never: "\n \n", greeting: "" })).toBe("");
  });

  test("omite campos vazios e é determinístico", () => {
    const identity = { name: "Sol", tone: "acolhedor", language: "pt-BR" as const };
    const out = formatIdentity(identity);
    expect(out).toBe("Seu nome é Sol.\nTom de voz: acolhedor.\nResponda em português do Brasil.");
    expect(formatIdentity(identity)).toBe(out);
  });

  test("never vira lista, uma regra por linha, ignorando marcadores e linhas vazias", () => {
    const out = formatIdentity({ never: "dar diagnóstico\r\n\n- prometer cura\n• citar preços  " });
    expect(out).toBe("Nunca faça:\n- dar diagnóstico\n- prometer cura\n- citar preços");
  });

  test("preserva unicode e emoji", () => {
    expect(formatIdentity({ greeting: "Olá, tudo bem? 😊" })).toContain(
      "cumprimente assim: Olá, tudo bem? 😊",
    );
  });

  test("cobre todos os campos na ordem", () => {
    const out = formatIdentity({
      name: "Sol",
      role: "assistente",
      does: "tirar dúvidas",
      employer: "The Self Institute",
      audience: "alunos",
      tone: "calmo",
      never: "mentir",
      language: "es",
      greeting: "Oi",
      signature: "Sol",
    });
    const markers = [
      "Seu nome",
      "Você é",
      "Você ajuda",
      "trabalha para",
      "atende",
      "Tom de voz",
      "Nunca faça",
      "espanhol",
      "cumprimente",
      "Encerre",
    ];
    const positions = markers.map((m) => out.indexOf(m));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });
});

describe("identitySchema tamanho em bytes", () => {
  test("rejeita acima de 8000 bytes mesmo com cada campo no limite de caracteres", () => {
    const heavy = {
      does: "é".repeat(1000),
      never: "é".repeat(1500),
      role: "é".repeat(300),
      audience: "é".repeat(500),
      tone: "é".repeat(500),
      greeting: "é".repeat(300),
    };
    expect(identitySchema.safeParse(heavy).success).toBe(false);
  });
});
