import { createServerFn } from "@tanstack/react-start";
import { requireRole } from "@/features/auth/functions/require-role";
import type { AttentionReason, ClosedReason, LeadStage } from "@/shared/lead-stage";
import { mapMoveLeadError } from "../errors";
import { leadIdSchema, moveLeadSchema } from "../schemas";
import type {
  ActionResult,
  LeadCard,
  LeadConversation,
  LeadDetail,
  LeadEvent,
  LeadList,
} from "../types";

const ADMIN = ["admin"] as const;
const LEAD_LIMIT = 500;
const EVENTS_LIMIT = 100;
const PROFESSIONALS_LIMIT = 1000;
const PREVIEW_CHARS = 120;

type ListRow = {
  id: string;
  stage: LeadStage;
  stage_changed_at: string;
  desired_specialty: string | null;
  assigned_professional_id: string | null;
  needs_attention: boolean;
  attention_reason: string | null;
  contact_display_name: string | null;
  contact_phone: string | null;
  contact_username: string | null;
  contact_opted_out_at: string | null;
  conversation_id: string | null;
  last_message_at: string | null;
  last_message_direction: string | null;
  last_message_preview: string | null;
  unread_count: number | null;
  agent_replying_since: string | null;
};

function fail(scope: string, error: { code?: string | null }, message: string): never {
  console.error(`${scope}: falha`, { code: error.code });
  throw new Error(message, { cause: error });
}

function toCard(row: ListRow, professionalNames: Map<string, string>): LeadCard {
  const direction = row.last_message_direction;
  return {
    id: row.id,
    stage: row.stage,
    contactName: row.contact_display_name ?? row.contact_username,
    phone: row.contact_phone,
    desiredSpecialty: row.desired_specialty,
    stageChangedAt: row.stage_changed_at,
    assignedProfessionalId: row.assigned_professional_id,
    professionalName: row.assigned_professional_id
      ? (professionalNames.get(row.assigned_professional_id) ?? null)
      : null,
    needsAttention: row.needs_attention,
    attentionReason: row.attention_reason as AttentionReason | null,
    conversationId: row.conversation_id,
    optedOut: row.contact_opted_out_at !== null,
    lastMessageAt: row.last_message_at,
    lastMessageDirection: direction === "in" || direction === "out" ? direction : null,
    lastMessagePreview: row.last_message_preview,
    unreadCount: Number(row.unread_count ?? 0),
    agentReplyingSince: row.agent_replying_since,
  };
}

/** CRM e conversas são só do admin nesta fase: a RLS e o middleware concordam. */
export const listLeadsFn = createServerFn({ method: "GET" })
  .middleware([requireRole(ADMIN)])
  .handler(async ({ context }): Promise<LeadList> => {
    const [leads, professionals] = await Promise.all([
      context.supabase.rpc("crm_list_leads", { p_limit: LEAD_LIMIT + 1 }).returns<ListRow[]>(),
      context.supabase
        .from("professionals")
        .select("user_id, full_name")
        .limit(PROFESSIONALS_LIMIT),
    ]);
    if (leads.error) fail("listLeads", leads.error, "Não foi possível carregar os leads.");
    if (professionals.error) {
      fail("listLeads", professionals.error, "Não foi possível carregar os leads.");
    }

    const names = new Map(professionals.data.map((p) => [p.user_id, p.full_name]));
    const rows = leads.data;
    return {
      // A RPC já ordena por última atividade (mensagem mais recente, senão criação do lead).
      leads: rows.slice(0, LEAD_LIMIT).map((row) => toCard(row, names)),
      truncated: rows.length > LEAD_LIMIT,
    };
  });

const KIND_PREVIEW: Record<string, string> = { audio: "Áudio", image: "Imagem", other: "Mensagem" };

