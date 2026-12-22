import { describe, expect, it } from "vitest";
import { questions } from "@/data/enneagram";
import { saveCard } from "./content";
import {
  saveCardFormSchema,
  saveResultInputSchema,
  trackCompletedInputSchema,
  type SaveCardFormValues,
} from "./schemas";
import { ATTEMPT_ID, completeAnswers, validInput } from "./test-fixtures";

const validForm: SaveCardFormValues = {
  fullName: "  Ana ",
  email: " ANA@Example.com ",
  phone: "(11) 91234-5678",
  terms: true,
  assessmentStorage: true,
  aiMemory: false,
  marketing: false,
  website: "",
};

function firstMessage(values: Partial<SaveCardFormValues>, field: string): string | undefined {
  const result = saveCardFormSchema.safeParse({ ...validForm, ...values });
  if (result.success) return undefined;
  return result.error.issues.find((issue) => issue.path[0] === field)?.message;
}

describe("saveCardFormSchema", () => {
  it("aceita e normaliza dados válidos", () => {
    const parsed = saveCardFormSchema.parse(validForm);
    expect(parsed.fullName).toBe("Ana");
    expect(parsed.email).toBe("ana@example.com");
  });

  it("nome: mensagens de vazio, curto e longo", () => {
    expect(firstMessage({ fullName: "   " }, "fullName")).toBe(saveCard.errors.fullNameEmpty);
    expect(firstMessage({ fullName: "A" }, "fullName")).toBe(saveCard.errors.fullNameShort);
    expect(firstMessage({ fullName: "a".repeat(121) }, "fullName")).toBe(
      saveCard.errors.fullNameLong,
    );
    expect(firstMessage({ fullName: "a".repeat(120) }, "fullName")).toBeUndefined();
  });

  it("e-mail: mensagens de vazio e de formato", () => {
    expect(firstMessage({ email: "" }, "email")).toBe(saveCard.errors.emailEmpty);
    expect(firstMessage({ email: "ana@" }, "email")).toBe(saveCard.errors.emailFormat);
    expect(firstMessage({ email: "ana.example.com" }, "email")).toBe(saveCard.errors.emailFormat);
  });

  it.each([
    ["", saveCard.errors.phoneEmpty],
    ["(11) 9123", saveCard.errors.phoneShort],
    ["(21) 3456-7890", saveCard.errors.phoneNotMobile],
    ["(11) 81234-5678", saveCard.errors.phoneNotMobile],
    ["(01) 91234-5678", saveCard.errors.phoneDdd],
  ])("telefone %s: mensagem correta (só celular)", (phone, message) => {
    expect(firstMessage({ phone }, "phone")).toBe(message);
  });

  it("exige termos e guarda dos dados; as demais caixas são livres", () => {
    expect(firstMessage({ terms: false }, "terms")).toBe(saveCard.errors.termsRequired);
    expect(firstMessage({ assessmentStorage: false }, "assessmentStorage")).toBe(
      saveCard.errors.storageRequired,
    );
    expect(
      saveCardFormSchema.safeParse({ ...validForm, aiMemory: true, marketing: true }).success,
    ).toBe(true);
  });
});

describe("saveResultInputSchema", () => {
  it("aceita o payload completo", () => {
    expect(saveResultInputSchema.safeParse(validInput()).success).toBe(true);
  });

  it("rejeita 161 respostas, id desconhecido e id a mais", () => {
    const answers = completeAnswers();
    const short = { ...answers };
    delete short[questions[0]!.id];
    expect(saveResultInputSchema.safeParse({ ...validInput(), answers: short }).success).toBe(
      false,
    );
    expect(
      saveResultInputSchema.safeParse({
        ...validInput(),
        answers: { ...short, 99999: 3 },
      }).success,
    ).toBe(false);
    expect(
      saveResultInputSchema.safeParse({ ...validInput(), answers: { ...answers, 99999: 3 } })
        .success,
    ).toBe(false);
  });

  it.each([0, 6, 2.5, -1])("rejeita resposta com valor %s", (value) => {
    const answers = { ...completeAnswers(), [questions[0]!.id]: value };
    expect(saveResultInputSchema.safeParse({ ...validInput(), answers }).success).toBe(false);
  });

  it("rejeita e-mail e telefone inválidos, inclusive telefone fixo", () => {
    expect(saveResultInputSchema.safeParse(validInput({ email: "x" })).success).toBe(false);
    expect(saveResultInputSchema.safeParse(validInput({ phone: "123" })).success).toBe(false);
    expect(saveResultInputSchema.safeParse(validInput({ phone: "(21) 3456-7890" })).success).toBe(
      false,
    );
  });

  it("exige os dois consentimentos obrigatórios concedidos", () => {
    const base = validInput().consents;
    expect(
      saveResultInputSchema.safeParse({ ...validInput(), consents: { ...base, terms: false } })
        .success,
    ).toBe(false);
    expect(
      saveResultInputSchema.safeParse({
        ...validInput(),
        consents: { ...base, assessmentStorage: false },
      }).success,
    ).toBe(false);
  });

  it("rejeita campos extras (nota e tipo vindos do cliente) e UUID inválido", () => {
    expect(
      saveResultInputSchema.safeParse({ ...validInput(), scores: { 1: 100 }, primaryType: "1" })
        .success,
    ).toBe(false);
    expect(saveResultInputSchema.safeParse(validInput({ attemptId: "abc" })).success).toBe(false);
    expect(
      saveResultInputSchema.safeParse({
        ...validInput(),
        consents: { ...validInput().consents, whatsappMessages: true },
      }).success,
    ).toBe(false);
  });

  it("rejeita UTM desconhecida", () => {
    expect(saveResultInputSchema.safeParse({ ...validInput(), utm: { evil: "x" } }).success).toBe(
      false,
    );
  });
});

describe("trackCompletedInputSchema", () => {
  it("só aceita o UUID da tentativa", () => {
    expect(trackCompletedInputSchema.safeParse({ attemptId: ATTEMPT_ID }).success).toBe(true);
    expect(
      trackCompletedInputSchema.safeParse({ attemptId: ATTEMPT_ID, email: "a@b.c" }).success,
    ).toBe(false);
    expect(trackCompletedInputSchema.safeParse({ attemptId: "x" }).success).toBe(false);
  });
});
