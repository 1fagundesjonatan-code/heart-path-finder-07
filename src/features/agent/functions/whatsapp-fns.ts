import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireRole } from "@/features/auth/functions/require-role";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import { STAFF_ROLES } from "@/shared/roles";
import {
  completeManualConnection,
  completeSignup,
  ConnectionError,
  disconnectConnection,
  readConnectionStatus,
  refreshConnection,
  type ConnectionDeps,
  type ConnectionStatus,
  type ManualConnectionResult,
} from "../whatsapp/connection.server";
import { getMetaEnv, getTokenEncryptionKey } from "../whatsapp/env.server";
import { createGraphClient } from "../whatsapp/graph-client.server";

export type { ConnectionStatus };

const ADMIN = ["admin"] as const;
const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;
const MESSAGES_LIMIT = 500;
const PREVIEW_CHARS = 120;

const signupSchema = z.object({
  code: z.string().trim().min(1).max(2000),
  wabaId: z.string().trim().min(1).max(64).optional(),
  phoneNumberId: z.string().trim().min(1).max(64).optional(),
  /** Payload cru do evento da sessão do popup; só `waba_id` e `phone_number_id` são usados. */
  sessionInfo: z.record(z.string(), z.unknown()).optional(),
});
const manualConnectionSchema = z.object({
  wabaId: z
    .string()
    .trim()
    .regex(/^\d{5,32}$/),
  phoneNumberId: z
    .string()
    .trim()
    .regex(/^\d{5,32}$/),
  accessToken: z.string().trim().min(20).max(1000),
});
const agentSettingsSchema = z.object({
  agentEnabled: z.boolean(),
  allowlist: z.array(z.string().max(40)).max(50),
});
const listSchema = z.object({
  after: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
});
const idSchema = z.object({ id: z.string().uuid() });
const pausedSchema = z.object({ id: z.string().uuid(), paused: z.boolean() });

export type WhatsappConversationSummary = {
  id: string;
  contactName: string | null;
  phone: string | null;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  pausedUntil: string | null;
  optedOut: boolean;
  unreadCount?: number;
};

export type WhatsappMessageItem = {
  id: number;
  direction: "in" | "out" | "echo";
  author: "agent" | "human" | "contact";
  kind: "text" | "audio" | "image" | "other";
  body: string | null;
  status: string;
  createdAt: string;
};

function connectionDeps(): ConnectionDeps {
  const meta = getMetaEnv();
  return {
    admin: createServiceRoleClient(),
    graph: createGraphClient({
      version: meta.META_GRAPH_VERSION,
      appId: meta.META_APP_ID,
      appSecret: meta.META_APP_SECRET,
    }),
    encryptionKey: getTokenEncryptionKey(),
  };
}

/** Erro de domínio já vem em pt-BR e vai para a UI; o resto vira mensagem genérica e fica no log. */
function surface(scope: string, error: unknown, fallback: string): never {
  if (error instanceof ConnectionError) throw error;
  console.error(`${scope}: falha`, {
    name: error instanceof Error ? error.name : "unknown",
    code: (error as { code?: string } | null)?.code,
  });
  throw new Error(fallback, { cause: error });
}

const pick = (info: Record<string, unknown> | undefined, ...keys: string[]) => {
  for (const key of keys) {
    const value = info?.[key];
    if (typeof value === "string" && value) return value;
  }
  return undefined;
};

export const getEmbeddedSignupConfigFn = createServerFn({ method: "GET" })
  .middleware([requireRole(ADMIN)])
  .handler(async (): Promise<{ appId: string; configId: string; graphVersion: string }> => {
    try {
      const env = getMetaEnv();
      return {
        appId: env.META_APP_ID,
        configId: env.META_CONFIG_ID,
        graphVersion: env.META_GRAPH_VERSION,
      };
    } catch (error) {
      return surface(
        "getEmbeddedSignupConfig",
        error,
        "A integração com a Meta não está configurada.",
      );
    }
  });

export const completeEmbeddedSignupFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => signupSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true; connection: ConnectionStatus }> => {
    try {
      const connection = await completeSignup(
        connectionDeps(),
        {
          code: data.code,
          wabaId: data.wabaId ?? pick(data.sessionInfo, "waba_id", "wabaId"),
          phoneNumberId:
            data.phoneNumberId ?? pick(data.sessionInfo, "phone_number_id", "phoneNumberId"),
        },
        context.userId,
      );
      return { ok: true, connection };
    } catch (error) {
      return surface("completeEmbeddedSignup", error, "Não foi possível concluir a conexão.");
    }
  });

export const connectWhatsappManuallyFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => manualConnectionSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true } & ManualConnectionResult> => {
    try {
      const result = await completeManualConnection(connectionDeps(), data, context.userId);
      return { ok: true, ...result };
    } catch (error) {
      return surface("connectWhatsappManually", error, "Não foi possível concluir a conexão.");
    }
  });

export const getWhatsappStatusFn = createServerFn({ method: "GET" })
  .middleware([requireRole(STAFF_ROLES)])
  .handler(async ({ context }): Promise<ConnectionStatus | null> => {
    try {
      return await readConnectionStatus(context.supabase);
    } catch (error) {
      return surface(
        "getWhatsappStatus",
        error,
        "Não foi possível carregar a conexão do WhatsApp.",
      );
    }
  });

export const refreshWhatsappStatusFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .handler(async (): Promise<ConnectionStatus> => {
    try {
      return await refreshConnection(connectionDeps());
    } catch (error) {
      return surface("refreshWhatsappStatus", error, "Não foi possível atualizar o status.");
    }
  });

