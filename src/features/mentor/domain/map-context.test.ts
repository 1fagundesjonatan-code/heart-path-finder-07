import { describe, expect, test } from "vitest";
import { buildMapContext, MAP_CONTEXT_MAX_CHARS } from "./map-context";
import {
  buildSimulatedMapContext,
  buildSimulatedMemoryContext,
  simulatedScores,
} from "./simulated-context";

const scores9 = { 1: 71, 2: 52, 3: 48, 4: 55, 5: 60, 6: 66, 7: 41, 8: 58, 9: 82 };

describe("buildMapContext", () => {
  test("Tipo 9 traz nome, asas, estresse, segurança e as 9 pontuações", () => {
    const out = buildMapContext({ primaryType: 9, scores: scores9, completedOn: "12/12/2026" });
    expect(out).toContain("Tipo 9");
    expect(out).toContain("feito em 12/12/2026");
    expect(out).toContain("Asas: Tipo 8 e Tipo 1");
    expect(out).toContain("a mais forte no teste é o Tipo 1");
    expect(out).toContain("Sob estresse tende ao Tipo 6; em segurança, ao Tipo 3");
    expect(out).toContain("T1 71, T2 52, T3 48, T4 55, T5 60, T6 66, T7 41, T8 58, T9 82");
    expect(out).toContain("não um diagnóstico");
  });

  test("tipo 1 usa as asas 9 e 2 (ponta do ciclo)", () => {
    const out = buildMapContext({ primaryType: 1, scores: { ...scores9, 9: 70, 2: 50 } });
    expect(out).toContain("Asas: Tipo 9 e Tipo 2");
    expect(out).toContain("a mais forte no teste é o Tipo 9");
  });

  test("empate entre as asas não declara asa mais forte", () => {
    const out = buildMapContext({ primaryType: 9, scores: { ...scores9, 8: 60, 1: 60 } });
    expect(out).not.toContain("a mais forte");
  });

  test("sem pontuações omite a linha de pontuações e a asa mais forte", () => {
    const out = buildMapContext({ primaryType: 4 });
    expect(out).not.toContain("Pontuações");
    expect(out).not.toContain("a mais forte");
    expect(out).toContain("Tipo 4");
  });

  test("pontuações incompletas são omitidas por inteiro", () => {
    expect(buildMapContext({ primaryType: 9, scores: { 9: 80 } })).not.toContain("Pontuações");
  });

  test("pontuações fora de 0-100 são limitadas e arredondadas", () => {
    const out = buildMapContext({ primaryType: 9, scores: { ...scores9, 1: 130.6, 2: -5 } });
    expect(out).toContain("T1 100, T2 0");
  });

  test.each([0, 10, 2.5, Number.NaN, -1])("tipo inválido (%s) devolve null", (type) => {
    expect(buildMapContext({ primaryType: type })).toBeNull();
  });

  test.each([1, 2, 3, 4, 5, 6, 7, 8, 9])("tipo %s cabe no orçamento de caracteres", (type) => {
    const out = buildMapContext({
      primaryType: type,
      scores: simulatedScores(type),
      completedOn: "12/12/2026",
    });
    expect(out).not.toBeNull();
    expect(out?.length).toBeLessThanOrEqual(MAP_CONTEXT_MAX_CHARS);
  });
});

describe("contexto simulado", () => {
  test.each([1, 5, 9])(
    "pontuações simuladas do tipo %s têm 9 valores e o principal é o maior",
    (type) => {
      const scores = simulatedScores(type);
      expect(Object.keys(scores)).toHaveLength(9);
      expect(Math.max(...Object.values(scores))).toBe(scores[type]);
    },
  );

  test("mapa simulado do Tipo 9 passa pelo mesmo montador do mapa real", () => {
    const out = buildSimulatedMapContext(9);
    expect(out).toContain("Resultado do teste: Tipo 9");
    expect(out).toContain("T9 82");
  });

  test("mapa simulado de tipo inválido é null", () => {
    expect(buildSimulatedMapContext(12)).toBeNull();
  });

  test("memória simulada traz o compromisso de 3 dias", () => {
    const out = buildSimulatedMemoryContext();
    expect(out).toContain("há 3 dias");
    expect(out).toContain("irmã");
  });
});
