import type { SupabaseClient } from "@supabase/supabase-js";
import { isStepCount, streamText } from "ai";
import { z } from "zod";
import {
  buildCachedInstructions,
  buildTextProviderOptions,
  voiceTextModel,
} from "@/integrations/ai/text.server";
import type { Database } from "@/integrations/supabase/types";
import { buildInstructions } from "@/features/agent/domain/build-instructions";
import { CRISIS_RESPONSE, detectCrisisSignals } from "@/features/agent/domain/crisis";
import { identitySchema } from "@/features/agent/domain/identity";
import { createSearchKnowledgeTool } from "@/features/agent/knowledge/search.server";
import { VOICE_TEXT_MODEL_ID } from "@/integrations/ai/models";
import { readOrFallback } from "./domain/with-timeout";
import { errorCodeOf, type TurnMetrics } from "./domain/voice-call-records";
import type { VoiceCaller, VoiceTurn } from "./domain/voice-session";

const MAX_TOOL_STEPS = 3;
const MAX_OUTPUT_TOKENS = 400;
const INSTRUCTIONS_MAX_CHARS = 32_000;
const VERSION_CACHE_TTL_MS = 60_000;
/** Prazo da leitura da versão ativa (caminho da fala) e quanto tempo a versão antiga vale depois de uma falha. */
const ACTIVE_VERSION_TIMEOUT_MS = 1_500;
const VERSION_FAILURE_BACKOFF_MS = 10_000;
/** Voz precisa do menor tempo até o primeiro trecho: raciocínio no mínimo (o Sonnet 5.5 não desliga o raciocínio). */
const VOICE_EFFORT = "low";
const typeGuidesSchema = z.record(z.string(), z.string());

async function fetchActiveVersion(admin: SupabaseClient<Database>) {
  const { data, error } = await admin
    .from("ai_agent_versions")
    .select("id, persona, type_guides, identity, knowledge_enabled")
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error("Falha ao carregar a versão ativa do agente", { cause: error });
  return data;
}

type ActiveVersion = NonNullable<Awaited<ReturnType<typeof fetchActiveVersion>>>;

/**
 * Versão ativa com cache curto por responder: ativar uma versão nova vale em até um TTL. Entradas são
 * substituídas, nunca mutadas. A leitura está no caminho da fala, então tem prazo: se o banco
 * demora ou falha, vale a última versão conhecida (por mais um curto período) em vez de travar o turno.
 */
export function createActiveVersionLoader(admin: SupabaseClient<Database>) {
  let cached: { version: ActiveVersion; expiresAt: number } | null = null;
  return async function loadActiveVersion(): Promise<ActiveVersion | null> {
    const now = Date.now();
    if (cached && cached.expiresAt > now) return cached.version;
    const version = await readOrFallback(
      fetchActiveVersion(admin),
      ACTIVE_VERSION_TIMEOUT_MS,
      undefined,
      (reason) => console.error("voz: leitura da versão ativa falhou", { reason }),
    );
    if (version === undefined) {
      if (!cached) return null;
      cached = { version: cached.version, expiresAt: now + VERSION_FAILURE_BACKOFF_MS };
      return cached.version;
    }
    cached = version ? { version, expiresAt: now + VERSION_CACHE_TTL_MS } : null;
    return version;
  };
}

type ToolTiming = { calls: number; totalMs: number };

/** Mede quanto cada chamada da base de conhecimento leva (sem registrar a consulta da pessoa). */
function withTiming<T extends { execute?: (...args: never[]) => unknown }>(
  base: T,
  timing: { current: ToolTiming },
): T {
  const execute = base.execute;
  if (!execute) return base;
  return {
    ...base,
    execute: async (...args: never[]) => {
      const startedAt = performance.now();
      try {
        return await execute(...args);
      } finally {
        const ms = Math.round(performance.now() - startedAt);
        timing.current = { calls: timing.current.calls + 1, totalMs: timing.current.totalMs + ms };
        console.info("voz: searchKnowledge", { ms });
      }
    },
  };
}

export function callerBlock(
  caller: VoiceCaller,
  isReturning: boolean,
  enneagramType: number | null,
): string {
  const call = isReturning
    ? `Você está numa ligação com ${caller.firstName}. Vocês já conversaram antes: as mensagens anteriores desta conversa são das ligações passadas.`
    : `Você está numa ligação com ${caller.firstName}. É a primeira ligação de vocês.`;
  const type =
    enneagramType === null
      ? [
          `Você não sabe o tipo do Eneagrama de ${caller.firstName}: não há resultado de teste no sistema.`,
          "Nunca suponha nem cite um tipo por conta própria, e não use guia de tipo.",
          "Logo no começo da conversa, se ainda não perguntou nesta ligação nem nas anteriores, pergunte de forma natural se a pessoa já fez o teste do Eneagrama e qual foi o tipo.",
          "Se a pessoa disser o tipo, use o que ela disse no resto da ligação. Se não fez ou não sabe, siga a conversa sem tipo e não insista.",
        ].join(" ")
      : `O tipo do Eneagrama de ${caller.firstName} é o ${enneagramType}, segundo o resultado do teste que a pessoa fez no The Self Map. Use esse tipo e o guia dele.`;
  return `${call} ${type}`;
}

