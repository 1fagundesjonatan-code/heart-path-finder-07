import type { AttentionReason, LeadStage } from "@/shared/lead-stage";
import type { MessageStatus } from "../domain/whatsapp/events";

export type ConnectionRecord = {
  id: number;
  status: string;
  wabaId: string;
  phoneNumberId: string;
  tokenCiphertext: string;
  agentEnabled: boolean;
  allowlist: string[];
};

export type ContactRecord = {
  id: string;
  bsuid: string;
  phone: string | null;
  optedOut: boolean;
  noticeSentAt: string | null;
};

export type ConversationRecord = {
  id: string;
  pausedUntil: string | null;
  lastInboundAt: string | null;
};

export type StoredMessage = {
  id: number;
  wamid: string | null;
  direction: "in" | "out";
  origin: "customer" | "agent" | "business_app" | "history";
  kind: "text" | "audio" | "image" | "other";
  body: string | null;
  status: string;
};

export type NewMessage = {
  conversationId: string;
  wamid: string | null;
  direction: "in" | "out";
  origin: StoredMessage["origin"];
  kind: StoredMessage["kind"];
  body: string | null;
  status: MessageStatus;
  waTimestamp: string | null;
};

export type LeadRecord = { id: string; stage: LeadStage };

export type ReplyContext = {
  message: StoredMessage;
  conversation: ConversationRecord;
  contact: ContactRecord;
  connection: ConnectionRecord;
  lead: LeadRecord;
};

/**
 * Porta de persistência do canal WhatsApp. A implementação real usa service role (webhook e jobs
 * não têm sessão de usuário); os testes usam uma versão em memória.
 */
export type WhatsappStore = {
  findConnectionByPhoneNumberId(phoneNumberId: string): Promise<ConnectionRecord | null>;
  setConnectionStatusByWaba(
    wabaId: string,
    status: "disconnected" | "needs_reconnect",
  ): Promise<void>;

  /** Acha por BSUID, depois por telefone; cria se não existir. Atualiza telefone, nome e BSUID novos. */
  upsertContact(input: {
    connectionId: number;
    bsuid: string | null;
    phone: string | null;
    name: string | null;
  }): Promise<ContactRecord>;
  replaceContactBsuid(input: {
    connectionId: number;
    previousBsuid: string;
    bsuid: string | null;
    phone: string | null;
  }): Promise<void>;
  setContactFlags(
    contactId: string,
    flags: { optedOutAt?: string | null; noticeSentAt?: string },
  ): Promise<void>;

  /** Garante a conversa do contato e atualiza `last_message_at` (e `last_inbound_at` se for entrada). */
  touchConversation(input: {
    contactId: string;
    at: string;
    inbound: boolean;
  }): Promise<ConversationRecord>;
  pauseAgent(conversationId: string, until: Date): Promise<void>;

  /** `inserted: false` quando o wamid já existia (duplicata); `message` é a linha existente. */
  insertMessage(input: NewMessage): Promise<{ inserted: boolean; message: StoredMessage }>;
  updateMessageStatus(
    wamid: string,
    status: MessageStatus,
    errorCode: string | null,
  ): Promise<void>;

  /** Cria o lead do contato; reabre limpo, em `new`, se estava encerrado. Idempotente. */
  ensureLead(contactId: string): Promise<LeadRecord>;
  setLeadAttention(leadId: string, reason: AttentionReason | null): Promise<void>;
  /** Liga/desliga o indicador "Mentor respondendo" do card. Não pode barrar a resposta: quem chama trata a falha. */
  setLeadAgentReplying(leadId: string, replying: boolean): Promise<void>;

  getReplyContext(messageId: number): Promise<ReplyContext | null>;
  markInbound(messageId: number, status: "read" | "skipped", errorCode?: string): Promise<void>;
  listRecentMessages(conversationId: string, limit: number): Promise<StoredMessage[]>;
  countAgentMessagesSince(conversationId: string, since: Date): Promise<number>;
  hasAgentBodySince(conversationId: string, body: string, since: Date): Promise<boolean>;
  /** Linhas 'pending' sem wamid de tentativas interrompidas viram 'failed'. Devolve quantas. */
  failPendingAgentMessages(conversationId: string, errorCode: string): Promise<number>;
  insertPendingOutbound(conversationId: string, bodies: string[]): Promise<{ id: number }[]>;
  completeOutbound(id: number, result: { wamid: string } | { errorCode: string }): Promise<void>;
};
