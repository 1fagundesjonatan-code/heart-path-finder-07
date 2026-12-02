import { timingSafeEqual } from "node:crypto";
import { inngest } from "@/integrations/inngest/client";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import { WHATSAPP_MESSAGE_RECEIVED_EVENT } from "../domain/whatsapp/events";
import { parseWebhook } from "../domain/whatsapp/payload";
import { handleWebhookEvents, type WebhookDeps } from "./handle-webhook.server";
import { createSupabaseStore } from "./supabase-store.server";

const text = (body: string, status: number) => new Response(body, { status });

function sameSecret(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** GET de verificação da Meta: devolve `hub.challenge` em texto puro se o token confere. */
export function answerVerification(url: URL, verifyToken: string): Response {
  const params = url.searchParams;
  const challenge = params.get("hub.challenge");
  const token = params.get("hub.verify_token");
  if (params.get("hub.mode") !== "subscribe" || !challenge || !token) return text("", 403);
  return sameSecret(token, verifyToken) ? text(challenge, 200) : text("", 403);
}

function productionDeps(): WebhookDeps {
  return {
    store: createSupabaseStore(createServiceRoleClient()),
    enqueue: async ({ wamid, messageId, conversationId }) => {
      await inngest.send({
        id: wamid,
        name: WHATSAPP_MESSAGE_RECEIVED_EVENT,
        data: { messageId, conversationId },
      });
    },
  };
}

/**
 * Corpo já autenticado (assinatura verificada pela rota). Responde 200 quando tudo foi gravado e
 * 500 se algum evento falhou: o handler é idempotente (wamid único), então o retry da Meta é seguro.
 */
export async function handleVerifiedWebhook(
  body: Uint8Array,
  makeDeps: () => WebhookDeps = productionDeps,
): Promise<Response> {
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return text("", 400);
  }
  const events = parseWebhook(payload);
  if (events.length === 0) return text("", 200);

  const { failed } = await handleWebhookEvents(events, makeDeps());
  return text("", failed > 0 ? 500 : 200);
}
