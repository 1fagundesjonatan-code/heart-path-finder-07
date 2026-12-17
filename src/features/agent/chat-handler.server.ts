import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type FinishReason,
  convertToModelMessages,
  createIdGenerator,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  validateUIMessages,
} from "ai";
import { z } from "zod";
import { getAiEnv } from "@/integrations/ai/env.server";
import { isTextModelId } from "@/integrations/ai/models";
import {
  buildCachedInstructions,
  textModel,
  textProviderOptions,
} from "@/integrations/ai/text.server";
import { recordUsage, type AiUsageRecord } from "@/integrations/ai/usage.server";
import type { Database, Json } from "@/integrations/supabase/types";
import { CHAT_DATA_SCHEMAS, chatRequestSchema } from "./chat-schemas";
import type { ChatUIMessage } from "./chat-types";
import { assemblePrompt } from "./domain/assemble-prompt";
import {
  buildConversationTitle,
  dailyWindowStart,
  extractMessageText,
  MAX_USER_MESSAGE_CHARS,
} from "./domain/chat-input";
import { CRISIS_RESPONSE, detectCrisisSignals } from "./domain/crisis";
import { resolveRespondingModel } from "./domain/generation-outcome";
import { identitySchema } from "./domain/identity";
import type { PlaygroundContextProvider } from "./domain/prompt-context";
import { normalizeTurns, stripReasoningParts } from "./domain/normalize-turns";
import { isRefusal, surfaceRefusalAsError } from "./domain/refusal";
import { mentionsCrisisResources } from "./domain/safety-trigger";
import { createSearchKnowledgeTool } from "./knowledge/search.server";
import { isSameOrigin } from "./request-origin";
import { markConversationSafety, recordSafetyTrigger } from "./safety-events.server";

const HISTORY_LIMIT = 30;
const MAX_TOOL_STEPS = 4;
const INSTRUCTIONS_MAX_CHARS = 32_000;
const GENERIC_ERROR = "Não foi possível gerar a resposta agora. Tente de novo em instantes.";

const generateMessageId = createIdGenerator({ prefix: "msg", size: 16 });
const typeGuidesSchema = z.record(z.string(), z.string());

export type ChatAuth = { supabase: SupabaseClient<Database>; userId: string };
type ChatConfig = z.infer<typeof chatRequestSchema>["config"];

const reply = (message: string, status: number) => new Response(message, { status });

async function parseUserMessage(raw: unknown): Promise<ChatUIMessage | string> {
  const validated = await validateUIMessages<ChatUIMessage>({
    messages: [raw],
    dataSchemas: CHAT_DATA_SCHEMAS,
  }).catch(() => null);
  const message = validated?.[0];
  if (!message || message.role !== "user" || message.parts.some((p) => p.type !== "text")) {
    return "Mensagem inválida.";
  }
  const text = extractMessageText(message.parts);
  if (!text.trim()) return "Escreva uma mensagem.";
  if (text.length > MAX_USER_MESSAGE_CHARS) {
    return `A mensagem passa de ${MAX_USER_MESSAGE_CHARS} caracteres. Encurte e envie de novo.`;
  }
  return message;
}

type ConversationRow = {
  id: string;
  title: string | null;
  agent_version_id: number;
  simulated_type: number | null;
  simulated_commitment: boolean;
  safety_flagged_at: string | null;
};

const CONVERSATION_COLUMNS =
  "id, title, agent_version_id, simulated_type, simulated_commitment, safety_flagged_at";

