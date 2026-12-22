import { questions } from "@/data/enneagram";
import type { SaveResultInput } from "./schemas";

export const ATTEMPT_ID = "3f8a1d52-6c1e-4f1b-9b7e-0a2d5c9e7f10";

/** Respostas completas: `value` em todas, com exceções por tipo em `byType`. */
export function completeAnswers(
  value = 3,
  byType: Partial<Record<number, number>> = {},
): Record<number, number> {
  return Object.fromEntries(questions.map((q) => [q.id, byType[q.type] ?? value]));
}

export function validInput(overrides: Partial<SaveResultInput> = {}): SaveResultInput {
  return {
    attemptId: ATTEMPT_ID,
    answers: completeAnswers(3, { 4: 5 }),
    fullName: "Ana",
    email: "ana@example.com",
    phone: "(11) 91234-5678",
    consents: { terms: true, assessmentStorage: true, aiMemory: false, marketing: false },
    utm: {},
    website: "",
    cardFilledInMs: 20_000,
    ...overrides,
  };
}
