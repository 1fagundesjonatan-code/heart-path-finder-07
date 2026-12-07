import { describe, expect, test } from "vitest";
import { buildLeadFlowBlock } from "./lead-flow-instructions";

const specialties = [
  { slug: "anxiety", label: "Ansiedade" },
  { slug: "grief", label: "Luto" },
];

describe("buildLeadFlowBlock", () => {
  test("lista cada especialidade, a etapa atual e as quatro ferramentas", () => {
    const block = buildLeadFlowBlock({ stage: "qualifying", specialties });
    expect(block).toContain("anxiety: Ansiedade");
    expect(block).toContain("grief: Luto");
    expect(block).toContain("qualificação");
    for (const tool of [
      "setLeadStage",
      "findAvailableProfessionals",
      "handOffToProfessional",
      "closeLead",
    ]) {
      expect(block).toContain(tool);
    }
  });

  test("sem especialidades orienta a encerrar ou aguardar a equipe", () => {
    const block = buildLeadFlowBlock({ stage: "new", specialties: [] });
    expect(block).toContain("não há especialidades cadastradas");
    expect(block).toContain("out_of_profile");
    expect(block).toContain("equipe retorna");
  });

  test("manda avisar sem prometer prazo e não usa travessão", () => {
    const block = buildLeadFlowBlock({ stage: "new", specialties });
    expect(block).toContain("sem prometer prazo");
    expect(block).not.toContain("—");
  });
});
