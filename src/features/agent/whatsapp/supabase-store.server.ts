import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { AttentionReason } from "@/shared/lead-stage";
import { shouldAdvanceStatus } from "../domain/whatsapp/events";
import type {
  ConnectionRecord,
  ContactRecord,
  ConversationRecord,
  LeadRecord,
  StoredMessage,
  WhatsappStore,
} from "./store";

type Admin = SupabaseClient<Database>;

const UNIQUE_VIOLATION = "23505";
const CONNECTION_COLUMNS =
  "id, status, waba_id, phone_number_id, access_token_ciphertext, agent_enabled, agent_allowlist";
const CONTACT_COLUMNS = "id, bsuid, phone, opted_out_at, notice_sent_at";
const CONVERSATION_COLUMNS = "id, agent_paused_until, last_inbound_at";
const MESSAGE_COLUMNS = "id, wamid, direction, origin, kind, body, status";

function fail(scope: string, error: { code?: string }): never {
  console.error(`whatsapp store: ${scope} falhou`, { code: error.code });
  throw new Error(`Falha de persistência do WhatsApp (${scope})`, { cause: error });
}

type ConnectionRow = {
  id: number;
  status: string;
  waba_id: string;
  phone_number_id: string;
  access_token_ciphertext: string;
  agent_enabled: boolean;
  agent_allowlist: string[];
};
type ContactRow = {
  id: string;
  bsuid: string;
  phone: string | null;
  opted_out_at: string | null;
  notice_sent_at: string | null;
};
type ConversationRow = {
  id: string;
  agent_paused_until: string | null;
  last_inbound_at: string | null;
};
type MessageRow = {
  id: number;
  wamid: string | null;
  direction: string;
  origin: string;
  kind: string;
  body: string | null;
  status: string;
};

const toConnection = (row: ConnectionRow): ConnectionRecord => ({
  id: row.id,
  status: row.status,
  wabaId: row.waba_id,
  phoneNumberId: row.phone_number_id,
  tokenCiphertext: row.access_token_ciphertext,
  agentEnabled: row.agent_enabled,
  allowlist: row.agent_allowlist,
});

const toContact = (row: ContactRow): ContactRecord => ({
  id: row.id,
  bsuid: row.bsuid,
  phone: row.phone,
  optedOut: row.opted_out_at !== null,
  noticeSentAt: row.notice_sent_at,
});

const toConversation = (row: ConversationRow): ConversationRecord => ({
  id: row.id,
  pausedUntil: row.agent_paused_until,
  lastInboundAt: row.last_inbound_at,
});

export function toStoredMessage(row: MessageRow): StoredMessage {
  return {
    id: row.id,
    wamid: row.wamid,
    direction: row.direction === "out" ? "out" : "in",
    origin: row.origin as StoredMessage["origin"],
    kind: row.kind as StoredMessage["kind"],
    body: row.body,
    status: row.status,
  };
}

