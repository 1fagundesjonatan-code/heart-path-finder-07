import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { arrowsFor } from "@/features/mapas/reference/arrows";
import {
  FIXED_VIRTUE_PATH_PHRASE,
  REFERENCE_VERSION,
  getLocalizedTypeReference,
  getTypeReference,
} from "@/features/mapas/reference";
import { findForbiddenTerms } from "@/features/mapas/pdf/forbidden-terms";
import {
  TYPE_NUMBERS,
  typeContentSchema,
  type TypeNumber,
} from "@/features/mapas/reference/schema";

const FICHAS = new URL("../../../../docs/produto/mapas/fichas/", import.meta.url);

const OFFICIAL_NAMES: Record<TypeNumber, string> = {
  1: "O Reformador",
  2: "O Ajudador",
  3: "O Realizador",
  4: "O Individualista",
  5: "O Investigador",
  6: "O Leal",
  7: "O Entusiasta",
  8: "O Desafiador",
  9: "O Pacificador",
};

const wingNeighbors = (n: TypeNumber): string[] => {
  const prev = n === 1 ? 9 : n - 1;
  const next = n === 9 ? 1 : n + 1;
  return [`${n}w${prev}`, `${n}w${next}`];
};

describe("REFERENCE_VERSION", () => {
  it("é uma versão não vazia", () => {
    expect(REFERENCE_VERSION).toBe("2026-12-v2");
    expect(REFERENCE_VERSION).toMatch(/^\d{4}-\d{2}-v\d+$/);
  });
});

describe("referência dos nove tipos", () => {
  it.each(TYPE_NUMBERS)("tipo %i passa no schema e tem número e nome oficiais", (type) => {
    const ref = getTypeReference(type);
    expect(typeContentSchema.safeParse({ ...ref, arrows: undefined }).success).toBe(false);
    const { arrows: _arrows, ...content } = ref;
    expect(typeContentSchema.parse(content)).toEqual(content);
    expect(ref.number).toBe(type);
    expect(ref.officialName).toBe(OFFICIAL_NAMES[type]);
  });

  it.each(TYPE_NUMBERS)("tipo %i tem 3 subtipos com exatamente 1 contratipo", (type) => {
    const { subtypes } = getTypeReference(type);
    expect(subtypes).toHaveLength(3);
    expect(subtypes.filter((s) => s.isCountertype)).toHaveLength(1);
    expect(new Set(subtypes.map((s) => s.instinct)).size).toBe(3);
  });

  it.each(TYPE_NUMBERS)("tipo %i tem as duas asas vizinhas", (type) => {
    const codes = getTypeReference(type).wings.map((w) => w.code);
    expect([...codes].sort()).toEqual([...wingNeighbors(type)].sort());
  });

  it.each(TYPE_NUMBERS)("tipo %i traz setas calculadas, iguais às da ficha", (type) => {
    const ref = getTypeReference(type);
    expect(ref.arrows).toEqual(arrowsFor(type));
    expect(JSON.stringify(ref.growthText).length).toBeGreaterThan(2);
    expect(JSON.stringify(ref.stressText).length).toBeGreaterThan(2);
  });

  describe.each(["m", "f"] as const)("gênero %s", (gender) => {
    it.each(TYPE_NUMBERS)("tipo %i não usa vocabulário proibido nem a marca antiga", (type) => {
      const text = collectStrings(getLocalizedTypeReference(type, gender)).join("\n");
      expect(findForbiddenTerms(text)).toEqual([]);
    });
  });

  it.each(TYPE_NUMBERS)("tipo %i é igual à ficha de origem nos campos de identidade", (type) => {
    const ref = getTypeReference(type);
    const ficha = readFileSync(new URL(`${ref.slug}.md`, FICHAS), "utf8");
    expect(ficha).toContain(`nome: "${ref.officialName}"`);
    expect(ficha).toContain(`armadura: "${ref.cards.armor.term}"`);
    expect(ficha).toContain(`pergunta_central: "${ref.centralQuestion}"`);
    expect(ficha).toContain(`animal: "${ref.animal}"`);
  });

  it("tipo 2 é chamado de Ajudador", () => {
    expect(getTypeReference(2).officialName).toBe("O Ajudador");
  });

  it("virtude do tipo 9: termo principal e 'também chamada'", () => {
    const ref = getTypeReference(9);
    expect(ref.cards.virtue.term).toBe("Ação Certa");
    expect(ref.virtueAlsoCalled).toBe("Diligência");
  });

  it("tipos sem segundo termo de virtude trazem null", () => {
    expect(getTypeReference(1).virtueAlsoCalled).toBeNull();
  });

  it("frase fixa do caminho da virtude é a do README das fichas", () => {
    const readme = readFileSync(new URL("README.md", FICHAS), "utf8");
    expect(readme).toContain(FIXED_VIRTUE_PATH_PHRASE);
  });
});

describe("schema", () => {
  const base = () =>
    structuredClone(
      (() => {
        const { arrows: _a, ...content } = getTypeReference(9);
        return content;
      })(),
    );

  it("recusa campo obrigatório vazio", () => {
    expect(typeContentSchema.safeParse({ ...base(), alertSignal: "  " }).success).toBe(false);
  });

  it("recusa subtipos sem contratipo", () => {
    const content = base();
    const subtypes = content.subtypes.map((s) => ({ ...s, isCountertype: false }));
    expect(typeContentSchema.safeParse({ ...content, subtypes }).success).toBe(false);
  });

  it("recusa dois contratipos", () => {
    const content = base();
    const subtypes = content.subtypes.map((s, i) => ({ ...s, isCountertype: i < 2 }));
    expect(typeContentSchema.safeParse({ ...content, subtypes }).success).toBe(false);
  });

  it("recusa campos desconhecidos (setas não são dado)", () => {
    expect(
      typeContentSchema.safeParse({ ...base(), arrows: { growth: 3, stress: 6 } }).success,
    ).toBe(false);
  });

  it("recusa centro inexistente", () => {
    expect(typeContentSchema.safeParse({ ...base(), center: "Inteligência Mental" }).success).toBe(
      false,
    );
  });
});

function collectStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (typeof value === "object" && value !== null)
    return Object.values(value).flatMap(collectStrings);
  return [];
}

const SLOPPY_PUNCTUATION: readonly { label: string; pattern: RegExp }[] = [
  { label: "?.", pattern: /\?\./ },
  { label: "!.", pattern: /!\./ },
  { label: "..", pattern: /(?<!\.)\.\.(?!\.)/ },
  { label: "espaço duplo", pattern: / {2}/ },
  { label: "espaço antes de pontuação", pattern: / [.,;:!?]/ },
  { label: "barra invertida", pattern: /\\/ },
  { label: "espaço nas pontas", pattern: /^\s|\s$/ },
];

describe("pontuação dos textos da referência", () => {
  it.each(TYPE_NUMBERS)("tipo %i não tem pontuação duplicada nem sobra de formatação", (type) => {
    const strings = collectStrings(getTypeReference(type));
    for (const text of strings) {
      for (const { label, pattern } of SLOPPY_PUNCTUATION) {
        expect(pattern.test(text), `tipo ${type}, "${label}" em: ${text}`).toBe(false);
      }
    }
  });

  it.each(TYPE_NUMBERS)("tipo %i tem aspas simples e duplas balanceadas", (type) => {
    for (const text of collectStrings(getTypeReference(type))) {
      expect((text.match(/'/g) ?? []).length % 2, `aspa simples em: ${text}`).toBe(0);
      expect((text.match(/"/g) ?? []).length % 2, `aspa dupla em: ${text}`).toBe(0);
    }
  });
});
