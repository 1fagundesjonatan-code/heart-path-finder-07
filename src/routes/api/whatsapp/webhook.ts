// public-server-route: assinatura Meta (HMAC SHA-256 do corpo bruto com o app secret) no POST e verify token no GET
import { createFileRoute } from "@tanstack/react-router";
import { verifyMetaSignature } from "@/features/agent/domain/whatsapp/signature";
import { getWebhookEnv } from "@/features/agent/whatsapp/env.server";
import {
  answerVerification,
  handleVerifiedWebhook,
} from "@/features/agent/whatsapp/webhook-endpoint.server";

function readEnv() {
  try {
    return getWebhookEnv();
  } catch (error) {
    console.error("whatsapp webhook: env inválida", {
      name: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

export const Route = createFileRoute("/api/whatsapp/webhook")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const env = readEnv();
        if (!env) return new Response(null, { status: 500 });
        return answerVerification(new URL(request.url), env.WHATSAPP_WEBHOOK_VERIFY_TOKEN);
      },
      POST: async ({ request }) => {
        const env = readEnv();
        if (!env) return new Response(null, { status: 500 });

        const body = new Uint8Array(await request.arrayBuffer());
        const signature = request.headers.get("x-hub-signature-256");
        if (!verifyMetaSignature(body, signature, env.META_APP_SECRET)) {
          return new Response(null, { status: 401 });
        }
        return handleVerifiedWebhook(body);
      },
    },
  },
});
