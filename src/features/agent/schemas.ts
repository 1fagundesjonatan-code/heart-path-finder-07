import { z } from "zod";
import { TEXT_MODEL_IDS } from "@/integrations/ai/models";
import { identitySchema } from "./domain/identity";

export const MAX_PERSONA_CHARS = 12_000;
export const MAX_TYPE_GUIDE_CHARS = 4_000;
export const MAX_LABEL_CHARS = 80;
/** O limite inclui o raciocínio do modelo (sempre ligado no Opus 5.5), por isso a faixa começa alta. */
export const MIN_OUTPUT_TOKENS = 1_024;
export const MAX_OUTPUT_TOKENS = 16_000;

const TYPE_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export const versionIdSchema = z.object({ id: z.number().int().positive() });

export const createDraftSchema = z.object({
  fromVersionId: z.number().int().positive().optional(),
});

export const updateDraftSchema = z.object({
  id: z.number().int().positive(),
  label: z
    .string()
    .trim()
    .max(MAX_LABEL_CHARS)
    .transform((value) => value || null)
    .nullable(),
  persona: z.string().trim().min(1).max(MAX_PERSONA_CHARS),
  typeGuides: z
    .record(z.enum(TYPE_KEYS), z.string().trim().max(MAX_TYPE_GUIDE_CHARS))
    .transform((guides) => Object.fromEntries(Object.entries(guides).filter(([, text]) => text))),
  /** Ausente mantém a identidade atual do rascunho. */
  identity: identitySchema.optional(),
  model: z.enum(TEXT_MODEL_IDS),
  maxOutputTokens: z.number().int().min(MIN_OUTPUT_TOKENS).max(MAX_OUTPUT_TOKENS),
  knowledgeEnabled: z.boolean(),
});
export type UpdateDraftInput = z.input<typeof updateDraftSchema>;
