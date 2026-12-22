import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export const LEADS_PAGE_SIZE = 25;
export const LEADS_EXPORT_LIMIT = 1000;

export const CRM_STAGES = [
  "visitor",
  "lead_captured",
  "lead_qualified",
  "signup_started",
  "signup_completed",
  "test_started",
  "test_completed",
  "result_viewed",
  "subscription_started",
  "active_customer",
  "recurring_customer",
  "churned",
  "reactivated",
] as const satisfies readonly Database["public"]["Enums"]["crm_stage"][];

export const CONSENT_TYPES = [
  "terms",
  "privacy",
  "marketing",
  "ai_memory",
  "enneagram_profile_share",
] as const satisfies readonly Database["public"]["Enums"]["consent_type"][];

/** Estágios em que a equipe pode mexer à mão: o resto do funil é movido pelo produto. */
export const EDITABLE_STAGES = ["lead_captured", "lead_qualified"] as const;

const stageSchema = z.enum(CRM_STAGES);

/** "leads" = captado + qualificado (padrão); "all" = sem filtro de estágio. */
export const stageFilterSchema = z.union([z.enum(["leads", "all"]), stageSchema]);
export type StageFilter = z.infer<typeof stageFilterSchema>;

export const originFilterSchema = z.enum(["all", "waitlist"]);
export type OriginFilter = z.infer<typeof originFilterSchema>;

export const leadFiltersSchema = z.object({
  search: z.string().max(100).optional(),
  stage: stageFilterSchema.default("leads"),
  origin: originFilterSchema.default("all"),
});
export type LeadFilters = z.infer<typeof leadFiltersSchema>;

export const listLeadsInputSchema = leadFiltersSchema.extend({
  after: z.number().int().positive().optional(),
});

export const updateLeadStageInputSchema = z.object({
  id: z.number().int().positive(),
  stage: z.enum(EDITABLE_STAGES),
});

export const leadConsentsInputSchema = z.object({ contactId: z.number().int().positive() });

const touchSchema = z.object({
  source: z.string().nullable(),
  medium: z.string().nullable(),
  campaign: z.string().nullable(),
  content: z.string().nullable(),
  term: z.string().nullable(),
});
export type LeadTouch = z.infer<typeof touchSchema>;

export const leadRowSchema = z.object({
  id: z.number(),
  full_name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  stage: stageSchema,
  has_account: z.boolean(),
  created_at: z.string(),
  last_interaction_at: z.string().nullable(),
  /** Valor de properties.source do primeiro lead_captured (ex.: "waitlist"). */
  capture_source: z.string().nullable(),
  /** Último registro de consentimento de marketing JÁ VERIFICADO; null = nunca respondeu ou só há registro pendente. */
  marketing_consent: z.boolean().nullable(),
  /** O último registro de marketing ainda não foi verificado (não vale para decidir envio). */
  marketing_consent_pending: z.boolean(),
  first_channel: z.string().nullable(),
  first_campaign: z.string().nullable(),
  first_touch: touchSchema,
  last_touch: touchSchema,
});
export type LeadRow = z.infer<typeof leadRowSchema>;

export type LeadsPage = { items: LeadRow[]; nextCursor: number | null; total: number | null };
export type LeadsExport = { items: LeadRow[]; truncated: boolean };

const nullableText = z.string().nullable();
const jsonObject = z.record(z.string(), z.unknown());

/** Formato cru do PostgREST (select com embeds), antes de achatar. */
export const rawLeadSchema = z.object({
  id: z.number(),
  user_id: z.string().nullable(),
  full_name: nullableText,
  email: nullableText,
  phone: nullableText,
  stage: stageSchema,
  created_at: z.string(),
  last_interaction_at: nullableText,
  first_utm_source: nullableText,
  first_utm_medium: nullableText,
  first_utm_campaign: nullableText,
  first_utm_content: nullableText,
  first_utm_term: nullableText,
  last_utm_source: nullableText,
  last_utm_medium: nullableText,
  last_utm_campaign: nullableText,
  last_utm_content: nullableText,
  last_utm_term: nullableText,
  first_channel: z.object({ name: z.string() }).nullable(),
  first_campaign: z.object({ name: z.string() }).nullable(),
  events: z.array(z.object({ properties: jsonObject })),
  consents: z.array(z.object({ granted: z.boolean(), verified_at: z.string().nullable() })),
});
export type RawLead = z.infer<typeof rawLeadSchema>;

export const leadConsentSchema = z.object({
  consent_type: z.enum(CONSENT_TYPES),
  granted: z.boolean(),
  document_version: z.string(),
  created_at: z.string(),
  /** Nulo = pendente de verificação (o contato ainda não provou posse do canal). */
  verified_at: z.string().nullable(),
});
export type LeadConsent = z.infer<typeof leadConsentSchema>;
