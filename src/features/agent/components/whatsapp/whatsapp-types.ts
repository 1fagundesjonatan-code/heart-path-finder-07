import type {
  getWhatsappConversationFn,
  getWhatsappStatusFn,
  listWhatsappConversationsFn,
} from "../../functions/whatsapp-fns";

export type WhatsappStatus = NonNullable<Awaited<ReturnType<typeof getWhatsappStatusFn>>>;
export type WhatsappConversation = Awaited<ReturnType<typeof listWhatsappConversationsFn>>[number];
export type WhatsappMessage = Awaited<ReturnType<typeof getWhatsappConversationFn>>[number];
