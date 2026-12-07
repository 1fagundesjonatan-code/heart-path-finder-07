import type { AttentionReason, ClosedReason, LeadStage } from "@/shared/lead-stage";

export type LeadCard = {
  id: string;
  stage: LeadStage;
  contactName: string | null;
  phone: string | null;
  desiredSpecialty: string | null;
  stageChangedAt: string;
  assignedProfessionalId: string | null;
  professionalName: string | null;
  needsAttention: boolean;
  attentionReason: AttentionReason | null;
  conversationId: string | null;
  optedOut: boolean;
  lastMessageAt: string | null;
  lastMessageDirection: "in" | "out" | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  agentReplyingSince: string | null;
};

export type LeadEvent = {
  id: number;
  eventType: string;
  fromStage: LeadStage | null;
  toStage: LeadStage | null;
  actor: "agent" | "user" | "system";
  note: string | null;
  createdAt: string;
};

/** Mesmo formato do item da lista de conversas do inbox do WhatsApp. */
export type LeadConversation = {
  id: string;
  contactName: string | null;
  phone: string | null;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  pausedUntil: string | null;
  optedOut: boolean;
};

export type LeadDetail = LeadCard & {
  qualificationSummary: string | null;
  closedReason: ClosedReason | null;
  events: LeadEvent[];
  conversation: LeadConversation | null;
};

export type LeadList = { leads: LeadCard[]; truncated: boolean };

export type ActionResult = { ok: true } | { ok: false; message: string };
