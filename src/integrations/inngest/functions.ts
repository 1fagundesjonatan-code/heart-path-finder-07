import { ingestKnowledgeDocument } from "@/features/agent/knowledge/ingest-document.server";
import type { LeadToolsFactory } from "@/features/agent/whatsapp/lead-tools-port";
import { createWhatsappReplyJob } from "@/features/agent/whatsapp/reply-job.server";
import { createLeadToolsFactory } from "@/features/crm/agent-tools/lead-tools.server";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";

/**
 * Raiz de composição: `agent` nunca importa `crm`, as ferramentas de lead entram por aqui (ADR 0009).
 * Fase 1: sem notificador, ninguém é encaminhado (o lead fica em qualifying com atenção).
 * O cliente é criado por chamada: a env só é lida em runtime.
 */
const leadTools: LeadToolsFactory = (ctx) =>
  createLeadToolsFactory({ admin: createServiceRoleClient(), notifier: null })(ctx);

export const functions = [ingestKnowledgeDocument, createWhatsappReplyJob(leadTools)];
