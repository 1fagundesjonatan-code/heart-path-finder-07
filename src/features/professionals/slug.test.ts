import { describe, expect, test } from "vitest";
import { slugFromLabel } from "./slug";

describe("slugFromLabel", () => {
  test.each([
    ["Terapia de Casal", "terapia-de-casal"],
    ["  Psicologia   Clínica ", "psicologia-clinica"],
    ["Ação & Reação!", "acao-reacao"],
    ["!!!", ""],
  ])("%s", (label, slug) => {
    expect(slugFromLabel(label)).toBe(slug);
  });

  test("limita a 60 caracteres sem hífen final", () => {
    const slug = slugFromLabel(`${"a".repeat(59)} b`);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});
