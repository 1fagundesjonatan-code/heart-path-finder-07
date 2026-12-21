import { z } from "zod";
import type { VoiceCaller } from "./voice-session";

export const voicePlatformSchema = z.enum(["web", "expo_go", "ios", "android"]);
export type VoicePlatform = z.infer<typeof voicePlatformSchema>;

export type CallEndReason = "completed" | "user_hangup" | "dropped" | "error";

/** Limite do banco para `error_code` (check de 60 caracteres). */
const ERROR_CODE_MAX_CHARS = 60;

/** Métricas de uma resposta do Guia. Nunca carregam texto da conversa. */
export type TurnMetrics = {
  startedAt: Date;
  firstTextMs: number | null;
  totalMs: number;
  steps: number;
  knowledgeCalls: number;
  knowledgeMs: number;
  interrupted: boolean;
  errorCode: string | null;
  model: string | null;
};

/** O que o Speech Engine contou sobre o fim da ligação. */
export type CallEndSignals = {
  /** `onClose`: o ElevenLabs mandou a mensagem de encerramento limpo. */
  cleanClose: boolean;
  /** `onError` disparou durante a ligação (erro de protocolo ou de WebSocket). */
  sessionError: boolean;
};

export const SESSION_ERROR_CODE = "speech_engine_error";

/**
 * Regra do `end_reason`, a partir dos eventos reais do Speech Engine:
 * - `close` (encerramento limpo) -> `user_hangup`. O Guia não tem ferramenta de encerrar a
 *   ligação e o protocolo não diz quem fechou, então toda saída limpa vem do app: a pessoa desligou.
 *   `completed` fica reservado para o dia em que o servidor puder encerrar por conta própria.
 * - WebSocket caiu sem `close` e houve `onError` -> `error` (`speech_engine_error`).
 * - WebSocket caiu sem `close` e sem erro -> `dropped` (rede, app em segundo plano, túnel).
 * Falha de resposta isolada fica em `voice_call_turns.error_code`; não muda o fim da ligação.
 */
export function resolveEndReason(signals: CallEndSignals): {
  endReason: CallEndReason;
  errorCode: string | null;
} {
  if (signals.cleanClose) return { endReason: "user_hangup", errorCode: null };
  if (signals.sessionError) return { endReason: "error", errorCode: SESSION_ERROR_CODE };
  return { endReason: "dropped", errorCode: null };
}

/** Código curto e sem conteúdo para um erro: o nome da classe, truncado ao limite do banco. */
export function errorCodeOf(error: unknown): string {
  const name = error instanceof Error && error.name ? error.name : "unknown_error";
  return name.slice(0, ERROR_CODE_MAX_CHARS);
}

/** Contador de respostas por ligação, a partir de 0. Reservar na hora mantém o índice único mesmo com respostas concorrentes. */
export function createTurnCounter(): { next(): number } {
  let count = 0;
  return {
    next() {
      const index = count;
      count += 1;
      return index;
    },
  };
}

export function buildCallInsert(input: {
  conversationId: string;
  caller: VoiceCaller;
  /** Tipo do resultado do teste (`voice_caller_assessment`); `null` quando não há resultado. */
  enneagramType: number | null;
  platform: VoicePlatform | null;
  startedAt: Date;
}) {
  return {
    conversation_id: input.conversationId,
    caller_phone: input.caller.key,
    first_name: input.caller.firstName,
    enneagram_type: input.enneagramType,
    platform: input.platform,
    started_at: input.startedAt.toISOString(),
  };
}

export function buildTurnInsert(callId: string, turnIndex: number, metrics: TurnMetrics) {
  return {
    call_id: callId,
    turn_index: turnIndex,
    started_at: metrics.startedAt.toISOString(),
    first_text_ms: metrics.firstTextMs,
    total_ms: metrics.totalMs,
    steps: metrics.steps,
    used_knowledge_tool: metrics.knowledgeCalls > 0,
    knowledge_calls: metrics.knowledgeCalls,
    knowledge_ms: metrics.knowledgeMs,
    interrupted: metrics.interrupted,
    error_code: metrics.errorCode,
    model: metrics.model,
  };
}

export function buildCallClose(endedAt: Date, signals: CallEndSignals) {
  const { endReason, errorCode } = resolveEndReason(signals);
  return { ended_at: endedAt.toISOString(), end_reason: endReason, error_code: errorCode };
}
