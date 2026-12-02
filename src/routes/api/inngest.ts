// public-server-route: chamado pelo Inngest, sem sessão; serve() verifica a assinatura (INNGEST_SIGNING_KEY) fora do modo dev
import { createFileRoute } from "@tanstack/react-router";
import { serve } from "inngest/edge";
import { inngest } from "@/integrations/inngest/client";
import { readInngestEnv } from "@/integrations/inngest/env.server";
import { functions } from "@/integrations/inngest/functions";

const handler = serve({ client: inngest, functions });

async function handle(request: Request): Promise<Response> {
  try {
    readInngestEnv();
  } catch (error) {
    console.error("Inngest env inválida", error);
    return new Response("Inngest não configurado", { status: 500 });
  }
  return handler(request);
}

export const Route = createFileRoute("/api/inngest")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
      PUT: ({ request }) => handle(request),
    },
  },
});
