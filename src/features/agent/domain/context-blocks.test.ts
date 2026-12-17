import { describe, expect, test } from "vitest";
import {
  AFTER_CRISIS_BLOCK,
  AUDIO_MARKER,
  buildContextInstructions,
  withAudioMarker,
} from "./context-blocks";
import { buildInstructions } from "./build-instructions";
import { resolvePromptContext } from "./prompt-context";
import { SAFETY_FLOOR } from "./safety-floor";

describe("buildContextInstructions", () => {
  test("junta mapa, memória e pós-crise nesta ordem", () => {
    const out = buildContextInstructions({ afterCrisis: "C", memory: "B", map: "A" });
    expect(out).toBe("A\n\nB\n\nC");
  });

  test.each([{}, { map: null, memory: "  ", afterCrisis: undefined }])(
    "sem blocos devolve vazio (%j)",
    (blocks) => {
      expect(buildContextInstructions(blocks)).toBe("");
    },
  );
});

describe("withAudioMarker", () => {
  test("marcador fica na primeira linha e o texto segue intacto", () => {
    const out = withAudioMarker("oi, tudo bem");
    expect(out.split("\n")[0]).toBe(AUDIO_MARKER);
    expect(out.endsWith("oi, tudo bem")).toBe(true);
  });
});

describe("resolvePromptContext", () => {
  const base = {
    afterCrisis: false,
    enneagramType: 9,
    knowledgeAvailable: true,
    mapBlock: "MAPA",
    memoryBlock: "MEMORIA",
  };

  test("conversa normal mantém tipo, base, mapa e memória", () => {
    expect(resolvePromptContext(base)).toEqual({
      enneagramType: 9,
      knowledgeAvailable: true,
      blocks: { map: "MAPA", memory: "MEMORIA" },
    });
  });

  test("pós-crise exclui tipo, base, mapa e memória e só leva o bloco de cuidado", () => {
    const out = resolvePromptContext({ ...base, afterCrisis: true });
    expect(out.enneagramType).toBeNull();
    expect(out.knowledgeAvailable).toBe(false);
    expect(out.blocks).toEqual({ afterCrisis: AFTER_CRISIS_BLOCK });
  });

  test("prompt pós-crise não carrega guia do tipo nem mapa e manda não presumir o tipo", () => {
    const context = resolvePromptContext({ ...base, afterCrisis: true });
    const prompt = buildInstructions({
      version: { persona: "PERSONA", typeGuides: { "9": "GUIA_TIPO_9" } },
      enneagramType: context.enneagramType,
      examples: [],
      knowledgeAvailable: context.knowledgeAvailable,
      crisis: false,
      maxChars: 100_000,
    });
    const variable = buildContextInstructions(context.blocks);
    expect(prompt).not.toContain("GUIA_TIPO_9");
    expect(prompt).toContain("Não presuma o tipo");
    expect(variable).not.toContain("MAPA");
    expect(variable).toContain("Não retome o Eneagrama");
    expect(prompt.startsWith(SAFETY_FLOOR)).toBe(true);
  });

  test("bloco pós-crise cita 188 e 192 e proíbe tarefas", () => {
    expect(AFTER_CRISIS_BLOCK).toContain("188");
    expect(AFTER_CRISIS_BLOCK).toContain("192");
    expect(AFTER_CRISIS_BLOCK).toContain("Não proponha tarefas");
  });
});
