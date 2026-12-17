import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { types } from "@/data/enneagram";
import { arrowsFor } from "@/features/mapas/reference/arrows";
import { TYPE_NUMBERS, type TypeNumber } from "@/features/mapas/reference/schema";

/** Tabela da especificação de entrega dos mapas. */
const SPEC_TABLE: Record<TypeNumber, { growth: TypeNumber; stress: TypeNumber }> = {
  1: { growth: 7, stress: 4 },
  2: { growth: 4, stress: 8 },
  3: { growth: 6, stress: 9 },
  4: { growth: 1, stress: 2 },
  5: { growth: 8, stress: 7 },
  6: { growth: 9, stress: 3 },
  7: { growth: 5, stress: 1 },
  8: { growth: 2, stress: 5 },
  9: { growth: 3, stress: 6 },
};

const FICHAS_DIR = new URL("../../../../docs/produto/mapas/fichas/", import.meta.url);

function readFichaArrows(type: TypeNumber): { growth: number; stress: number } {
  const file = readFileSync(new URL(`tipo-${type}-${FICHA_SLUGS[type]}.md`, FICHAS_DIR), "utf8");
  const growth = file.match(/^\s+crescimento:\s*(\d)/m);
  const stress = file.match(/^\s+estresse:\s*(\d)/m);
  if (!growth || !stress) throw new Error(`Ficha do tipo ${type} sem setas`);
  return { growth: Number(growth[1]), stress: Number(stress[1]) };
}

const FICHA_SLUGS: Record<TypeNumber, string> = {
  1: "reformador",
  2: "ajudador",
  3: "realizador",
  4: "individualista",
  5: "investigador",
  6: "leal",
  7: "entusiasta",
  8: "desafiador",
  9: "pacificador",
};

const toNumber = (label: string): number => Number(label.replace("Tipo ", ""));

describe("arrowsFor (regra do símbolo)", () => {
  it.each(TYPE_NUMBERS)("tipo %i bate com a tabela da especificação", (type) => {
    expect(arrowsFor(type)).toEqual(SPEC_TABLE[type]);
  });

  it.each(TYPE_NUMBERS)("tipo %i bate com o campo setas da ficha", (type) => {
    const ficha = readFichaArrows(type);
    const arrows = arrowsFor(type);
    expect(arrows.growth).toBe(ficha.growth);
    expect(arrows.stress).toBe(ficha.stress);
  });

  it.each(TYPE_NUMBERS)("tipo %i bate com src/data/enneagram.ts", (type) => {
    const site = types[type];
    expect(arrowsFor(type).stress).toBe(toNumber(site.stressArrow));
    expect(arrowsFor(type).growth).toBe(toNumber(site.securityArrow));
  });

  it("crescimento e estresse são sentidos inversos na mesma linha do símbolo", () => {
    for (const type of TYPE_NUMBERS) {
      const { growth, stress } = arrowsFor(type);
      expect(arrowsFor(stress).growth).toBe(type);
      expect(arrowsFor(growth).stress).toBe(type);
    }
  });

  it("cada tipo recebe exatamente uma seta de cada direção", () => {
    const growthTargets = TYPE_NUMBERS.map((t) => arrowsFor(t).growth).sort();
    const stressTargets = TYPE_NUMBERS.map((t) => arrowsFor(t).stress).sort();
    expect(growthTargets).toEqual([...TYPE_NUMBERS]);
    expect(stressTargets).toEqual([...TYPE_NUMBERS]);
  });
});
