import { z } from "zod";

export type ContactRef = { bsuid: string | null; phone: string | null };
export type MessageKind = "text" | "audio" | "image" | "other";

export type InboundMessage = {
  wamid: string;
  contact: ContactRef;
  contactName: string | null;
  kind: MessageKind;
  text: string | null;
  sentAt: string | null;
};

export type HistoryMessage = InboundMessage & { fromBusiness: boolean };

export type WebhookEvent =
  | ({ type: "message"; phoneNumberId: string } & InboundMessage)
  | {
      type: "system_user_changed";
      phoneNumberId: string;
      previousUserId: string;
      userId: string | null;
      phone: string | null;
    }
  | {
      type: "status";
      phoneNumberId: string;
      wamid: string;
      status: "sent" | "delivered" | "read" | "failed";
      errorCode: string | null;
      sentAt: string | null;
    }
  | {
      type: "echo";
      phoneNumberId: string;
      wamid: string;
      to: ContactRef;
      text: string | null;
      sentAt: string | null;
    }
  | {
      type: "history";
      phoneNumberId: string;
      chunkOrder: number | null;
      progress: number | null;
      errorCode: string | null;
      messages: HistoryMessage[];
    }
  | {
      type: "contact_sync";
      phoneNumberId: string;
      contacts: { phone: string; name: string | null; action: "add" | "remove" }[];
    }
  | {
      type: "account";
      wabaId: string;
      phoneNumberId: string | null;
      event: "PARTNER_REMOVED" | "ACCOUNT_OFFBOARDED" | "ACCOUNT_RECONNECTED";
    };

const idLike = z.union([z.string(), z.number()]).transform(String);
const str = idLike.pipe(z.string().min(1));
const optStr = idLike.optional();
const optNum = z.union([z.string(), z.number()]).pipe(z.coerce.number()).optional();
const loose = <T extends z.ZodRawShape>(shape: T) => z.object(shape).passthrough();
const errors = z.array(loose({ code: optStr })).optional();

const messageSchema = loose({
  id: str,
  from: optStr,
  from_user_id: optStr,
  timestamp: optStr,
  type: optStr,
  text: loose({ body: z.string().optional() }).optional(),
  system: loose({
    previous_user_id: optStr,
    user_id: optStr,
    new_user_id: optStr,
    wa_id: optStr,
  }).optional(),
  history_context: loose({ status: optStr }).optional(),
});

const contactSchema = loose({
  wa_id: optStr,
  user_id: optStr,
  profile: loose({ name: optStr }).optional(),
});

const statusSchema = loose({
  id: str,
  status: z.enum(["sent", "delivered", "read", "failed"]),
  timestamp: optStr,
  errors,
});

const echoSchema = loose({
  id: str,
  to: optStr,
  to_user_id: optStr,
  timestamp: optStr,
  text: loose({ body: z.string().optional() }).optional(),
});

const historySchema = loose({
  metadata: loose({ chunk_order: optNum, progress: optNum }).optional(),
  errors,
  threads: z.array(z.unknown()).optional(),
});

const threadSchema = loose({ messages: z.array(z.unknown()).optional() });

const stateSyncSchema = loose({
  type: optStr,
  action: optStr,
  contact: loose({ full_name: optStr, first_name: optStr, phone_number: optStr }).optional(),
});

const list = z.array(z.unknown()).optional();

const valueSchema = loose({
  metadata: loose({ phone_number_id: optStr }).optional(),
  contacts: list,
  messages: list,
  statuses: list,
  message_echoes: list,
  history: list,
  state_sync: list,
  event: optStr,
  waba_info: loose({ waba_id: optStr }).optional(),
});

const changeSchema = loose({ field: optStr, value: z.unknown() });
const rootSchema = loose({ entry: list });
const entrySchema = loose({ id: optStr, changes: list });

const ACCOUNT_EVENTS = ["PARTNER_REMOVED", "ACCOUNT_OFFBOARDED", "ACCOUNT_RECONNECTED"] as const;

type Value = z.infer<typeof valueSchema>;
type Contact = z.infer<typeof contactSchema>;
type Message = z.infer<typeof messageSchema>;

