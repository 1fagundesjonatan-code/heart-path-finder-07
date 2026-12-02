export const WHATSAPP_MESSAGE_RECEIVED_EVENT = "whatsapp/message.received";

export type MessageStatus =
  "received" | "pending" | "sent" | "delivered" | "read" | "failed" | "skipped";

const RANK: Partial<Record<MessageStatus, number>> = { pending: 0, sent: 1, delivered: 2, read: 3 };

/** Statuses da Meta podem chegar fora de ordem: nunca retrocede (read não volta a delivered). `failed` sempre vale. */
export function shouldAdvanceStatus(current: string, next: MessageStatus): boolean {
  if (next === "failed") return current !== "failed";
  const from = RANK[current as MessageStatus];
  const to = RANK[next];
  return from !== undefined && to !== undefined && to > from;
}
