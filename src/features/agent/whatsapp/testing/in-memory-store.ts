import type { AttentionReason, LeadStage } from "@/shared/lead-stage";
import { shouldAdvanceStatus } from "../../domain/whatsapp/events";
import type {
  ConnectionRecord,
  ContactRecord,
  ConversationRecord,
  StoredMessage,
  WhatsappStore,
} from "../store";

export type MemoryLead = {
  id: string;
  stage: LeadStage;
  attention: AttentionReason | null;
  replying: boolean;
  reopened: number;
};
type Contact = ContactRecord & { connectionId: number };
type Message = StoredMessage & {
  conversationId: string;
  createdAt: Date;
  errorCode: string | null;
};

/** Fake de memória da porta de persistência, para testar webhook e resposta sem banco. */
export function createInMemoryStore(initial: { connection: ConnectionRecord; now?: () => Date }) {
  const now = initial.now ?? (() => new Date());
  const connection = { ...initial.connection };
  const contacts: Contact[] = [];
  const conversations = new Map<string, ConversationRecord & { contactId: string }>();
  const messages: Message[] = [];
  /** Leads por id do contato. */
  const leads = new Map<string, MemoryLead>();
  let nextMessageId = 1;
  let nextRowId = 1;

  const conversationOf = (id: string) => {
    const found = [...conversations.values()].find((c) => c.id === id);
    if (!found) throw new Error(`conversa ${id} inexistente`);
    return found;
  };
  const push = (conversationId: string, fields: Omit<StoredMessage, "id">, errorCode = null) => {
    const message: Message = {
      ...fields,
      id: nextMessageId++,
      conversationId,
      createdAt: now(),
      errorCode,
    };
    messages.push(message);
    return message;
  };
  const view = ({ id, wamid, direction, origin, kind, body, status }: Message): StoredMessage => ({
    id,
    wamid,
    direction,
    origin,
    kind,
    body,
    status,
  });

  const store: WhatsappStore = {
    async ensureLead(contactId) {
      let lead = leads.get(contactId);
      if (!lead) {
        lead = {
          id: `lead-${nextRowId++}`,
          stage: "new",
          attention: null,
          replying: false,
          reopened: 0,
        };
        leads.set(contactId, lead);
      } else if (lead.stage === "closed") {
        lead.stage = "new";
        lead.attention = null;
        lead.reopened += 1;
      }
      return { id: lead.id, stage: lead.stage };
    },
    async setLeadAttention(leadId, reason) {
      const lead = [...leads.values()].find((l) => l.id === leadId);
      if (lead) lead.attention = reason;
    },
    async setLeadAgentReplying(leadId, replying) {
      const lead = [...leads.values()].find((l) => l.id === leadId);
      if (lead) lead.replying = replying;
    },
    async findConnectionByPhoneNumberId(phoneNumberId) {
      return connection.phoneNumberId === phoneNumberId ? { ...connection } : null;
    },
    async setConnectionStatusByWaba(wabaId, status) {
      if (connection.wabaId === wabaId) connection.status = status;
    },
    async upsertContact({ connectionId, bsuid, phone, name }) {
      const existing = contacts.find(
        (c) =>
          c.connectionId === connectionId &&
          ((bsuid && c.bsuid === bsuid) || (phone && c.phone === phone)),
      );
      if (existing) {
        if (bsuid) existing.bsuid = bsuid;
        if (phone) existing.phone = phone;
        return { ...existing };
      }
      const contact: Contact = {
        id: `contact-${nextRowId++}`,
        connectionId,
        bsuid: bsuid ?? phone ?? "",
        phone,
        optedOut: false,
        noticeSentAt: null,
      };
      void name;
      contacts.push(contact);
      return { ...contact };
    },
    async replaceContactBsuid({ connectionId, previousBsuid, bsuid, phone }) {
      const contact = contacts.find(
        (c) => c.connectionId === connectionId && c.bsuid === previousBsuid,
      );
      if (!contact) return;
      if (bsuid) contact.bsuid = bsuid;
      if (phone) contact.phone = phone;
    },
    async setContactFlags(contactId, flags) {
      const contact = contacts.find((c) => c.id === contactId);
      if (!contact) return;
      if (flags.optedOutAt !== undefined) contact.optedOut = flags.optedOutAt !== null;
      if (flags.noticeSentAt) contact.noticeSentAt = flags.noticeSentAt;
    },
    async touchConversation({ contactId, at, inbound }) {
      let conversation = conversations.get(contactId);
      if (!conversation) {
        conversation = {
          id: `conversation-${nextRowId++}`,
          contactId,
          pausedUntil: null,
          lastInboundAt: null,
        };
        conversations.set(contactId, conversation);
      }
      if (inbound) conversation.lastInboundAt = at;
      return { ...conversation };
    },
    async pauseAgent(conversationId, until) {
      conversationOf(conversationId).pausedUntil = until.toISOString();
    },
    async insertMessage(input) {
      const duplicate = input.wamid ? messages.find((m) => m.wamid === input.wamid) : undefined;
      if (duplicate) return { inserted: false, message: view(duplicate) };
      const message = push(input.conversationId, {
        wamid: input.wamid,
        direction: input.direction,
        origin: input.origin,
        kind: input.kind,
        body: input.body,
        status: input.status,
      });
      return { inserted: true, message: view(message) };
    },
    async updateMessageStatus(wamid, status, errorCode) {
      const message = messages.find((m) => m.wamid === wamid);
      if (!message || !shouldAdvanceStatus(message.status, status)) return;
      message.status = status;
      message.errorCode = errorCode;
    },
    async getReplyContext(messageId) {
      const message = messages.find((m) => m.id === messageId);
      if (!message) return null;
      const conversation = conversationOf(message.conversationId);
      const contact = contacts.find((c) => c.id === conversation.contactId);
      if (!contact) return null;
      const lead = leads.get(contact.id) ?? (await store.ensureLead(contact.id));
      return {
        lead,
        message: view(message),
        conversation: { ...conversation },
        contact: { ...contact },
        connection: { ...connection },
      };
    },
    async markInbound(messageId, status, errorCode) {
      const message = messages.find((m) => m.id === messageId);
      if (!message) return;
      message.status = status;
      message.errorCode = errorCode ?? null;
    },
    async listRecentMessages(conversationId, limit) {
      return messages
        .filter((m) => m.conversationId === conversationId)
        .slice(-limit)
        .map(view);
    },
    async countAgentMessagesSince(conversationId, since) {
      return messages.filter(
        (m) =>
          m.conversationId === conversationId &&
          m.origin === "agent" &&
          m.status !== "failed" &&
          m.createdAt >= since,
      ).length;
    },
    async hasAgentBodySince(conversationId, body, since) {
      return messages.some(
        (m) =>
          m.conversationId === conversationId &&
          m.origin === "agent" &&
          m.body === body &&
          m.status !== "failed" &&
          m.createdAt >= since,
      );
    },
    async failPendingAgentMessages(conversationId, errorCode) {
      const pending = messages.filter(
        (m) =>
          m.conversationId === conversationId &&
          m.origin === "agent" &&
          m.status === "pending" &&
          m.wamid === null,
      );
      for (const message of pending) {
        message.status = "failed";
        message.errorCode = errorCode;
      }
      return pending.length;
    },
    async insertPendingOutbound(conversationId, bodies) {
      return bodies.map((body) => ({
        id: push(conversationId, {
          wamid: null,
          direction: "out",
          origin: "agent",
          kind: "text",
          body,
          status: "pending",
        }).id,
      }));
    },
    async completeOutbound(id, result) {
      const message = messages.find((m) => m.id === id);
      if (!message) return;
      if ("wamid" in result) {
        message.wamid = result.wamid;
        message.status = "sent";
      } else {
        message.status = "failed";
        message.errorCode = result.errorCode;
      }
    },
  };

  return {
    store,
    connection,
    contacts,
    conversations,
    leads,
    messages,
    /** Mensagens do agente, em ordem, para asserts. */
    agentMessages: () => messages.filter((m) => m.origin === "agent"),
  };
}
