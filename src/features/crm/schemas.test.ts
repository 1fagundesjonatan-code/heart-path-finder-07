import { describe, expect, test } from "vitest";
import { leadIdSchema, moveLeadSchema } from "./schemas";

const id = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

describe("moveLeadSchema", () => {
  test("aceita etapa válida e apara a nota", () => {
    const parsed = moveLeadSchema.parse({ id, to: "in_care", note: "  retomou  " });
    expect(parsed.note).toBe("retomou");
  });

  test("nota é opcional", () => {
    expect(moveLeadSchema.safeParse({ id, to: "closed" }).success).toBe(true);
  });

  test.each([
    ["etapa fora do enum", { id, to: "won" }],
    ["id não uuid", { id: "x", to: "new" }],
    ["nota acima de 500", { id, to: "new", note: "a".repeat(501) }],
  ])("rejeita %s", (_name, input) => {
    expect(moveLeadSchema.safeParse(input).success).toBe(false);
  });
});

describe("leadIdSchema", () => {
  test("exige uuid", () => {
    expect(leadIdSchema.safeParse({ id: "x" }).success).toBe(false);
    expect(leadIdSchema.safeParse({ id }).success).toBe(true);
  });
});
