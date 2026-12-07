import type { SupabaseClient } from "@supabase/supabase-js";
import { generateText, isStepCount } from "ai";
import { z } from "zod";
import { isChatModelId } from "@/integrations/ai/models";
import { chatModel } from "@/integrations/ai/provider.server";
import { recordUsage } from "@/integrations/ai/usage.server";
import type { Database } from "@/integrations/supabase/types";
import { buildInstructions } from "../domain/build-instructions";
import { identitySchema } from "../domain/identity";
import { createSearchKnowledgeTool } from "../knowledge/search.server";
import type { LeadToolsFactory } from "./lead-tools-port";
import type { ReplyDeps } from "./reply.server";

const MAX_TOOL_STEPS = 8;
const INSTRUCTIONS_MAX_CHARS = 32_000;
const GENERATION_TIMEOUT_MS = 90_000;
const typeGuidesSchema = z.record(z.string(), z.string());

async function hasReadyKnowledge(admin: SupabaseClient<Database>): Promise<boolean> {
  const { count, error } = await admin
    .from("ai_knowledge_documents")
    .select("id", { count: "exact", head: true })
    .eq("status", "ready")
    .eq("enabled", true);
  if (error) {
    console.error("whatsapp reply: falha ao checar base de conhecimento", { code: error.code });
    return false;
  }
  return (count ?? 0) > 0;
}

/** Gera a resposta com a versão ATIVA do agente (persona + identidade + base de conhecimento). */
export function createReplyGenerator(
  admin: SupabaseClient<Database>,
  leadTools?: LeadToolsFactory,
): ReplyDeps["generate"] {
  return async ({ conversationId, turns, lead }) => {
    const { data: version, error } = await admin
      .from("ai_agent_versions")
      .select("id, persona, type_guides, identity, knowledge_enabled, model, max_output_tokens")
      .eq("status", "active")
      .maybeSingle();
    if (error) throw new Error("Falha ao carregar a versão ativa do agente", { cause: error });
    if (!version) return null;
    if (!isChatModelId(version.model)) throw new Error("Modelo da versão ativa não suportado");

    const usageBase = {
      agent_version_id: version.id,
      whatsapp_conversation_id: conversationId,
      feature: "whatsapp",
      model: version.model,
    };
    const guides = typeGuidesSchema.safeParse(version.type_guides);
    const identity = identitySchema.safeParse(version.identity);
    const knowledgeAvailable = version.knowledge_enabled && (await hasReadyKnowledge(admin));
    const leadBundle = leadTools ? await leadTools({ conversationId, lead }) : null;
    const tools = {
      ...(knowledgeAvailable
        ? { searchKnowledge: createSearchKnowledgeTool(admin, { agent_version_id: version.id }) }
        : {}),
      ...leadBundle?.tools,
    };

    const startedAt = Date.now();
    try {
      const result = await generateText({
        model: chatModel(version.model),
        abortSignal: AbortSignal.timeout(GENERATION_TIMEOUT_MS),
        instructions: buildInstructions({
          version: { persona: version.persona, typeGuides: guides.success ? guides.data : {} },
          identity: identity.success ? identity.data : {},
          channel: "whatsapp",
          enneagramType: null,
          examples: [],
          knowledgeAvailable,
          leadFlow: leadBundle?.instructions,
          crisis: false,
          maxChars: INSTRUCTIONS_MAX_CHARS,
        }),
        messages: turns,
        tools: Object.keys(tools).length > 0 ? tools : undefined,
        stopWhen: isStepCount(MAX_TOOL_STEPS),
        maxOutputTokens: version.max_output_tokens,
      });
      await recordUsage({
        ...usageBase,
        status: "ok",
        input_tokens: result.totalUsage.inputTokens ?? 0,
        output_tokens: result.totalUsage.outputTokens ?? 0,
        cached_input_tokens: result.totalUsage.inputTokenDetails.cacheReadTokens ?? 0,
        latency_ms: Date.now() - startedAt,
      });
      return result.text;
    } catch (cause) {
      await recordUsage({
        ...usageBase,
        status: "error",
        error_code: "provider_error",
        latency_ms: Date.now() - startedAt,
      });
      throw new Error("Falha ao gerar a resposta do WhatsApp", { cause });
    }
  };
}

export async function recordWhatsappCrisis(conversationId: string): Promise<void> {
  await recordUsage({
    whatsapp_conversation_id: conversationId,
    feature: "whatsapp",
    model: "none",
    status: "ok",
    crisis_detected: true,
    latency_ms: 0,
  });
}
