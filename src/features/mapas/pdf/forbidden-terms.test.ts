import { describe, expect, it } from "vitest";
import { findForbiddenTerms } from "@/features/mapas/pdf/forbidden-terms";

describe("findForbiddenTerms", () => {
  it("aceita 'não é um diagnóstico'", () => {
    expect(
      findForbiddenTerms("O Eneagrama é um mapa de autoconhecimento, não um diagnóstico."),
    ).toEqual([]);
    expect(findForbiddenTerms("Isto não é um diagnóstico")).toEqual([]);
  });

  it("recusa diagnóstico fora da exceção, ferida, mito e marca antiga", () => {
    expect(findForbiddenTerms("Este é o seu diagnóstico")).toEqual(["diagnóstico"]);
    expect(findForbiddenTerms("A ferida e o mito")).toEqual(["ferida", "mito"]);
    expect(findForbiddenTerms("The Self Institute")).toEqual(["Institute"]);
    expect(findForbiddenTerms("O Prestativo")).toEqual(["Prestativo"]);
    expect(findForbiddenTerms("Tipo 2 · Prestativo")).toEqual(["Prestativo"]);
    expect(findForbiddenTerms("2 — O Prestativo")).toEqual(["Prestativo"]);
    expect(findForbiddenTerms("Você é o Tipo 9")).toEqual(["você é o Tipo"]);
  });

  it("permite o adjetivo prestativo, mesmo no início de frase", () => {
    expect(findForbiddenTerms("Prestativo demais, lisonjeiro, precisa ser necessário.")).toEqual(
      [],
    );
    expect(findForbiddenTerms("prestativa demais, lisonjeira")).toEqual([]);
  });

  it("não confunde palavras parecidas", () => {
    expect(findForbiddenTerms("mitologia e feridos")).toEqual([]);
  });
});
