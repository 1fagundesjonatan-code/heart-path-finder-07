import { describe, expect, test } from "vitest";
import { assemblePrompt } from "./assemble-prompt";
import { SAFETY_FLOOR } from "./safety-floor";

const base = {
  version: { persona: "PERSONA", typeGuides: { "9": "GUIA_9" } },
  identity: {},
  channel: "playground" as const,
  afterCrisis: false,
  enneagramType: 9,
  knowledgeAvailable: true,
  mapBlock: "MAPA_TIPO_9",
  memoryBlock: null,
  maxChars: 32_000,
};

describe("assemblePrompt", () => {
  test("Mapa vai no bloco variável e troca o 'tipo não informado' pelo guia do tipo", () => {
    const out = assemblePrompt(base);
    expect(out.variable).toBe("MAPA_TIPO_9");
    expect(out.stable).toContain("GUIA_9");
    expect(out.stable).not.toContain("não foi informado");
    expect(out.stable).not.toContain("MAPA_TIPO_9");
    expect(out.stable.startsWith(SAFETY_FLOOR)).toBe(true);
  });

  test("sem Mapa nem tipo, mantém 'tipo não informado' e bloco variável vazio", () => {
    const out = assemblePrompt({ ...base, enneagramType: null, mapBlock: null });
    expect(out.variable).toBe("");
    expect(out.stable).toContain("Não presuma o tipo");
  });

  test("pós-crise: sem guia, sem mapa e sem base; piso intacto", () => {
    const out = assemblePrompt({ ...base, afterCrisis: true });
    expect(out.stable).not.toContain("GUIA_9");
    expect(out.variable).not.toContain("MAPA_TIPO_9");
    expect(out.variable).toContain("MODO DE CUIDADO");
    expect(out.knowledgeAvailable).toBe(false);
    expect(out.stable.startsWith(SAFETY_FLOOR)).toBe(true);
  });

  test("o bloco variável nunca é cortado e o guia do tipo cede para caber no teto", () => {
    const mapBlock = "M".repeat(100);
    const out = assemblePrompt({
      ...base,
      version: { persona: "PERSONA", typeGuides: { "9": "G".repeat(5000) } },
      maxChars: 2000,
      mapBlock,
    });
    expect(out.variable).toBe(mapBlock);
    expect(out.stable).toContain("GGGG");
    expect(out.stable.length + 2 + out.variable.length).toBeLessThanOrEqual(2000);
  });
});