export function createSupabaseStore(admin: Admin): WhatsappStore {
  async function findContact(connectionId: number, bsuid: string | null, phone: string | null) {
    if (bsuid) {
      const byBsuid = await admin
        .from("whatsapp_contacts")
        .select(CONTACT_COLUMNS)
        .eq("connection_id", connectionId)
        .eq("bsuid", bsuid)
        .maybeSingle();
      if (byBsuid.error) fail("buscar contato", byBsuid.error);
      if (byBsuid.data) return byBsuid.data as ContactRow;
    }
    if (phone) {
      const byPhone = await admin
        .from("whatsapp_contacts")
        .select(CONTACT_COLUMNS)
        .eq("connection_id", connectionId)
        .eq("phone", phone)
        .limit(1)
        .maybeSingle();
      if (byPhone.error) fail("buscar contato", byPhone.error);
      if (byPhone.data) return byPhone.data as ContactRow;
    }
    return null;
  }

  async function messageByWamid(wamid: string): Promise<MessageRow | null> {
    const { data, error } = await admin
      .from("whatsapp_messages")
      .select(MESSAGE_COLUMNS)
      .eq("wamid", wamid)
      .maybeSingle();
    if (error) fail("buscar mensagem", error);
    return data;
  }

  async function ensureLead(contactId: string): Promise<LeadRecord> {
    const { data, error } = await admin.rpc("crm_ensure_lead", { p_contact_id: contactId });
    if (error) fail("garantir lead", error);
    return { id: data.id, stage: data.stage };
  }

  return {
    ensureLead,

    async setLeadAttention(leadId: string, reason: AttentionReason | null) {
      // a função aceita null (limpa), mas o tipo gerado não
      const { error } = await admin.rpc("crm_set_attention", {
        p_lead_id: leadId,
        p_reason: reason as string,
      });
      if (error) fail("marcar atenção do lead", error);
    },

    async setLeadAgentReplying(leadId: string, replying: boolean) {
      const { error } = await admin
        .from("crm_leads")
        .update({ agent_replying_since: replying ? new Date().toISOString() : null })
        .eq("id", leadId);
      if (error) fail("atualizar indicador do agente", error);
    },

    async findConnectionByPhoneNumberId(phoneNumberId) {
      const { data, error } = await admin
        .from("whatsapp_connections")
        .select(CONNECTION_COLUMNS)
        .eq("phone_number_id", phoneNumberId)
        .maybeSingle();
      if (error) fail("buscar conexão", error);
      return data ? toConnection(data) : null;
    },

    async setConnectionStatusByWaba(wabaId, status) {
      const { error } = await admin
        .from("whatsapp_connections")
        .update({ status })
        .eq("waba_id", wabaId)
        .neq("status", "disconnected");
      if (error) fail("atualizar status da conexão", error);
    },

    async upsertContact({ connectionId, bsuid, phone, name }) {
      // Sem BSUID (payload antigo), o telefone faz o papel de chave estável.
      const key = bsuid ?? phone;
      if (!key) throw new Error("Contato sem BSUID nem telefone");

      const existing = await findContact(connectionId, bsuid, phone);
      if (existing) {
        const patch = {
          ...(bsuid && existing.bsuid !== bsuid ? { bsuid } : {}),
          ...(phone && existing.phone !== phone ? { phone } : {}),
          ...(name ? { display_name: name } : {}),
        };
        if (Object.keys(patch).length === 0) return toContact(existing);
        const { data, error } = await admin
          .from("whatsapp_contacts")
          .update(patch)
          .eq("id", existing.id)
          .select(CONTACT_COLUMNS)
          .single();
        if (error) fail("atualizar contato", error);
        return toContact(data);
      }

      const created = await admin
        .from("whatsapp_contacts")
        .insert({ connection_id: connectionId, bsuid: key, phone, display_name: name })
        .select(CONTACT_COLUMNS)
        .single();
      if (created.error?.code === UNIQUE_VIOLATION) {
        const raced = await findContact(connectionId, key, phone);
        if (raced) return toContact(raced);
      }
      if (created.error) fail("criar contato", created.error);
      return toContact(created.data);
    },

    async replaceContactBsuid({ connectionId, previousBsuid, bsuid, phone }) {
      const patch = { ...(bsuid ? { bsuid } : {}), ...(phone ? { phone } : {}) };
      if (Object.keys(patch).length === 0) return;
      const { error } = await admin
        .from("whatsapp_contacts")
        .update(patch)
        .eq("connection_id", connectionId)
        .eq("bsuid", previousBsuid);
      if (error) fail("trocar BSUID", error);
    },

    async setContactFlags(contactId, flags) {
      const patch = {
        ...(flags.optedOutAt !== undefined ? { opted_out_at: flags.optedOutAt } : {}),
        ...(flags.noticeSentAt ? { notice_sent_at: flags.noticeSentAt } : {}),
      };
      const { error } = await admin.from("whatsapp_contacts").update(patch).eq("id", contactId);
      if (error) fail("atualizar contato", error);
    },

    async touchConversation({ contactId, at, inbound }) {
      const patch = { last_message_at: at, ...(inbound ? { last_inbound_at: at } : {}) };
      let existing = await admin
        .from("whatsapp_conversations")
        .select(CONVERSATION_COLUMNS)
        .eq("contact_id", contactId)
        .maybeSingle();
      if (existing.error) fail("buscar conversa", existing.error);

      if (!existing.data) {
        const created = await admin
          .from("whatsapp_conversations")
          .insert({ contact_id: contactId, ...patch })
          .select(CONVERSATION_COLUMNS)
          .single();
        if (!created.error) return toConversation(created.data);
        if (created.error.code !== UNIQUE_VIOLATION) fail("criar conversa", created.error);
        existing = await admin
          .from("whatsapp_conversations")
          .select(CONVERSATION_COLUMNS)
          .eq("contact_id", contactId)
          .maybeSingle();
        if (existing.error || !existing.data) fail("buscar conversa", existing.error ?? {});
      }

      const { data, error } = await admin
        .from("whatsapp_conversations")
        .update(patch)
        .eq("id", existing.data!.id)
        .select(CONVERSATION_COLUMNS)
        .single();
      if (error) fail("atualizar conversa", error);
      return toConversation(data);
    },

    async pauseAgent(conversationId, until) {
      const { error } = await admin
        .from("whatsapp_conversations")
        .update({ agent_paused_until: until.toISOString() })
        .eq("id", conversationId);
      if (error) fail("pausar agente", error);
    },

    async insertMessage(input) {
      const { data, error } = await admin
        .from("whatsapp_messages")
        .insert({
          conversation_id: input.conversationId,
          wamid: input.wamid,
          direction: input.direction,
          origin: input.origin,
          kind: input.kind,
          body: input.body,
          status: input.status,
          wa_timestamp: input.waTimestamp,
        })
        .select(MESSAGE_COLUMNS)
        .single();
      if (!error) return { inserted: true, message: toStoredMessage(data) };
      if (error.code === UNIQUE_VIOLATION && input.wamid) {
        const existing = await messageByWamid(input.wamid);
        if (existing) return { inserted: false, message: toStoredMessage(existing) };
      }
      return fail("gravar mensagem", error);
    },

    async updateMessageStatus(wamid, status, errorCode) {
      const current = await messageByWamid(wamid);
      if (!current || !shouldAdvanceStatus(current.status, status)) return;
      const { error } = await admin
        .from("whatsapp_messages")
        .update({ status, error_code: errorCode })
        .eq("id", current.id);
      if (error) fail("atualizar status", error);
    },

    async getReplyContext(messageId) {
      const { data, error } = await admin
        .from("whatsapp_messages")
        .select(
          `${MESSAGE_COLUMNS}, whatsapp_conversations!inner(${CONVERSATION_COLUMNS}, whatsapp_contacts!inner(${CONTACT_COLUMNS}, whatsapp_connections!inner(${CONNECTION_COLUMNS})))`,
        )
        .eq("id", messageId)
        .maybeSingle();
      if (error) fail("carregar contexto", error);
      if (!data) return null;
      const row = data as unknown as MessageRow & {
        whatsapp_conversations: ConversationRow & {
          whatsapp_contacts: ContactRow & { whatsapp_connections: ConnectionRow };
        };
      };
      const conversation = row.whatsapp_conversations;
      const contact = conversation.whatsapp_contacts;
      const existingLead = await admin
        .from("crm_leads")
        .select("id, stage")
        .eq("whatsapp_contact_id", contact.id)
        .maybeSingle();
      if (existingLead.error) fail("buscar lead", existingLead.error);
      const lead = existingLead.data ?? (await ensureLead(contact.id));
      return {
        lead: { id: lead.id, stage: lead.stage },
        message: toStoredMessage(row),
        conversation: toConversation(conversation),
        contact: toContact(contact),
        connection: toConnection(contact.whatsapp_connections),
      };
    },

    async markInbound(messageId, status, errorCode) {
      const { error } = await admin
        .from("whatsapp_messages")
        .update({ status, error_code: errorCode ?? null })
        .eq("id", messageId);
      if (error) fail("marcar mensagem", error);
    },

    async listRecentMessages(conversationId, limit) {
      const { data, error } = await admin
        .from("whatsapp_messages")
        .select(MESSAGE_COLUMNS)
        .eq("conversation_id", conversationId)
        .order("id", { ascending: false })
        .limit(limit);
      if (error) fail("listar mensagens", error);
      return data.map(toStoredMessage).reverse();
    },

    async countAgentMessagesSince(conversationId, since) {
      const { count, error } = await admin
        .from("whatsapp_messages")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", conversationId)
        .eq("origin", "agent")
        .neq("status", "failed")
        .gte("created_at", since.toISOString());
      if (error) fail("contar respostas", error);
      return count ?? 0;
    },

    async hasAgentBodySince(conversationId, body, since) {
      const { count, error } = await admin
        .from("whatsapp_messages")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", conversationId)
        .eq("origin", "agent")
        .eq("body", body)
        .neq("status", "failed")
        .gte("created_at", since.toISOString());
      if (error) fail("checar aviso", error);
      return (count ?? 0) > 0;
    },

    async failPendingAgentMessages(conversationId, errorCode) {
      const { data, error } = await admin
        .from("whatsapp_messages")
        .update({ status: "failed", error_code: errorCode })
        .eq("conversation_id", conversationId)
        .eq("origin", "agent")
        .eq("status", "pending")
        .is("wamid", null)
        .select("id");
      if (error) fail("limpar pendentes", error);
      return data.length;
    },

    async insertPendingOutbound(conversationId, bodies) {
      const { data, error } = await admin
        .from("whatsapp_messages")
        .insert(
          bodies.map((body) => ({
            conversation_id: conversationId,
            direction: "out",
            origin: "agent",
            kind: "text",
            body,
            status: "pending",
          })),
        )
        .select("id")
        .order("id");
      if (error) fail("gravar saída pendente", error);
      return data;
    },

    async completeOutbound(id, result) {
      const patch =
        "wamid" in result
          ? { wamid: result.wamid, status: "sent", wa_timestamp: new Date().toISOString() }
          : { status: "failed", error_code: result.errorCode };
      const { error } = await admin.from("whatsapp_messages").update(patch).eq("id", id);
      if (error) fail("concluir saída", error);
    },
  };
}
