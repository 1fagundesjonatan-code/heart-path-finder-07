import { z } from "zod";
import { parseEnv } from "@/integrations/supabase/env";
import { readRaw } from "@/integrations/supabase/env.server";

const DEFAULT_GRAPH_VERSION = "v27.0";
const DEFAULT_CONTACT_DAILY_LIMIT = 30;

const metaSchema = z.object({
  META_APP_ID: z.string().min(1),
  META_APP_SECRET: z.string().min(1),
  META_CONFIG_ID: z.string().min(1),
  META_GRAPH_VERSION: z
    .string()
    .regex(/^v\d+\.\d+$/)
    .default(DEFAULT_GRAPH_VERSION),
});

const webhookSchema = z.object({
  META_APP_SECRET: z.string().min(1),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().min(1),
});

const keySchema = z.object({ WHATSAPP_TOKEN_ENCRYPTION_KEY: z.string().min(1) });
const limitSchema = z.object({
  WHATSAPP_CONTACT_DAILY_LIMIT: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_CONTACT_DAILY_LIMIT),
});

export type MetaEnv = z.infer<typeof metaSchema>;

/** Cada leitor valida só o que usa e só quando chamado: nunca no import nem no build. */
export function getMetaEnv(): MetaEnv {
  return parseEnv(metaSchema, {
    META_APP_ID: readRaw("META_APP_ID"),
    META_APP_SECRET: readRaw("META_APP_SECRET"),
    META_CONFIG_ID: readRaw("META_CONFIG_ID"),
    META_GRAPH_VERSION: readRaw("META_GRAPH_VERSION"),
  });
}

export function getWebhookEnv() {
  return parseEnv(webhookSchema, {
    META_APP_SECRET: readRaw("META_APP_SECRET"),
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: readRaw("WHATSAPP_WEBHOOK_VERIFY_TOKEN"),
  });
}

export function getTokenEncryptionKey(): string {
  return parseEnv(keySchema, {
    WHATSAPP_TOKEN_ENCRYPTION_KEY: readRaw("WHATSAPP_TOKEN_ENCRYPTION_KEY"),
  }).WHATSAPP_TOKEN_ENCRYPTION_KEY;
}

export function getContactDailyLimit(): number {
  return parseEnv(limitSchema, {
    WHATSAPP_CONTACT_DAILY_LIMIT: readRaw("WHATSAPP_CONTACT_DAILY_LIMIT"),
  }).WHATSAPP_CONTACT_DAILY_LIMIT;
}
