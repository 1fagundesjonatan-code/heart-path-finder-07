import { z } from "zod";
import { isValidBrPhone } from "./phone";

export const WAITLIST_CONSENT_VERSION = "2026-12-01"; // shortcut: política de privacidade ainda não publicada; trocar pela versão real quando existir.
export const MIN_FILL_MS = 2000;

const utmSchema = z
  .object({
    utm_source: z.string().trim().max(200).optional(),
    utm_medium: z.string().trim().max(200).optional(),
    utm_campaign: z.string().trim().max(200).optional(),
    utm_content: z.string().trim().max(200).optional(),
    utm_term: z.string().trim().max(200).optional(),
  })
  .strict();
export type WaitlistUtm = z.infer<typeof utmSchema>;

export const waitlistFormSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Informe seu nome.")
    .max(120, "O nome pode ter até 120 caracteres."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(254),
  phone: z
    .string()
    .trim()
    .refine(isValidBrPhone, "Informe um telefone com DDD, ex.: (11) 91234-5678."),
  privacyConsent: z
    .boolean()
    .refine((value) => value, "Aceite a política de privacidade para continuar."),
  marketingConsent: z.boolean(),
  website: z.string().max(200),
});
export type WaitlistFormValues = z.infer<typeof waitlistFormSchema>;

export const waitlistInputSchema = waitlistFormSchema.extend({
  startedAt: z.number().int().positive(),
  utm: utmSchema,
});
export type WaitlistInput = z.infer<typeof waitlistInputSchema>;
