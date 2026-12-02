import { formatPhone } from "./allowlist";
import type { WhatsappConversation } from "./whatsapp-types";

export function isPaused(conversation: WhatsappConversation, now: Date): boolean {
  return conversation.pausedUntil !== null && new Date(conversation.pausedUntil) > now;
}

export function conversationTitle(conversation: WhatsappConversation): string {
  if (conversation.contactName) return conversation.contactName;
  return conversation.phone ? formatPhone(conversation.phone) : "Contato sem nome";
}