/** Ganchos que o servidor de voz usa para gravar métricas; devem ser síncronos e nunca lançar. */
export type VoiceReplyHooks = {
  onVersion(agentVersionId: number): void;
  onTurn(metrics: TurnMetrics): void;
};

type ReplyInput = {
  caller: VoiceCaller;
  /** Tipo do resultado do teste (servidor); `null` quando desconhecido. */
  enneagramType: number | null;
  isReturning: boolean;
  turns: readonly VoiceTurn[];
  signal: AbortSignal;
  hooks: VoiceReplyHooks;
};

/** Acumulador de uma resposta; o `finally` do responder o transforma em TurnMetrics. */
type TurnProbe = {
  firstTextMs: number | null;
  steps: number;
  model: string | null;
  errorCode: string | null;
  knowledge: { current: ToolTiming };
};

function snapshotMetrics(
  probe: TurnProbe,
  startedAt: Date,
  t0: number,
  interrupted: boolean,
): TurnMetrics {
  return {
    startedAt,
    firstTextMs: probe.firstTextMs,
    totalMs: Math.round(performance.now() - t0),
    steps: probe.steps,
    knowledgeCalls: probe.knowledge.current.calls,
    knowledgeMs: probe.knowledge.current.totalMs,
    interrupted,
    errorCode: probe.errorCode,
    model: probe.model,
  };
}

/**
 * Responde um turno da ligação com a versão ATIVA do agente (mesma persona, identidade e base de
 * conhecimento do WhatsApp), em streaming para a voz começar a falar antes do fim do texto.
 * Ao terminar (inclusive interrompido ou com falha) entrega as métricas do turno em `hooks.onTurn`.
 */
export function createVoiceResponder(admin: SupabaseClient<Database>) {
  const loadActiveVersion = createActiveVersionLoader(admin);

  async function* streamReply(input: ReplyInput, probe: TurnProbe, t0: number) {
    const lastUser = [...input.turns].reverse().find((turn) => turn.role === "user");
    if (lastUser && detectCrisisSignals(lastUser.content)) {
      probe.firstTextMs = Math.round(performance.now() - t0);
      yield CRISIS_RESPONSE;
      return;
    }

    const version = await loadActiveVersion();
    if (!version) {
      probe.errorCode = "no_active_version";
      probe.firstTextMs = Math.round(performance.now() - t0);
      yield "Desculpa, estou indisponível agora. Tenta de novo daqui a pouco, tudo bem?";
      return;
    }
    input.hooks.onVersion(version.id);

    const guides = typeGuidesSchema.safeParse(version.type_guides);
    const identity = identitySchema.safeParse(version.identity);
    const variable = callerBlock(input.caller, input.isReturning, input.enneagramType);
    probe.model = VOICE_TEXT_MODEL_ID;
    const result = streamText({
      model: voiceTextModel(),
      abortSignal: input.signal,
      instructions: buildCachedInstructions(
        buildInstructions({
          version: { persona: version.persona, typeGuides: guides.success ? guides.data : {} },
          identity: identity.success ? identity.data : {},
          channel: "voice",
          enneagramType: input.enneagramType,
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
            searchKnowledge: withTiming(
              createSearchKnowledgeTool(admin, { agent_version_id: version.id }),
              probe.knowledge,
            ),
          }
        : undefined,
      stopWhen: isStepCount(MAX_TOOL_STEPS),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      providerOptions: buildTextProviderOptions(VOICE_EFFORT),
      onStepEnd: () => {
        probe.steps += 1;
      },
    });

    for await (const chunk of result.textStream) {
      probe.firstTextMs ??= Math.round(performance.now() - t0);
      yield chunk;
    }
  }

  return async function* respond(input: ReplyInput): AsyncGenerator<string> {
    const startedAt = new Date();
    const t0 = performance.now();
    const probe: TurnProbe = {
      firstTextMs: null,
      steps: 0,
      model: null,
      errorCode: null,
      knowledge: { current: { calls: 0, totalMs: 0 } },
    };
    try {
      yield* streamReply(input, probe, t0);
    } catch (error) {
      // abortar é a pessoa falando por cima, não falha; o resto vira error_code (só o nome do erro)
      if (!input.signal.aborted) probe.errorCode = errorCodeOf(error);
      throw error;
    } finally {
      const metrics = snapshotMetrics(probe, startedAt, t0, input.signal.aborted);
      console.info("voz: turno", {
        firstTextMs: metrics.firstTextMs,
        totalMs: metrics.totalMs,
        usedKnowledgeTool: metrics.knowledgeCalls > 0,
        knowledgeCalls: metrics.knowledgeCalls,
        knowledgeMs: metrics.knowledgeMs,
        steps: metrics.steps,
        interrupted: metrics.interrupted,
        errorCode: metrics.errorCode,
      });
      input.hooks.onTurn(metrics);
    }
  };
}

export type VoiceResponder = ReturnType<typeof createVoiceResponder>;