export const disconnectWhatsappFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .handler(async (): Promise<{ ok: true; connection: ConnectionStatus }> => {
    try {
      return { ok: true, connection: await disconnectConnection(connectionDeps()) };
    } catch (error) {
      return surface("disconnectWhatsapp", error, "Não foi possível desconectar.");
    }
  });

export const updateAgentSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => agentSettingsSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true; connection: ConnectionStatus }> => {
    const { error } = await context.supabase.rpc("whatsapp_update_agent_settings", {
      p_agent_enabled: data.agentEnabled,
      p_allowlist: data.allowlist,
    });
    if (error) {
      if (error.code === "22023") {
        throw new Error(
          data.agentEnabled
            ? "Só é possível ligar o agente com o WhatsApp conectado e telefones de teste válidos (8 a 15 dígitos)."
            : "Telefones de teste inválidos (8 a 15 dígitos, com DDI).",
        );
      }
      if (error.code === "P0002")
        throw new Error("Conecte um número antes de configurar o agente.");
      return surface("updateAgentSettings", error, "Não foi possível salvar as configurações.");
    }
    const connection = await readConnectionStatus(context.supabase);
    if (!connection) throw new Error("Conecte um número antes de configurar o agente.");
    return { ok: true, connection };
  });

type ConversationRow = {
  id: string;
  last_message_at: string;
  agent_paused_until: string | null;
  whatsapp_contacts: {
    display_name: string | null;
    username: string | null;
    phone: string | null;
    opted_out_at: string | null;
  };
  whatsapp_messages: { body: string | null; kind: string }[];
};

const KIND_PREVIEW: Record<string, string> = { audio: "Áudio", image: "Imagem", other: "Mensagem" };

function toSummary(row: ConversationRow): WhatsappConversationSummary {
  const last = row.whatsapp_messages[0];
  const preview = last?.body?.replace(/\s+/g, " ").trim().slice(0, PREVIEW_CHARS);
  const contact = row.whatsapp_contacts;
  return {
    id: row.id,
    contactName: contact.display_name ?? contact.username,
    phone: contact.phone,
    lastMessageAt: row.last_message_at,
    lastMessagePreview: preview || (last ? (KIND_PREVIEW[last.kind] ?? null) : null),
    pausedUntil:
      row.agent_paused_until && new Date(row.agent_paused_until).getTime() > Date.now()
        ? row.agent_paused_until
        : null,
    optedOut: contact.opted_out_at !== null,
  };
}

/** Paginado por cursor: `after` é o id da última conversa da página anterior. */
export const listWhatsappConversationsFn = createServerFn({ method: "GET" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => listSchema.parse(data ?? {}))
  .handler(async ({ data, context }): Promise<WhatsappConversationSummary[]> => {
    const { supabase } = context;
    let query = supabase
      .from("whatsapp_conversations")
      .select(
        "id, last_message_at, agent_paused_until, whatsapp_contacts!inner(display_name, username, phone, opted_out_at), whatsapp_messages(body, kind)",
      )
      .order("last_message_at", { ascending: false })
      .order("id", { ascending: false })
      .order("id", { ascending: false, referencedTable: "whatsapp_messages" })
      .limit(1, { referencedTable: "whatsapp_messages" })
      .limit(data.limit ?? DEFAULT_PAGE_SIZE);

    if (data.after) {
      const cursor = await supabase
        .from("whatsapp_conversations")
        .select("last_message_at")
        .eq("id", data.after)
        .maybeSingle();
      if (cursor.error)
        return surface(
          "listWhatsappConversations",
          cursor.error,
          "Não foi possível carregar as conversas.",
        );
      if (cursor.data) {
        const at = cursor.data.last_message_at;
        query = query.or(
          `last_message_at.lt.${at},and(last_message_at.eq.${at},id.lt.${data.after})`,
        );
      }
    }

    const { data: rows, error } = await query.returns<ConversationRow[]>();
    if (error)
      return surface("listWhatsappConversations", error, "Não foi possível carregar as conversas.");
    return rows.map(toSummary);
  });

export const getWhatsappConversationFn = createServerFn({ method: "GET" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => idSchema.parse(data))
  .handler(async ({ data, context }): Promise<WhatsappMessageItem[]> => {
    const { data: rows, error } = await context.supabase
      .from("whatsapp_messages")
      .select("id, direction, origin, kind, body, status, created_at")
      .eq("conversation_id", data.id)
      .order("id", { ascending: false })
      .limit(MESSAGES_LIMIT);
    if (error)
      return surface("getWhatsappConversation", error, "Não foi possível abrir a conversa.");

    return [...rows].reverse().map((row): WhatsappMessageItem => {
      const inbound = row.direction === "in";
      const fromApp = row.origin === "business_app";
      return {
        id: row.id,
        direction: inbound ? "in" : fromApp ? "echo" : "out",
        author: inbound ? "contact" : row.origin === "agent" ? "agent" : "human",
        kind:
          row.kind === "audio" || row.kind === "image" || row.kind === "other" ? row.kind : "text",
        body: row.body,
        status: row.status,
        createdAt: row.created_at,
      };
    });
  });

export const setConversationPausedFn = createServerFn({ method: "POST" })
  .middleware([requireRole(ADMIN)])
  .inputValidator((data: unknown) => pausedSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { error } = await context.supabase.rpc("whatsapp_set_agent_paused", {
      p_conversation_id: data.id,
      p_paused: data.paused,
    });
    if (error?.code === "P0002") throw new Error("Conversa não encontrada.");
    if (error) return surface("setConversationPaused", error, "Não foi possível alterar a pausa.");
    return { ok: true };
  });
