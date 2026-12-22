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
  /** A guarda anti-silêncio falou uma frase de espera neste turno. */
  filler: boolean;
  /** O modelo foi chamado de novo depois de uma falha. */
  retried: boolean;
  /** O turno acabou na frase de recuperação: por prazo ou por erro do modelo. `null` = não precisou. */
  recovered: "timeout" | "model_error" | null;
};

/** O que o Speech Engine contou sobre o fim da ligação. */
export type CallEndSignals = {
  /** `onClose`: o ElevenLabs mandou a mensagem de encerramento limpo. */
  cleanClose: boolean;
  /** `onError` disparou durante a ligação (erro de protocolo ou de WebSocket). */
  sessionError: boolean;
  /** O servidor encerrou por conta própria (duração máxima): despedida falada e sessão fechada. */
  serverEnded?: boolean;
  /** O app avisou (`POST /api/voice/end`, `reason: "user"`) que a pessoa desligou: vale mesmo que o Speech Engine só mande disconnect. */
  userEnded?: boolean;
};

export const SESSION_ERROR_CODE = "speech_engine_error";

/**
 * Regra do `end_reason`, a partir dos eventos reais do Speech Engine:
 * - o servidor encerrou pela duração máxima (despedida e `session.close()`) -> `completed`, mesmo
 *   que o fechamento volte como queda de WebSocket.
 * - o app avisou por `POST /api/voice/end` que a pessoa desligou -> `user_hangup`, mesmo que o Speech
 *   Engine mande só disconnect sem `close`.
 * - `close` (encerramento limpo) -> `user_hangup`. O protocolo não diz quem fechou, então toda saída
 *   limpa que não foi iniciada pelo servidor vem do app: a pessoa desligou.
 * - WebSocket caiu sem `close` e houve `onError` -> `error` (`speech_engine_error`).
 * - WebSocket caiu sem `close` e sem erro -> `dropped` (rede, app em segundo plano, túnel).
 * Falha de resposta isolada fica em `voice_call_turns.error_code`; não muda o fim da ligação.
 */
export function resolveEndReason(signals: CallEndSignals): {
  endReason: CallEndReason;
  errorCode: string | null;
} {
  if (signals.serverEnded) return { endReason: "completed", errorCode: null };
  if (signals.userEnded || signals.cleanClose) return { endReason: "user_hangup", errorCode: null };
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

/**
 * Colunas `voice_calls.transcript_consent` e `consent_version`. Consentimento = versão do texto aceito:
 * sem versão não há consentimento (o banco exige `consent_version` quando `transcript_consent` é true).
 */
export function buildConsentColumns(consentVersion: string | null) {
  return { transcript_consent: consentVersion !== null, consent_version: consentVersion };
}

export function buildCallInsert(input: {
  conversationId: string;
  caller: VoiceCaller;
  /** Tipo do resultado do teste (`voice_caller_assessment`); `null` quando não há resultado. */
  enneagramType: number | null;
  platform: VoicePlatform | null;
  startedAt: Date;
  /** Versão do texto de aceite da transcrição; `null` = sem consentimento. */
  consentVersion: string | null;
}) {
  return {
    ...buildConsentColumns(input.consentVersion),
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
    filler: metrics.filler,
    retried: metrics.retried,
    recovered: metrics.recovered,
  };
}

export function buildCallClose(endedAt: Date, signals: CallEndSignals) {
  const { endReason, errorCode } = resolveEndReason(signals);
  return { ended_at: endedAt.toISOString(), end_reason: endReason, error_code: errorCode };
}