export const getLeadFn = createServerFn({ method: "GET" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => leadIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<LeadDetail> => {
    const { supabase } = context;
    const message = "Não foi possível abrir o lead.";

    const lead = await supabase
      .from("crm_leads")
      .select(
        "id, stage, stage_changed_at, desired_specialty, assigned_professional_id, needs_attention, attention_reason, qualification_summary, closed_reason, staff_last_read_at, agent_replying_since, whatsapp_contact_id, whatsapp_contacts!inner(display_name, username, phone, opted_out_at)",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (lead.error) fail("getLead", lead.error, message);
    if (!lead.data) throw new Error("Lead não encontrado.");
    const row = lead.data;
    const contact = row.whatsapp_contacts;

    const [professional, conversation, events] = await Promise.all([
      row.assigned_professional_id
        ? supabase
            .from("professionals")
            .select("full_name")
            .eq("user_id", row.assigned_professional_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase
        .from("whatsapp_conversations")
        .select("id, last_message_at, agent_paused_until, whatsapp_messages(body, kind)")
        .eq("contact_id", row.whatsapp_contact_id)
        .order("id", { ascending: false, referencedTable: "whatsapp_messages" })
        .limit(1, { referencedTable: "whatsapp_messages" })
        .maybeSingle(),
      supabase
        .from("crm_lead_events")
        .select("id, event_type, from_stage, to_stage, actor, note, created_at")
        .eq("lead_id", data.id)
        .order("id", { ascending: false })
        .limit(EVENTS_LIMIT),
    ]);
    if (professional.error) fail("getLead", professional.error, message);
    if (conversation.error) fail("getLead", conversation.error, message);
    if (events.error) fail("getLead", events.error, message);

    const optedOut = contact.opted_out_at !== null;
    const contactName = contact.display_name ?? contact.username;

    let leadConversation: LeadConversation | null = null;
    if (conversation.data) {
      const conv = conversation.data;
      const last = conv.whatsapp_messages[0];
      const preview = last?.body?.replace(/\s+/g, " ").trim().slice(0, PREVIEW_CHARS);
      leadConversation = {
        id: conv.id,
        contactName,
        phone: contact.phone,
        lastMessageAt: conv.last_message_at,
        lastMessagePreview: preview || (last ? (KIND_PREVIEW[last.kind] ?? null) : null),
        pausedUntil:
          conv.agent_paused_until && new Date(conv.agent_paused_until).getTime() > Date.now()
            ? conv.agent_paused_until
            : null,
        optedOut,
      };
    }

    return {
      id: row.id,
      stage: row.stage,
      contactName,
      phone: contact.phone,
      desiredSpecialty: row.desired_specialty,
      stageChangedAt: row.stage_changed_at,
      assignedProfessionalId: row.assigned_professional_id,
      professionalName: professional.data?.full_name ?? null,
      needsAttention: row.needs_attention,
      attentionReason: row.attention_reason as AttentionReason | null,
      conversationId: leadConversation?.id ?? null,
      optedOut,
      lastMessageAt: leadConversation?.lastMessageAt ?? null,
      lastMessageDirection: null,
      lastMessagePreview: leadConversation?.lastMessagePreview ?? null,
      unreadCount: 0,
      agentReplyingSince: row.agent_replying_since,
      qualificationSummary: row.qualification_summary,
      closedReason: row.closed_reason as ClosedReason | null,
      events: events.data.map((event): LeadEvent => ({
        id: event.id,
        eventType: event.event_type,
        fromStage: event.from_stage,
        toStage: event.to_stage,
        actor: event.actor === "agent" || event.actor === "system" ? event.actor : "user",
        note: event.note,
        createdAt: event.created_at,
      })),
      conversation: leadConversation,
    };
  });

export const moveLeadFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => moveLeadSchema.parse(data))
  .handler(async ({ data, context }): Promise<ActionResult> => {
    const { error } = await context.supabase.rpc("crm_staff_move_lead", {
      p_lead_id: data.id,
      p_to: data.to,
      p_note: data.note || undefined,
    });
    if (!error) return { ok: true };
    console.error("moveLead: falha", { code: error.code });
    return { ok: false, message: mapMoveLeadError(error) };
  });

export const markLeadReadFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => leadIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<ActionResult> => {
    const { error } = await context.supabase.rpc("crm_mark_lead_read", { p_lead_id: data.id });
    if (!error) return { ok: true };
    console.error("markLeadRead: falha", { code: error.code });
    return { ok: false, message: "Não foi possível marcar como lido." };
  });

export const clearLeadAttentionFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => leadIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<ActionResult> => {
    // O gerador de tipos não marca p_reason como anulável; null limpa o alerta.
    const { error } = await context.supabase.rpc("crm_set_attention", {
      p_lead_id: data.id,
      p_reason: null as unknown as string,
    });
    if (!error) return { ok: true };
    console.error("clearLeadAttention: falha", { code: error.code });
    return { ok: false, message: "Não foi possível limpar o alerta." };
  });
