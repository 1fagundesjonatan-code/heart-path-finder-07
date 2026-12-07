import { describe, expect, test } from "vitest";
import {
  inviteProfessionalSchema,
  saveSpecialtySchema,
  setVerificationSchema,
  updateProfessionalSchema,
} from "./schemas";

const specialtyId = "0b9f1c52-3d1e-4e0a-9d3b-2f6f4a1c8e11";

const valid = {
  email: "  Ana@Example.COM ",
  fullName: " Ana Souza ",
  registryCouncil: "CRP",
  registryNumber: "06/12345",
  registryState: "SP",
  specialtyIds: [specialtyId],
  bio: "",
};

const userId = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

describe("inviteProfessionalSchema", () => {
  test("normaliza e-mail e espaços", () => {
    const parsed = inviteProfessionalSchema.parse(valid);
    expect(parsed.email).toBe("ana@example.com");
    expect(parsed.fullName).toBe("Ana Souza");
  });

  test.each([
    ["e-mail inválido", { email: "ana" }],
    ["nome vazio", { fullName: "  " }],
    ["conselho inválido", { registryCouncil: "CRO" }],
    ["número com caractere inválido", { registryNumber: "12 34" }],
    ["número longo demais", { registryNumber: "1".repeat(21) }],
    ["UF inexistente", { registryState: "XX" }],
    ["UF minúscula", { registryState: "sp" }],
    ["mais de 10 especialidades", { specialtyIds: Array.from({ length: 11 }, () => specialtyId) }],
    ["especialidade que não é uuid", { specialtyIds: ["terapia"] }],
    ["bio acima de 2000", { bio: "a".repeat(2001) }],
  ])("rejeita %s", (_name, patch) => {
    expect(inviteProfessionalSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
});

describe("updateProfessionalSchema", () => {
  test("exige userId uuid", () => {
    expect(updateProfessionalSchema.safeParse({ ...valid, userId: "x" }).success).toBe(false);
    expect(updateProfessionalSchema.safeParse({ ...valid, userId }).success).toBe(true);
  });
});

describe("setVerificationSchema", () => {
  test("rejeição exige nota", () => {
    expect(setVerificationSchema.safeParse({ userId, status: "rejected", note: " " }).success).toBe(
      false,
    );
    expect(
      setVerificationSchema.safeParse({
        userId,
        status: "rejected",
        note: "Registro não localizado",
      }).success,
    ).toBe(true);
  });

  test("verificação aceita nota vazia", () => {
    expect(setVerificationSchema.safeParse({ userId, status: "verified", note: "" }).success).toBe(
      true,
    );
  });
});

describe("saveSpecialtySchema", () => {
  test("apara o rótulo", () => {
    expect(saveSpecialtySchema.parse({ label: "  Terapia de Casal " }).label).toBe(
      "Terapia de Casal",
    );
  });

  test.each([
    ["rótulo vazio", { label: "  " }],
    ["rótulo acima de 80", { label: "a".repeat(81) }],
    ["id que não é uuid", { id: "x", label: "Ok" }],
  ])("rejeita %s", (_name, input) => {
    expect(saveSpecialtySchema.safeParse(input).success).toBe(false);
  });
});
