import { z } from "zod";
import { questions } from "@/data/enneagram";
import { brMobileIssue, isValidBrMobile } from "@/lib/phone";
import { utmSchema } from "@/lib/utm";
import { saveCard } from "./content";
import { isCanonicalIdKey } from "./domain/answer-keys";

/** Tempo mínimo (em ms) entre abrir o cartão e enviar. Medido no navegador, sem depender do relógio dele. */
export const MIN_CARD_FILL_MS = 3000;

const { errors } = saveCard;
const QUESTION_IDS = new Set(questions.map((q) => q.id));

const fullNameSchema = z
  .string()
  .trim()
  .min(1, errors.fullNameEmpty)
  .min(2, errors.fullNameShort)
  .max(120, errors.fullNameLong);

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, errors.emailEmpty)
  .max(254, errors.emailFormat)
  .email(errors.emailFormat);

const PHONE_MESSAGES = {
  empty: errors.phoneEmpty,
  short: errors.phoneShort,
  ddd: errors.phoneDdd,
  not_mobile: errors.phoneNotMobile,
} as const;

const phoneSchema = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    const issue = brMobileIssue(value);
    if (issue) ctx.addIssue({ code: z.ZodIssueCode.custom, message: PHONE_MESSAGES[issue] });
  });

/** Campos do cartão (formulário do navegador). Nenhuma caixa vem marcada. */
export const saveCardFormSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  phone: phoneSchema,
  terms: z.boolean().refine((value) => value, errors.termsRequired),
  assessmentStorage: z.boolean().refine((value) => value, errors.storageRequired),
  aiMemory: z.boolean(),
  marketing: z.boolean(),
  website: z.string().max(200),
});
export type SaveCardFormValues = z.infer<typeof saveCardFormSchema>;

/** Concluído = completo: todos os ids de `questions`, nem a mais nem a menos, cada um de 1 a 5. */
export const completeAnswersSchema = z
  .record(z.string(), z.number().int().min(1).max(5))
  .superRefine((answers, ctx) => {
    const keys = Object.keys(answers);
    const complete =
      keys.length === QUESTION_IDS.size &&
      keys.every((key) => isCanonicalIdKey(key) && QUESTION_IDS.has(Number(key)));
    if (!complete) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "invalid_answers" });
  });

/** O que o navegador envia à server function: só as respostas, nunca notas nem tipo. */
export const saveResultInputSchema = z
  .object({
    attemptId: z.string().uuid(),
    answers: completeAnswersSchema,
    fullName: fullNameSchema,
    email: emailSchema,
    phone: z.string().trim().refine(isValidBrMobile),
    consents: z
      .object({
        terms: z.literal(true),
        assessmentStorage: z.literal(true),
        aiMemory: z.boolean(),
        marketing: z.boolean(),
      })
      .strict(),
    utm: utmSchema,
    website: z.string().max(200),
    cardFilledInMs: z.number().int().min(0).max(86_400_000),
  })
  .strict();
export type SaveResultInput = z.infer<typeof saveResultInputSchema>;

export const trackCompletedInputSchema = z.object({ attemptId: z.string().uuid() }).strict();
