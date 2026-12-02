import { ingestKnowledgeDocument } from "@/features/agent/knowledge/ingest-document.server";
import { whatsappReply } from "@/features/agent/whatsapp/reply-job.server";

export const functions = [ingestKnowledgeDocument, whatsappReply];
