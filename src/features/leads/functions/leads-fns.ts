import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { AUTH_ERROR_CODES } from "@/features/auth/error-codes";
import { requireRole } from "@/features/auth/functions/require-role";
import type { Database } from "@/integrations/supabase/types";
import { STAFF_ROLES } from "@/shared/roles";
import { WAITLIST_SOURCE } from "../domain/labels";
import { sanitizeSearch, toLeadRow } from "../domain/lead-mapper";
import {
  EDITABLE_STAGES,
  LEADS_EXPORT_LIMIT,
  LEADS_PAGE_SIZE,
  leadConsentSchema,
  leadConsentsInputSchema,
  leadFiltersSchema,
  listLeadsInputSchema,
  rawLeadSchema,
  updateLeadStageInputSchema,
  type LeadConsent,
  type LeadFilters,
  type LeadsExport,
  type LeadsPage,
} from "../schemas";

type Db = SupabaseClient<Database>;
type ActionResult = { ok: true } | { ok: false; message: string };

const BASE_COLUMNS = `id, user_id, full_name, email, phone, stage, created_at, last_interaction_at,
  first_utm_source, first_utm_medium, first_utm_campaign, first_utm_content, first_utm_term,
  last_utm_source, last_utm_medium, last_utm_campaign, last_utm_content, last_utm_term,
  first_channel:acquisition_channels!crm_contacts_first_channel_id_fkey(name),
  first_campaign:campaigns!crm_contacts_first_campaign_id_fkey(name),
  consents(granted, verified_at)`;
// !inner na lista de espera: só devolve contatos que têm o evento com essa origem.
const SELECT_ALL = `${BASE_COLUMNS}, events(properties)`;
const SELECT_WAITLIST = `${BASE_COLUMNS}, events!inner(properties)`;

function failWith(error: { code?: string }, context: string, message: string): never {
  console.error(`${context}: falha na consulta`, { code: error.code });
  if (error.code === "42501") throw new Response(AUTH_ERROR_CODES.forbidden, { status: 403 });
  throw new Error(message);
}

/** Consulta única da lista e da exportação: mesmos filtros, mesma ordem (id desc). */
async function queryLeads(
  supabase: Db,
  filters: LeadFilters,
  opts: { after?: number; limit: number; withCount: boolean },
) {
  const isWaitlist = filters.origin === "waitlist";
  let query = supabase
    .from("crm_contacts")
    .select(isWaitlist ? SELECT_WAITLIST : SELECT_ALL, opts.withCount ? { count: "exact" } : {})
    .order("id", { ascending: false })
    .limit(opts.limit)
    .eq("events.event_name", "lead_captured")
    .order("occurred_at", { ascending: true, referencedTable: "events" })
    .limit(1, { referencedTable: "events" })
    .eq("consents.consent_type", "marketing")
    .order("created_at", { ascending: false, referencedTable: "consents" })
    .order("id", { ascending: false, referencedTable: "consents" })
    .limit(1, { referencedTable: "consents" });

  if (isWaitlist) query = query.eq("events.properties->>source", WAITLIST_SOURCE);
  if (filters.stage === "leads") query = query.in("stage", [...EDITABLE_STAGES]);
  else if (filters.stage !== "all") query = query.eq("stage", filters.stage);
  if (opts.after) query = query.lt("id", opts.after);

  const term = sanitizeSearch(filters.search ?? "");
  if (term) {
    const pattern = `%${term}%`;
    query = query.or(`full_name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern}`);
  }

  const { data, error, count } = await query;
  if (error) failWith(error, "listLeads", "Não foi possível carregar os leads.");
  return {
    rows: z
      .array(rawLeadSchema)
      .parse(data ?? [])
      .map(toLeadRow),
    count,
  };
}

/** Pede uma linha a mais que a página para saber se há próxima. O total só vem na primeira página. */
export const listLeadsFn = createServerFn({ method: "GET" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => listLeadsInputSchema.parse(data))
  .handler(async ({ data, context }): Promise<LeadsPage> => {
    const { after, ...filters } = data;
    const { rows, count } = await queryLeads(context.supabase, filters, {
      after,
      limit: LEADS_PAGE_SIZE + 1,
      withCount: after === undefined,
    });
    const items = rows.slice(0, LEADS_PAGE_SIZE);
    const hasNext = rows.length > LEADS_PAGE_SIZE;
    return { items, nextCursor: hasNext ? (items.at(-1)?.id ?? null) : null, total: count };
  });

export const exportLeadsFn = createServerFn({ method: "GET" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => leadFiltersSchema.parse(data))
  .handler(async ({ data, context }): Promise<LeadsExport> => {
    const { rows } = await queryLeads(context.supabase, data, {
      limit: LEADS_EXPORT_LIMIT + 1,
      withCount: false,
    });
    return {
      items: rows.slice(0, LEADS_EXPORT_LIMIT),
      truncated: rows.length > LEADS_EXPORT_LIMIT,
    };
  });

/** Último registro de cada finalidade (o ledger é append-only). `verified_at` nulo = pendente de verificação. */
export const getLeadConsentsFn = createServerFn({ method: "GET" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => leadConsentsInputSchema.parse(data))
  .handler(async ({ data, context }): Promise<LeadConsent[]> => {
    const { data: rows, error } = await context.supabase
      .from("consents")
      .select("consent_type, granted, document_version, created_at, verified_at")
      .eq("contact_id", data.contactId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100);
    if (error) failWith(error, "getLeadConsents", "Não foi possível carregar os consentimentos.");

    const latest = new Map<string, LeadConsent>();
    for (const consent of z.array(leadConsentSchema).parse(rows ?? [])) {
      if (!latest.has(consent.consent_type)) latest.set(consent.consent_type, consent);
    }
    return [...latest.values()];
  });

export const updateLeadStageFn = createServerFn({ method: "POST" })
  .middleware([requireRole(STAFF_ROLES)])
  .inputValidator((data: unknown) => updateLeadStageInputSchema.parse(data))
  .handler(async ({ data, context }): Promise<ActionResult> => {
    // O filtro por estágio impede rebaixar quem já avançou no funil (cliente, assinante).
    const { error, count } = await context.supabase
      .from("crm_contacts")
      .update({ stage: data.stage }, { count: "exact" })
      .eq("id", data.id)
      .in("stage", [...EDITABLE_STAGES]);
    if (error) {
      console.error("updateLeadStage: falha", { code: error.code });
      if (error.code === "42501") throw new Response(AUTH_ERROR_CODES.forbidden, { status: 403 });
      return { ok: false, message: "Não foi possível mudar o estágio. Tente de novo." };
    }
    if (!count) return { ok: false, message: "Lead não encontrado ou já avançou no funil." };
    return { ok: true };
  });
