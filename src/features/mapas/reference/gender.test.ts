import { describe, expect, it } from "vitest";
import { TYPE_NUMBERS } from "@/features/mapas/reference/schema";
import { getLocalizedTypeReference, getTypeReference } from "@/features/mapas/reference";
import { isGenderedText, localize } from "@/features/mapas/reference/gender";

type GenderedField = { path: string; value: { m: string; f: string } };

function collectGendered(value: unknown, path = ""): GenderedField[] {
  if (isGenderedText(value)) return [{ path, value }];
  if (Array.isArray(value))
    return value.flatMap((item, i) => collectGendered(item, `${path}.${i}`));
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([key, item]) => collectGendered(item, `${path}.${key}`));
  }
  return [];
}

describe("localize", () => {
  const sample = { a: { m: "sábio", f: "sábia" }, b: "igual", c: [{ m: "um", f: "uma" }, "x"] };

  it("escolhe a forma pelo gênero em qualquer profundidade", () => {
    expect(localize(sample, "f")).toEqual({ a: "sábia", b: "igual", c: ["uma", "x"] });
    expect(localize(sample, "m")).toEqual({ a: "sábio", b: "igual", c: ["um", "x"] });
  });

  it("não altera o original", () => {
    localize(sample, "f");
    expect(sample.a).toEqual({ m: "sábio", f: "sábia" });
  });
});

describe("campos com gênero nos 9 tipos", () => {
  it.each(TYPE_NUMBERS)("tipo %i: toda forma tem m e f preenchidos e diferentes", (type) => {
    const fields = collectGendered(getTypeReference(type));
    expect(fields.length).toBeGreaterThan(0);
    for (const { path, value } of fields) {
      expect(value.m.trim().length, `${type}${path}.m`).toBeGreaterThan(0);
      expect(value.f.trim().length, `${type}${path}.f`).toBeGreaterThan(0);
      expect(value.f, `${type}${path}: f igual a m`).not.toBe(value.m);
    }
  });

  it.each(TYPE_NUMBERS)("tipo %i: ao menos um dos três estados tem forma feminina", (type) => {
    const { states } = getTypeReference(type);
    expect(Object.values(states).some((s) => isGenderedText(s))).toBe(true);
  });

  it.each(TYPE_NUMBERS)(
    "tipo %i: a ficha localizada não deixa objeto { m, f } para trás",
    (type) => {
      for (const gender of ["m", "f"] as const) {
        expect(collectGendered(getLocalizedTypeReference(type, gender))).toEqual([]);
      }
    },
  );

  it("o texto feminino do estado é diferente do masculino no Tipo 9", () => {
    expect(getLocalizedTypeReference(9, "f").states.auto).toBe(
      "acomodada, conciliadora demais, distraída, diz sim e faz não.",
    );
    expect(getLocalizedTypeReference(9, "m").states.auto).toBe(
      "acomodado, conciliador demais, distraído, diz sim e faz não.",
    );
  });
});
