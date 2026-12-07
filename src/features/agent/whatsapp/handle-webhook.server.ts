import { pauseUntilAfterEcho } from "../domain/whatsapp/gate";
import type { WebhookEvent } from "../domain/whatsapp/payload";
import type { WhatsappStore } from "./store";

export type InboundJob = { wamid: string; messageId: number; conversationId: string };

export type WebhookDeps = {
  store: WhatsappStore;
  /** Enfileira a resposta. O id do evento é o wamid (dedupe do Inngest). */
  enqueue: (job: InboundJob) => Promise<void>;
  now?: () => Date;
};

export type WebhookResult = { handled: number; failed: number };

type Handler<T extends WebhookEvent["type"]> = (
  event: Extract<WebhookEvent, { type: T }>,
  deps: WebhookDeps,
) => Promise<void>;

const handleMessage: Handler<"message"> = async (
  event,
  { store, enqueue, now = () => new Date() },
) => {
  const connection = await store.findConnectionByPhoneNumberId(event.phoneNumberId);
  if (!connection) return;

  const contact = await store.upsertContact({
    connectionId: connection.id,
    bsuid: event.contact.bsuid,
    phone: event.contact.phone,
    name: event.contactName,
  });
  const conversation = await store.touchConversation({
    contactId: contact.id,
    at: event.sentAt ?? now().toISOString(),
    inbound: true,
  });
  const { message } = await store.insertMessage({
    conversationId: conversation.id,
    wamid: event.wamid,
    direction: "in",
    origin: "customer",
    kind: event.kind,
    body: event.text,
    status: "received",
    waTimestamp: event.sentAt,
  });
  // Duplicata ainda sem resposta é reenfileirada: cobre falha do enqueue na entrega anterior.
  if (message.status === "received") {
    // Idempotente: cria o lead ou reabre o encerrado. Antes do enqueue, para o job já achar o lead.
    await store.ensureLead(contact.id);
    await enqueue({ wamid: event.wamid, messageId: message.id, conversationId: conversation.id });
  }
};

const handleEcho: Handler<"echo"> = async (event, { store, now = () => new Date() }) => {
  const connection = await store.findConnectionByPhoneNumberId(event.phoneNumberId);
  if (!connection) return;

  const contact = await store.upsertContact({
    connectionId: connection.id,
    bsuid: event.to.bsuid,
    phone: event.to.phone,
    name: null,
  });
  const at = event.sentAt ?? now().toISOString();
  const conversation = await store.touchConversation({ contactId: contact.id, at, inbound: false });
  const { inserted } = await store.insertMessage({
    conversationId: conversation.id,
    wamid: event.wamid,
    direction: "out",
    origin: "business_app",
    kind: event.text ? "text" : "other",
    body: event.text,
    status: "sent",
    waTimestamp: event.sentAt,
  });
  // A equipe respondeu pelo app: o agente se cala nesta conversa por 12 h.
  if (inserted) await store.pauseAgent(conversation.id, pauseUntilAfterEcho(now()));
};

async function dispatch(event: WebhookEvent, deps: WebhookDeps): Promise<void> {
  const { store } = deps;
  switch (event.type) {
    case "message":
      return handleMessage(event, deps);
    case "echo":
      return handleEcho(event, deps);
    case "status":
      return store.updateMessageStatus(event.wamid, event.status, event.errorCode);
    case "system_user_changed": {
      const connection = await store.findConnectionByPhoneNumberId(event.phoneNumberId);
      if (!connection) return;
      return store.replaceContactBsuid({
        connectionId: connection.id,
        previousBsuid: event.previousUserId,
        bsuid: event.userId,
        phone: event.phone,
      });
    }
    case "account":
      return store.setConnectionStatusByWaba(
        event.wabaId,
        event.event === "ACCOUNT_RECONNECTED" ? "needs_reconnect" : "disconnected",
      );
    // history e contact_sync dependem do job de sincronização, ainda fora desta entrega.
    case "history":
    case "contact_sync":
      return;
  }
}

/** Processa cada evento isoladamente: um item ruim não derruba o lote. Só loga tipo e erro, nunca conteúdo. */
export async function handleWebhookEvents(
  events: readonly WebhookEvent[],
  deps: WebhookDeps,
): Promise<WebhookResult> {
  let failed = 0;
  for (const event of events) {
    try {
      await dispatch(event, deps);
    } catch (error) {
      failed += 1;
      console.error("whatsapp webhook: falha ao processar evento", {
        type: event.type,
        name: error instanceof Error ? error.name : "unknown",
      });
    }
  }
  return { handled: events.length - failed, failed };
}
