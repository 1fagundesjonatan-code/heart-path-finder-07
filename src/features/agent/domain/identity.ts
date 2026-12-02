import { z } from "zod";

export const IDENTITY_LANGUAGES = ["pt-BR", "en", "es"] as const;

export const IDENTITY_MAX_BYTES = 8000;

export const IDENTITY_LIMITS = {
  name: 60,
  role: 300,
  does: 1000,
  employer: 120,
  audience: 500,
  tone: 500,
  never: 1500,
  greeting: 300,
  signature: 120,
} as const;

const field = (max: number) => z.string().max(max).optional();

export const identitySchema = z
  .object({
    name: field(IDENTITY_LIMITS.name),
    role: field(IDENTITY_LIMITS.role),
    does: field(IDENTITY_LIMITS.does),
    employer: field(IDENTITY_LIMITS.employer),
    audience: field(IDENTITY_LIMITS.audience),
    tone: field(IDENTITY_LIMITS.tone),
    never: field(IDENTITY_LIMITS.never),
    language: z.enum(IDENTITY_LANGUAGES).optional(),
    greeting: field(IDENTITY_LIMITS.greeting),
    signature: field(IDENTITY_LIMITS.signature),
  })
  .strict()
  .refine((value) => new TextEncoder().encode(JSON.stringify(value)).length <= IDENTITY_MAX_BYTES, {
    message: "Identity is too large",
  });

export type AgentIdentity = z.infer<typeof identitySchema>;

const LANGUAGE_NAMES: Record<(typeof IDENTITY_LANGUAGES)[number], string> = {
  "pt-BR": "português do Brasil",
  en: "inglês",
  es: "espanhol",
};

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

function neverRules(value: string | undefined): string[] {
  return clean(value)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
}

/** Texto do bloco de identidade no prompt. Vazio quando nenhum campo foi preenchido. */
export function formatIdentity(identity: AgentIdentity): string {
  const sentences: (string | null)[] = [];
  const add = (value: string | undefined, build: (text: string) => string) => {
    const text = clean(value);
    sentences.push(text ? build(text) : null);
  };

  add(identity.name, (t) => `Seu nome é ${t}.`);
  add(identity.role, (t) => `Você é ${t}.`);
  add(identity.does, (t) => `Você ajuda com: ${t}.`);
  add(identity.employer, (t) => `Você trabalha para ${t}.`);
  add(identity.audience, (t) => `Você atende ${t}.`);
  add(identity.tone, (t) => `Tom de voz: ${t}.`);

  const rules = neverRules(identity.never);
  sentences.push(rules.length > 0 ? `Nunca faça:\n${rules.map((r) => `- ${r}`).join("\n")}` : null);

  sentences.push(identity.language ? `Responda em ${LANGUAGE_NAMES[identity.language]}.` : null);
  add(identity.greeting, (t) => `Ao iniciar a conversa, cumprimente assim: ${t}`);
  add(identity.signature, (t) => `Encerre mensagens longas com: ${t}`);

  return sentences.filter(Boolean).join("\n");
}
