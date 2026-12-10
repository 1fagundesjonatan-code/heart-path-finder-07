import { z } from "zod";
import { parseEnv } from "@/integrations/supabase/env";
import { readRaw } from "@/integrations/supabase/env.server";

export const TEXT_EFFORT_VALUES = ["low", "medium", "high"] as const;
export type TextEffort = (typeof TEXT_EFFORT_VALUES)[number];

const anthropicEnvSchema = z.object({ ANTHROPIC_API_KEY: z.string().min(20) });
const openAiEnvSchema = z.object({ OPENAI_API_KEY: z.string().min(20) });
const aiEnvSchema = z.object({
  AI_TEXT_EFFORT: z.enum(TEXT_EFFORT_VALUES).default("low"),
  AI_DAILY_MESSAGE_LIMIT: z.coerce.number().int().positive().default(50),
});

export type AiEnv = z.infer<typeof aiEnvSchema>;

/** Chave da Anthropic (texto). Falha só quando chamada, nunca no import. */
export function getAnthropicEnv() {
  return parseEnv(anthropicEnvSchema, { ANTHROPIC_API_KEY: readRaw("ANTHROPIC_API_KEY") });
}

/** Chave da OpenAI (embeddings e transcrição). Texto não exige esta chave. */
export function getOpenAiEnv() {
  return parseEnv(openAiEnvSchema, { OPENAI_API_KEY: readRaw("OPENAI_API_KEY") });
}

/** Política de IA: profundidade do raciocínio e limite diário. Não exige nenhuma chave. */
export function getAiEnv(): AiEnv {
  return parseEnv(aiEnvSchema, {
    AI_TEXT_EFFORT: readRaw("AI_TEXT_EFFORT"),
    AI_DAILY_MESSAGE_LIMIT: readRaw("AI_DAILY_MESSAGE_LIMIT"),
  });
}