function each<S extends z.ZodTypeAny>(
  schema: S,
  items: readonly unknown[] | undefined,
): z.infer<S>[] {
  const out: z.infer<S>[] = [];
  for (const item of items ?? []) {
    const parsed = schema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

function toIso(seconds: string | undefined): string | null {
  const ms = Number(seconds) * 1000;
  return seconds && Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function kindOf(type: string | undefined, text: string | null): MessageKind {
  if (type === "text") return text ? "text" : "other";
  return type === "audio" || type === "image" ? type : "other";
}

const bodyOf = (text: { body?: string } | undefined) => (text?.body?.trim() ? text.body : null);

function findContact(contacts: Contact[], phone?: string, bsuid?: string): Contact | undefined {
  const match = contacts.find(
    (c) => (phone && c.wa_id === phone) || (bsuid && c.user_id === bsuid),
  );
  return match ?? (contacts.length === 1 ? contacts[0] : undefined);
}

function toInbound(message: Message, contacts: Contact[]): InboundMessage | null {
  const contact = findContact(contacts, message.from, message.from_user_id);
  const ref: ContactRef = {
    phone: message.from ?? contact?.wa_id ?? null,
    bsuid: message.from_user_id ?? contact?.user_id ?? null,
  };
  if (!ref.phone && !ref.bsuid) return null;
  const text = bodyOf(message.text);
  return {
    wamid: message.id,
    contact: ref,
    contactName: contact?.profile?.name ?? null,
    kind: kindOf(message.type, text),
    text,
    sentAt: toIso(message.timestamp),
  };
}

function parseMessages(phoneNumberId: string, value: Value): WebhookEvent[] {
  const contacts = each(contactSchema, value.contacts);
  const events: WebhookEvent[] = [];

  for (const message of each(messageSchema, value.messages)) {
    const system = message.system;
    if (message.type === "system" && system?.previous_user_id) {
      events.push({
        type: "system_user_changed",
        phoneNumberId,
        previousUserId: system.previous_user_id,
        userId: system.new_user_id ?? system.user_id ?? null,
        phone: system.wa_id ?? null,
      });
      continue;
    }
    const inbound = toInbound(message, contacts);
    if (inbound) events.push({ type: "message", phoneNumberId, ...inbound });
  }

  for (const status of each(statusSchema, value.statuses)) {
    events.push({
      type: "status",
      phoneNumberId,
      wamid: status.id,
      status: status.status,
      errorCode: status.errors?.[0]?.code ?? null,
      sentAt: toIso(status.timestamp),
    });
  }
  return events;
}

function parseEchoes(phoneNumberId: string, value: Value): WebhookEvent[] {
  return each(echoSchema, value.message_echoes).flatMap((echo): WebhookEvent[] => {
    const to: ContactRef = { phone: echo.to ?? null, bsuid: echo.to_user_id ?? null };
    if (!to.phone && !to.bsuid) return [];
    return [
      {
        type: "echo",
        phoneNumberId,
        wamid: echo.id,
        to,
        text: bodyOf(echo.text),
        sentAt: toIso(echo.timestamp),
      },
    ];
  });
}

function parseHistory(phoneNumberId: string, value: Value): WebhookEvent[] {
  return each(historySchema, value.history).map((chunk): WebhookEvent => {
    const messages = each(threadSchema, chunk.threads).flatMap((thread) =>
      each(messageSchema, thread.messages).flatMap((message): HistoryMessage[] => {
        const inbound = toInbound(message, []);
        const fromBusiness = message.history_context?.status === "sent";
        return inbound ? [{ ...inbound, fromBusiness }] : [];
      }),
    );
    return {
      type: "history",
      phoneNumberId,
      chunkOrder: chunk.metadata?.chunk_order ?? null,
      progress: chunk.metadata?.progress ?? null,
      errorCode: chunk.errors?.[0]?.code ?? null,
      messages,
    };
  });
}

function parseContactSync(phoneNumberId: string, value: Value): WebhookEvent[] {
  const contacts = each(stateSyncSchema, value.state_sync).flatMap((item) => {
    const phone = item.contact?.phone_number;
    if (item.type !== "contact" || !phone) return [];
    return [
      {
        phone,
        name: item.contact?.full_name ?? item.contact?.first_name ?? null,
        action: item.action === "remove" ? ("remove" as const) : ("add" as const),
      },
    ];
  });
  return contacts.length > 0 ? [{ type: "contact_sync", phoneNumberId, contacts }] : [];
}

function parseChange(entryId: string, change: z.infer<typeof changeSchema>): WebhookEvent[] {
  const parsed = valueSchema.safeParse(change.value);
  if (!parsed.success) return [];
  const value = parsed.data;
  const phoneNumberId = value.metadata?.phone_number_id ?? "";

  switch (change.field) {
    case "messages":
      return [...parseMessages(phoneNumberId, value), ...parseEchoes(phoneNumberId, value)];
    case "smb_message_echoes":
      return parseEchoes(phoneNumberId, value);
    case "history":
      return parseHistory(phoneNumberId, value);
    case "smb_app_state_sync":
      return parseContactSync(phoneNumberId, value);
    case "account_update": {
      const event = ACCOUNT_EVENTS.find((e) => e === value.event);
      const wabaId = value.waba_info?.waba_id ?? entryId;
      if (!event || !wabaId) return [];
      return [{ type: "account", wabaId, phoneNumberId: phoneNumberId || null, event }];
    }
    default:
      return [];
  }
}

/** Normaliza o payload da Meta em eventos. Tolerante: item malformado é descartado, nunca lança. */
export function parseWebhook(payload: unknown): WebhookEvent[] {
  const root = rootSchema.safeParse(payload);
  if (!root.success) return [];

  return each(entrySchema, root.data.entry).flatMap((entry) =>
    each(changeSchema, entry.changes).flatMap((change) => parseChange(entry.id ?? "", change)),
  );
}
