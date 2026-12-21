import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import {
  buildCallClose,
  buildCallInsert,
  buildTurnInsert,
  type CallEndSignals,
  type TurnMetrics,
  type VoicePlatform,
} from "./domain/voice-call-records";
import { buildAttemptInsert, type VoiceAttempt } from "./domain/voice-attempts";
import { transportDiagnosticsOf, type TransportDiagnostics } from "./domain/store-failure";
import type { VoiceCaller, VoiceTurn } from "./domain/voice-session";

/** SQLSTATE do trigger que recusa transcrição sem `transcript_consent`. */
const NO_CONSENT_CODE = "23514";

const recentTurnsSchema = z.array(
  z.object({ role: z.enum(["user", "assistant"]), content: z.string() }),
);

const callerAssessmentSchema = z.array(
  z.object({ primary_type: z.number().int().min(1).max(9).nullable() }),
);

/**
 * Falha de persistência sem telefone, nome nem conteúdo: só a operação e o código do erro. A
 * mensagem do banco fica de fora de propósito (violação de check cita a linha inteira).
 */
export class VoiceStoreError extends Error {
  constructor(
    readonly operation: string,
    readonly code: string,
    readonly transport: TransportDiagnostics = {},
  ) {
    super(`voz: falha em ${operation} (${code})`);
    this.name = "VoiceStoreError";
  }
}

function describeFailure(
  operation: string,
  error: { code?: string; message?: string; details?: string },
): VoiceStoreError {
  return new VoiceStoreError(operation, error.code || "unknown", transportDiagnosticsOf(error));
}

/**
 * Insert; se a transcrição já existe (23505), atualiza `turns`. Sem upsert: o service_role só
 * pode atualizar a coluna `turns`, e o ON CONFLICT DO UPDATE tentaria reescrever `call_id`.
 */
async function saveTranscript(
  admin: SupabaseClient<Database>,
  callId: string,
  transcript: readonly VoiceTurn[],
): Promise<{ code?: string; message?: string; details?: string } | null> {
  const turns = [...transcript];
  const { error } = await admin.from("voice_call_transcripts").insert({ call_id: callId, turns });
  if (error?.code !== "23505") return error;
  const { error: updateError } = await admin
    .from("voice_call_transcripts")
    .update({ turns })
    .eq("call_id", callId);
  return updateError;
}

/**
 * Persistência das ligações de voz (docs/agent/voice-analytics.md). Cada método devolve uma
 * Promise que rejeita em caso de falha; quem chama decide se isso derruba algo (nunca a ligação).
 */
export function createVoiceCallsRepository(admin: SupabaseClient<Database>) {
  return {
    /** Abre a ligação (idempotente por conversation_id) e devolve o id interno. */
    async openCall(input: {
      conversationId: string;
      caller: VoiceCaller;
      enneagramType: number | null;
      platform: VoicePlatform | null;
      startedAt: Date;
      /** Versão do texto de aceite da transcrição; `null` = sem consentimento (`transcript_consent = false`). */
      consentVersion: string | null;
    }): Promise<string> {
      const row = buildCallInsert(input);
      // O service_role só tem update em colunas de fechamento: em conflito não reescreve nada.
      const { error } = await admin
        .from("voice_calls")
        .upsert(row, { onConflict: "conversation_id", ignoreDuplicates: true });
      if (error) throw describeFailure("openCall", error);
      const { data, error: selectError } = await admin
        .from("voice_calls")
        .select("id")
        .eq("conversation_id", input.conversationId)
        .single();
      if (selectError) throw describeFailure("openCall.select", selectError);
      return data.id;
    },

    async setAgentVersion(callId: string, agentVersionId: number): Promise<void> {
      const { error } = await admin
        .from("voice_calls")
        .update({ agent_version_id: agentVersionId })
        .eq("id", callId);
      if (error) throw describeFailure("setAgentVersion", error);
    },

    async recordTurn(callId: string, turnIndex: number, metrics: TurnMetrics): Promise<void> {
      const { error } = await admin
        .from("voice_call_turns")
        .insert(buildTurnInsert(callId, turnIndex, metrics));
      // 23505: a gravação anterior chegou ao banco e só a resposta se perdeu; é a retentativa repetindo o turno
      if (error && error.code !== "23505") throw describeFailure("recordTurn", error);
    },

    /** Grava a transcrição inteira e fecha a ligação (ended_at e end_reason andam juntos). */
    async closeCall(input: {
      callId: string;
      transcript: readonly VoiceTurn[];
      endedAt: Date;
      signals: CallEndSignals;
    }): Promise<void> {
      const transcriptError =
        input.transcript.length === 0
          ? null
          : await saveTranscript(admin, input.callId, input.transcript);
      const { error: closeError } = await admin
        .from("voice_calls")
        .update(buildCallClose(input.endedAt, input.signals))
        .eq("id", input.callId);
      // O fechamento roda mesmo se a transcrição falhar: perder o texto não pode esconder o fim da ligação.
      if (closeError) throw describeFailure("closeCall", closeError);
      // 23514: o banco recusa transcrição de ligação sem consentimento. É o esperado, não uma falha.
      if (transcriptError && transcriptError.code !== NO_CONSENT_CODE) {
        throw describeFailure("saveTranscript", transcriptError);
      }
    },

    /** Tentativa de ligação (`voice_call_attempts`), sem conteúdo; o telefone só como HMAC. */
    async recordAttempt(attempt: VoiceAttempt): Promise<void> {
      const { error } = await admin.from("voice_call_attempts").insert(buildAttemptInsert(attempt));
      if (error) throw describeFailure("recordAttempt", error);
    },

    /**
     * Tipo do Eneagrama do resultado do teste de quem liga (RPC `voice_caller_assessment`), ou
     * `null` quando não há resultado, consentimento `ai_memory` ou tipo válido.
     */
    async callerEnneagramType(phone: string): Promise<number | null> {
      const { data, error } = await admin.rpc("voice_caller_assessment", { p_phone: phone });
      if (error) throw describeFailure("callerAssessment", error);
      return callerAssessmentSchema.parse(data)[0]?.primary_type ?? null;
    },

    /** Memória entre ligações e "Ver histórico": últimos turnos do telefone, em ordem cronológica. */
    async recentTurns(input: {
      phone: string;
      limit: number;
      excludeConversationId?: string;
    }): Promise<VoiceTurn[]> {
      const { data, error } = await admin.rpc("voice_recent_turns", {
        p_phone: input.phone,
        p_limit: input.limit,
        p_exclude_conversation: input.excludeConversationId,
      });
      if (error) throw describeFailure("recentTurns", error);
      return recentTurnsSchema.parse(data);
    },
  };
}

export type VoiceCallsRepository = ReturnType<typeof createVoiceCallsRepository>;
