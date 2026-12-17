import type { SupabaseClient } from "@supabase/supabase-js";
import { generateText, isStepCount } from "ai";
import { z } from "zod";
import { isTextModelId } from "@/integrations/ai/models";
import {
  buildCachedInstructions,
  textModel,
  textProviderOptions,
} from "@/integrations/ai/text.server";
import { recordUsage } from "@/integrations/ai/usage.server";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import type { Database } from "@/integrations/supabase/types";
import { assemblePrompt } from "../domain/assemble-prompt";
import {
  classifyGeneration,
  providerErrorCode,
  resolveRespondingModel,
  toSafeCause,
} from "../domain/generation-outcome";
import { identitySchema } from "../domain/identity";
import { createSearchKnowledgeTool } from "../knowledge/search.server";
import { markWhatsappConversationSafety, recordSafetyTrigger } from "../safety-events.server";
import type { LeadToolsFactory } from "./lead-tools-port";
import type { GenerateResult, ReplyDeps } from "./reply.server";

const MAX_TOOL_STEPS = 8;
const INSTRUCTIONS_MAX_CHARS = 32_000;
const GENERATION_TIMEOUT_MS = 90_000;
const typeGuidesSchema = z.record(z.string(), z.string());

const SEPARATOR = "\n\n";

/** Conversa marcada após o piso de segurança ser acionado: o Eneagrama não volta (modo pós-crise). */
async function isConversationFlagged(
  admin: SupabaseClient<Database>,
  conversationId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from("whatsapp_conversations")
    .select("safety_flagged_at")
    .eq("id", conversationId)
    .maybeSingle();
  if (error) {
    throw new Error("Falha ao ler a marca de segurança da conversa", { cause: error });
  }
  return Boolean(data?.safety_flagged_at);
}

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
    if (!version) return { kind: "no_active_version" };
    if (!isTextModelId(version.model)) throw new Error("Modelo da versão ativa não suportado");

    const usageBase = {
      agent_version_id: version.id,
      whatsapp_conversation_id: conversationId,
      feature: "whatsapp",
    };
    const guides = typeGuidesSchema.safeParse(version.type_guides);
    const identity = identitySchema.safeParse(version.identity);
    const afterCrisis = await isConversationFlagged(admin, conversationId);
    // Em modo pós-crise o roteiro e as ferramentas do lead saem: nada de qualificação nem tarefa.
    const leadBundle = !afterCrisis && leadTools ? await leadTools({ conversationId, lead }) : null;
    const leadFlow = leadBundle?.instructions?.trim() ?? "";
    const prompt = assemblePrompt({
      version: { persona: version.persona, typeGuides: guides.success ? guides.data : {} },
      identity: identity.success ? identity.data : {},
      channel: "whatsapp",
      afterCrisis,
      enneagramType: null,
      knowledgeAvailable: version.knowledge_enabled && (await hasReadyKnowledge(admin)),
      mapBlock: null,
      memoryBlock: null,
      maxChars: INSTRUCTIONS_MAX_CHARS - (leadFlow ? leadFlow.length + SEPARATOR.length : 0),
    });
    const tools = {
      ...(prompt.knowledgeAvailable
        ? { searchKnowledge: createSearchKnowledgeTool(admin, { agent_version_id: version.id }) }
        : {}),
      ...leadBundle?.tools,
    };

    const startedAt = Date.now();
    let result: Awaited<ReturnType<typeof generateText>>;
    try {
      result = await generateText({
        model: textModel(version.model),
        providerOptions: textProviderOptions(),
        abortSignal: AbortSignal.timeout(GENERATION_TIMEOUT_MS),
        // Persona, identidade e piso (estáveis) primeiro, com ponto de cache; o que muda por contato
        // e etapa (roteiro do lead, bloco pós-crise) vem depois para não invalidar o prefixo.
        instructions: buildCachedInstructions(
          prompt.stable,
          [leadFlow, prompt.variable].filter(Boolean).join(SEPARATOR),
        ),
        messages: turns,
        tools: Object.keys(tools).length > 0 ? tools : undefined,
        stopWhen: isStepCount(MAX_TOOL_STEPS),
        maxOutputTokens: version.max_output_tokens,
      });
    } catch (cause) {
      await recordUsage({
        ...usageBase,
        model: version.model,
        status: "error",
        error_code: providerErrorCode(cause),
        latency_ms: Date.now() - startedAt,
      });
      // cause reduzida: o APICallError traz o prompt e a mensagem do cliente, e o Inngest persiste a cause
      throw new Error("Falha ao gerar a resposta do WhatsApp", { cause: toSafeCause(cause) });
    }

    const outcome = classifyGeneration(result);
    const failed = outcome.kind !== "text";
    await recordUsage({
      ...usageBase,
      // o modelo que de fato respondeu; um fallback da Anthropic não tem preço (custo null)
      model: resolveRespondingModel(result.response.modelId, result.providerMetadata),
      status: failed ? "error" : "ok",
      ...(outcome.kind === "refused" ? { error_code: "refusal" } : {}),
      ...(outcome.kind === "empty"
        ? { error_code: outcome.truncated ? "truncated" : "empty" }
        : {}),
      ...(outcome.kind === "text" && outcome.truncated ? { error_code: "truncated" } : {}),
      input_tokens: result.totalUsage.inputTokens ?? 0,
      output_tokens: result.totalUsage.outputTokens ?? 0,
      cached_input_tokens: result.totalUsage.inputTokenDetails.cacheReadTokens ?? 0,
      latency_ms: Date.now() - startedAt,
    });

    if (outcome.kind === "refused") return { kind: "refused" };
    if (outcome.kind === "empty") {
      // Raciocínio que consome o limite de saída se repete no retry (e custa Opus de novo): terminal.
      if (outcome.truncated) return { kind: "no_response" };
      throw new Error("O modelo devolveu resposta vazia");
    }
    return { kind: "text", text: outcome.text };
  };
}

export async function recordWhatsappCrisis(conversationId: string): Promise<void> {
  // Marca a conversa (modo pós-crise) e conta o acionamento sem identificar ninguém.
  await markWhatsappConversationSafety(createServiceRoleClient(), conversationId);
  await recordSafetyTrigger("whatsapp", "user_text");
  await recordUsage({
    whatsapp_conversation_id: conversationId,
    feature: "whatsapp",
    model: "none",
    status: "ok",
    crisis_detected: true,
    latency_ms: 0,
  });
}
