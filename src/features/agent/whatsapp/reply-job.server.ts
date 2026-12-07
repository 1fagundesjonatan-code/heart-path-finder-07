import { z } from "zod";
import { inngest } from "@/integrations/inngest/client";
import { WHATSAPP_MESSAGE_RECEIVED_EVENT } from "../domain/whatsapp/events";
import type { LeadToolsFactory } from "./lead-tools-port";
import { processInboundMessage } from "./reply.server";
import { createReplyDeps } from "./reply-runtime.server";

const eventSchema = z.object({
  messageId: z.number().int().positive(),
  conversationId: z.string(),
});

export const createWhatsappReplyJob = (leadTools: LeadToolsFactory) =>
  inngest.createFunction(
    {
      id: "whatsapp/reply",
      triggers: [{ event: WHATSAPP_MESSAGE_RECEIVED_EVENT }],
      retries: 2,
      // uma resposta por vez por conversa: mantém a ordem das mensagens
      concurrency: { key: "event.data.conversationId", limit: 1 },
    },
    async ({ event, step }) => {
      const { messageId } = eventSchema.parse(event.data);
      return step.run("reply", () => processInboundMessage(messageId, createReplyDeps(leadTools)));
    },
  );
