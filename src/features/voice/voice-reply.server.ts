import type { SupabaseClient } from "@supabase/supabase-js";
import { isStepCount, streamText } from "ai";
import { z } from "zod";
import { buildCachedInstructions, voiceTextModel } from "@/integrations/ai/text.server";
import type { Database } from "@/integrations/supabase/types";
import { buildInstructions } from "@/features/agent/domain/build-instructions";
import { CRISIS_RESPONSE, detectCrisisSignals } from "@/features/agent/domain/crisis";
import { identitySchema } from "@/features/agent/domain/identity";
import { createSearchKnowledgeTool } from "@/features/agent/knowledge/search.server";
import type { VoiceCaller, VoiceTurn } from "./domain/voice-session";

const MAX_TOOL_STEPS = 3;
const MAX_OUTPUT_TOKENS = 400;
const INSTRUCTIONS_MAX_CHARS = 32_000;
const typeGuidesSchema = z.record(z.string(), z.string());

async function loadActiveVersion(admin: SupabaseClient<Database>) {
  const { data, error } = await admin
    .from("ai_agent_versions")
    .select("id, persona, type_guides, identity, knowledge_enabled")
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error("Falha ao carregar a versão ativa do agente", { cause: error });
  return data;
}

function callerBlock(caller: VoiceCaller, isReturning: boolean): string {
  return isReturning
    ? `Você está numa ligação com ${caller.firstName}. Vocês já conversaram antes: as mensagens anteriores desta conversa são das ligações passadas.`
    : `Você está numa ligação com ${caller.firstName}. É a primeira ligação de vocês, logo depois que a pessoa concluiu o teste do Eneagrama.`;
}

/**
 * Responde um turno da ligação com a versão ATIVA do agente (mesma persona, identidade e base de
 * conhecimento do WhatsApp), em streaming para a voz começar a falar antes do fim do texto.
 */
export function createVoiceResponder(admin: SupabaseClient<Database>) {
  return async function* respond(input: {
    caller: VoiceCaller;
    isReturning: boolean;
    turns: readonly VoiceTurn[];
    signal: AbortSignal;
  }): AsyncGenerator<string> {
    const lastUser = [...input.turns].reverse().find((turn) => turn.role === "user");
    if (lastUser && detectCrisisSignals(lastUser.content)) {
      yield CRISIS_RESPONSE;
      return;
    }

    const version = await loadActiveVersion(admin);
    if (!version) {
      yield "Desculpa, estou indisponível agora. Tenta de novo daqui a pouco, tudo bem?";
      return;
    }

    const guides = typeGuidesSchema.safeParse(version.type_guides);
    const identity = identitySchema.safeParse(version.identity);
    const variable = callerBlock(input.caller, input.isReturning);
    const result = streamText({
      model: voiceTextModel(),
      abortSignal: input.signal,
      instructions: buildCachedInstructions(
        buildInstructions({
          version: { persona: version.persona, typeGuides: guides.success ? guides.data : {} },
          identity: identity.success ? identity.data : {},
          channel: "voice",
          enneagramType: input.caller.enneagramType,
          examples: [],
          knowledgeAvailable: version.knowledge_enabled,
          crisis: false,
          maxChars: INSTRUCTIONS_MAX_CHARS - variable.length,
        }),
        variable,
      ),
      messages: input.turns.map((turn) => ({ role: turn.role, content: turn.content })),
      tools: version.knowledge_enabled
        ? {
            searchKnowledge: createSearchKnowledgeTool(admin, { agent_version_id: version.id }),
          }
        : undefined,
      stopWhen: isStepCount(MAX_TOOL_STEPS),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    });

    yield* result.textStream;
  };
}

export type VoiceResponder = ReturnType<typeof createVoiceResponder>;