async function loadOrCreateConversation(
  { supabase, userId }: ChatAuth,
  id: string,
  config: ChatConfig,
): Promise<ConversationRow | null> {
  const existing = await supabase
    .from("ai_conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("id", id)
    .eq("user_id", userId)
    .eq("channel", "playground")
    .maybeSingle();
  if (existing.error) {
    console.error("chat: falha ao carregar conversa", { code: existing.error.code });
    return null;
  }
  if (existing.data || !config) return existing.data;

  const created = await supabase
    .from("ai_conversations")
    .insert({
      id,
      user_id: userId,
      channel: "playground",
      agent_version_id: config.agentVersionId,
      simulated_type: config.simulatedType,
      simulated_commitment: config.simulatedCommitment,
    })
    .select(CONVERSATION_COLUMNS)
    .single();
  if (created.error) {
    console.error("chat: falha ao criar conversa", { code: created.error.code });
    return null;
  }
  return created.data;
}

async function loadHistory(
  supabase: ChatAuth["supabase"],
  conversationId: string,
  excludeId: string,
): Promise<ChatUIMessage[]> {
  const { data, error } = await supabase
    .from("ai_messages")
    .select("id, role, parts")
    .eq("conversation_id", conversationId)
    .order("seq", { ascending: false })
    .limit(HISTORY_LIMIT - 1);
  if (error) throw new Error("Falha ao carregar o histórico.", { cause: error });
  const messages = data
    .filter((row) => row.id !== excludeId && (row.role === "user" || row.role === "assistant"))
    .reverse()
    .map((row) => ({ id: row.id, role: row.role, parts: row.parts }) as ChatUIMessage);
  return stripReasoningParts(messages);
}

async function hasReadyKnowledge(supabase: ChatAuth["supabase"]): Promise<boolean> {
  const { count, error } = await supabase
    .from("ai_knowledge_documents")
    .select("id", { count: "exact", head: true })
    .eq("status", "ready")
    .eq("enabled", true);
  if (error) {
    console.error("chat: falha ao checar base de conhecimento", { code: error.code });
    return false;
  }
  return (count ?? 0) > 0;
}

async function saveMessage(
  supabase: ChatAuth["supabase"],
  conversationId: string,
  message: ChatUIMessage,
): Promise<void> {
  // DO NOTHING: o usuário só tem grant de update em `parts`, e mensagem salva não muda.
  const { error } = await supabase.from("ai_messages").upsert(
    {
      id: message.id,
      conversation_id: conversationId,
      role: message.role,
      parts: message.parts as unknown as NonNullable<Json>,
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) {
    console.error("chat: falha ao salvar mensagem", { code: error.code, role: message.role });
    throw new Error("Falha ao salvar a mensagem.", { cause: error });
  }
}

async function touchConversation(
  supabase: ChatAuth["supabase"],
  conversationId: string,
  title?: string,
): Promise<void> {
  const { error } = await supabase
    .from("ai_conversations")
    .update({ last_message_at: new Date().toISOString(), ...(title ? { title } : {}) })
    .eq("id", conversationId);
  if (error) console.error("chat: falha ao atualizar conversa", { code: error.code });
}

function hasContent(message: ChatUIMessage): boolean {
  return message.parts.some((part) => part.type === "text" && part.text.trim() !== "");
}

export async function handleChatRequest(
  request: Request,
  auth: ChatAuth,
  context: PlaygroundContextProvider,
): Promise<Response> {
  if (!isSameOrigin(request)) return reply("Origem não permitida.", 403);

  const body = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return reply("Requisição inválida.", 400);

  const userMessage = await parseUserMessage(body.data.message);
  if (typeof userMessage === "string") return reply(userMessage, 400);

  const { supabase, userId } = auth;
  const conversation = await loadOrCreateConversation(auth, body.data.id, body.data.config);
  if (!conversation) return reply("Conversa não encontrada.", 404);

  const versionResult = await supabase
    .from("ai_agent_versions")
    .select("persona, type_guides, identity, knowledge_enabled, model, max_output_tokens")
    .eq("id", conversation.agent_version_id)
    .maybeSingle();
  const version = versionResult.data;
  if (!version || !isTextModelId(version.model)) {
    return reply("Versão do agente indisponível.", 404);
  }

  const usageBase = {
    user_id: userId,
    conversation_id: conversation.id,
    agent_version_id: conversation.agent_version_id,
    feature: "chat",
    model: version.model,
  } satisfies Partial<AiUsageRecord>;

  const userText = extractMessageText(userMessage.parts);
  const isCrisis = detectCrisisSignals(userText);

  // crise sempre responde, mesmo com o limite diário estourado
  if (!isCrisis) {
    const dailyLimit = getAiEnv().AI_DAILY_MESSAGE_LIMIT;
    const used = await supabase
      .from("ai_usage")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("feature", "chat")
      .neq("status", "limit_blocked")
      .gte("at", dailyWindowStart(new Date()).toISOString());
    if (used.error) {
      console.error("chat: falha ao contar uso do dia", { code: used.error.code });
      return reply(GENERIC_ERROR, 500);
    }
    if ((used.count ?? 0) >= dailyLimit) {
      await recordUsage({ ...usageBase, status: "limit_blocked" });
      return reply(
        `Você atingiu o limite de ${dailyLimit} mensagens de hoje. Volte amanhã ou peça à equipe para ajustar o limite.`,
        429,
      );
    }
  }

  let history: ChatUIMessage[];
  try {
    history = await loadHistory(supabase, conversation.id, userMessage.id);
    await saveMessage(supabase, conversation.id, userMessage);
  } catch {
    return reply(GENERIC_ERROR, 500);
  }
  const messages = [...history, userMessage];
  // O Claude exige começar e terminar em mensagem do usuário; a janela do histórico pode começar no agente.
  const modelMessages = normalizeTurns(messages);
  if (modelMessages.length === 0) {
    console.error("chat: histórico sem mensagem do usuário ao final", {
      conversationId: conversation.id,
    });
    return reply(GENERIC_ERROR, 500);
  }
  await touchConversation(
    supabase,
    conversation.id,
    conversation.title ? undefined : buildConversationTitle(userText),
  );

  const afterCrisis = Boolean(conversation.safety_flagged_at);

  const persistReply = async ({
    responseMessage,
    finishReason,
  }: {
    responseMessage: ChatUIMessage;
    finishReason?: FinishReason;
  }) => {
    // Recusa não salva nem o texto parcial: o usuário vê o erro e pode tentar de novo.
    if (isRefusal(finishReason) || !hasContent(responseMessage)) return;
    try {
      await saveMessage(supabase, conversation.id, responseMessage);
      await touchConversation(supabase, conversation.id);
    } catch {
      // já logado em saveMessage: a resposta chegou ao usuário, só não ficou salva
    }
    await flagModelReplyIfNeeded(extractMessageText(responseMessage.parts));
  };

  // O piso do prompt fez o modelo acolher e citar CVV/SAMU sem a regex ter pego a mensagem:
  // a conversa entra em modo pós-crise. Conta só na primeira marca (as respostas seguintes, já
  // em modo pós-crise, repetem o 188 de propósito).
  const flagModelReplyIfNeeded = async (replyText: string) => {
    // no turno de crise a resposta fixa já foi contada e a conversa já foi marcada
    if (afterCrisis || isCrisis || !mentionsCrisisResources(replyText)) return;
    if (await markConversationSafety(supabase, conversation.id)) {
      await recordSafetyTrigger("playground", "model_reply");
    }
  };

  if (isCrisis) {
    // Conversa marcada (o Eneagrama não volta) e contador anônimo; nenhum dos dois leva conteúdo.
    if (!afterCrisis) await markConversationSafety(supabase, conversation.id);
    await recordSafetyTrigger("playground", "user_text");
    const stream = createUIMessageStream<ChatUIMessage>({
      originalMessages: messages,
      generateId: generateMessageId,
      execute: ({ writer }) => {
        writer.write({ type: "start", messageId: generateMessageId() });
        writer.write({ type: "data-crisis", data: {} });
        writer.write({ type: "text-start", id: "crisis" });
        writer.write({ type: "text-delta", id: "crisis", delta: CRISIS_RESPONSE });
        writer.write({ type: "text-end", id: "crisis" });
        writer.write({ type: "finish" });
      },
      onEnd: persistReply,
    });
    await recordUsage({ ...usageBase, status: "ok", crisis_detected: true, latency_ms: 0 });
    return createUIMessageStreamResponse({ stream });
  }

  const startedAt = Date.now();
  let usageRecorded = false;
  const recordOnce = (record: Pick<AiUsageRecord, "status"> & Partial<AiUsageRecord>) => {
    if (usageRecorded) return;
    usageRecorded = true;
    void recordUsage({ ...usageBase, latency_ms: Date.now() - startedAt, ...record });
  };

  const guides = typeGuidesSchema.safeParse(version.type_guides);
  const identity = identitySchema.safeParse(version.identity);
  const prompt = assemblePrompt({
    version: { persona: version.persona, typeGuides: guides.success ? guides.data : {} },
    identity: identity.success ? identity.data : {},
    channel: "playground",
    afterCrisis,
    enneagramType: conversation.simulated_type,
    knowledgeAvailable: version.knowledge_enabled && (await hasReadyKnowledge(supabase)),
    mapBlock:
      conversation.simulated_type === null ? null : context.mapBlock(conversation.simulated_type),
    memoryBlock: conversation.simulated_commitment ? context.memoryBlock() : null,
    maxChars: INSTRUCTIONS_MAX_CHARS,
  });
  const tools = prompt.knowledgeAvailable
    ? {
        searchKnowledge: createSearchKnowledgeTool(supabase, {
          user_id: userId,
          conversation_id: conversation.id,
          agent_version_id: conversation.agent_version_id,
        }),
      }
    : undefined;
  const result = streamText({
    model: textModel(version.model),
    providerOptions: textProviderOptions(),
    instructions: buildCachedInstructions(prompt.stable, prompt.variable),
    messages: await convertToModelMessages(modelMessages, { tools }),
    tools,
    stopWhen: isStepCount(MAX_TOOL_STEPS),
    maxOutputTokens: version.max_output_tokens,
    onError: ({ error }) => {
      console.error("chat: falha do provedor", {
        name: error instanceof Error ? error.name : "unknown",
      });
      recordOnce({ status: "error", error_code: "provider_error" });
    },
    onEnd: ({ totalUsage, finishReason, response, providerMetadata }) =>
      recordOnce({
        // grava o modelo que de fato respondeu (um fallback da Anthropic não tem preço: custo null)
        model: resolveRespondingModel(response.modelId, providerMetadata),
        status: isRefusal(finishReason) ? "error" : "ok",
        ...(isRefusal(finishReason) ? { error_code: "refusal" } : {}),
        ...(finishReason === "length" ? { error_code: "truncated" } : {}),
        input_tokens: totalUsage.inputTokens ?? 0,
        output_tokens: totalUsage.outputTokens ?? 0,
        cached_input_tokens: totalUsage.inputTokenDetails.cacheReadTokens ?? 0,
      }),
  });
  // Sem abortSignal de propósito: com a aba fechada ou o botão Parar, a resposta termina e é salva.
  void result.consumeStream();

  return createUIMessageStreamResponse({
    stream: surfaceRefusalAsError(
      toUIMessageStream({
        stream: result.stream,
        originalMessages: messages,
        generateMessageId,
        // o raciocínio não vai ao cliente nem ao banco
        sendReasoning: false,
        onError: () => GENERIC_ERROR,
        onEnd: persistReply,
      }),
    ),
  });
}
