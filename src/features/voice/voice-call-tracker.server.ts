import {
  createTurnCounter,
  resolveEndReason,
  type CallEndSignals,
  type TurnMetrics,
  type VoicePlatform,
} from "./domain/voice-call-records";
import {
  MEMORY_TURN_LIMIT,
  transcriptToTurns,
  type SpeechTranscript,
  type VoiceCaller,
  type VoiceTurn,
} from "./domain/voice-session";
import { VoiceStoreError, type VoiceCallsRepository } from "./voice-calls.repository.server";
import type { VoiceReplyHooks } from "./voice-reply.server";

const BIND_POLL_MS = 100;

type CallEntry = {
  conversationId: string;
  caller: VoiceCaller;
  /** Id interno da ligação; `null` se abrir a ligação no banco falhou (as métricas dela são descartadas). */
  callId: Promise<string | null>;
  /** Turnos de ligações anteriores, buscados uma vez no bind (fora do caminho de cada resposta). */
  past: Promise<readonly VoiceTurn[]>;
  /** Tipo do teste de quem liga, buscado uma vez no bind; `null` se não há resultado ou a busca falhou. */
  enneagramType: Promise<number | null>;
  nextTurnIndex: () => number;
  agentVersionRecorded: boolean;
  transcript: SpeechTranscript | null;
  signals: CallEndSignals;
};

/** Registra a falha sem telefone, nome nem conteúdo e segue: métrica nunca derruba nem atrasa a ligação. */
function logStoreFailure(context: string, conversationId: string, error: unknown): void {
  console.error("voz: falha ao gravar métrica", {
    context,
    conversationId,
    name: error instanceof Error ? error.name : "unknown",
    code: error instanceof VoiceStoreError ? error.code : undefined,
    ...(error instanceof VoiceStoreError ? error.transport : {}),
  });
}

/**
 * Estado e gravações das ligações abertas. Toda gravação é "dispara e esquece": nenhum método
 * devolve Promise de gravação, então o streaming da fala nunca espera o banco.
 */
export type VoiceCallTrackerOptions = {
  /**
   * Memória de ligações anteriores e tipo do Eneagrama são buscados pelo telefone, que o app envia sem
   * login. Desligado: nada disso é lido (memória `[]`, tipo `null`); a gravação da ligação segue.
   */
  phoneDataEnabled: boolean;
};

export function createVoiceCallTracker(
  repository: VoiceCallsRepository,
  options: VoiceCallTrackerOptions,
) {
  const calls = new Map<string, CallEntry>();
  /** Gravações em andamento, para o desligamento esperar por elas. */
  const pendingWrites = new Set<Promise<unknown>>();

  function track(write: Promise<unknown>): void {
    pendingWrites.add(write);
    void write.finally(() => pendingWrites.delete(write));
  }

  function update(conversationId: string, patch: Partial<CallEntry>): void {
    const entry = calls.get(conversationId);
    if (entry) calls.set(conversationId, { ...entry, ...patch });
  }

  function guarded<T>(
    conversationId: string,
    context: string,
    fallback: T,
    task: Promise<T>,
  ): Promise<T> {
    return task.catch((error: unknown) => {
      logStoreFailure(context, conversationId, error);
      return fallback;
    });
  }

  function persistTurn(entry: CallEntry, turnIndex: number, metrics: TurnMetrics): void {
    track(
      entry.callId.then(async (callId) => {
        if (!callId) return;
        await guarded(
          entry.conversationId,
          "recordTurn",
          undefined,
          repository.recordTurn(callId, turnIndex, metrics),
        );
      }),
    );
  }

  function persistVersion(entry: CallEntry, agentVersionId: number): void {
    track(
      entry.callId.then(async (callId) => {
        if (!callId) return;
        await guarded(
          entry.conversationId,
          "setAgentVersion",
          undefined,
          repository.setAgentVersion(callId, agentVersionId),
        );
      }),
    );
  }

  return {
    /** A ligação ganhou `conversationId`: abre o registro e já começa a buscar a memória. */
    bind(input: {
      conversationId: string;
      caller: VoiceCaller;
      platform: VoicePlatform | null;
    }): void {
      const { conversationId, caller } = input;
      const startedAt = new Date();
      const enneagramType = options.phoneDataEnabled
        ? guarded(
            conversationId,
            "callerAssessment",
            null,
            repository.callerEnneagramType(caller.key),
          )
        : Promise.resolve(null);
      calls.set(conversationId, {
        conversationId,
        caller,
        enneagramType,
        callId: enneagramType.then((type) =>
          guarded(
            conversationId,
            "openCall",
            null,
            repository.openCall({ ...input, enneagramType: type, startedAt }),
          ),
        ),
        past: options.phoneDataEnabled
          ? guarded(
              conversationId,
              "recentTurns",
              [],
              repository.recentTurns({
                phone: caller.key,
                limit: MEMORY_TURN_LIMIT,
                excludeConversationId: conversationId,
              }),
            )
          : Promise.resolve([]),
        nextTurnIndex: createTurnCounter().next,
        agentVersionRecorded: false,
        transcript: null,
        signals: { cleanClose: false, sessionError: false },
      });
    },

    /** Espera o bind (o app avisa em paralelo ao ElevenLabs conectar). */
    async waitForCall(conversationId: string, timeoutMs: number): Promise<CallEntry | null> {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const entry = calls.get(conversationId);
        if (entry) return entry;
        await new Promise((resolve) => setTimeout(resolve, BIND_POLL_MS));
      }
      return calls.get(conversationId) ?? null;
    },

    noteTranscript(conversationId: string, transcript: SpeechTranscript): void {
      update(conversationId, { transcript });
    },

    noteSessionError(conversationId: string): void {
      const entry = calls.get(conversationId);
      if (entry) update(conversationId, { signals: { ...entry.signals, sessionError: true } });
    },

    /** Reserva o índice do turno e devolve os ganchos do responder; chamar só quando for responder. */
    turnHooks(conversationId: string): VoiceReplyHooks | undefined {
      const entry = calls.get(conversationId);
      if (!entry) return undefined;
      const turnIndex = entry.nextTurnIndex();
      return {
        onVersion: (agentVersionId) => {
          const current = calls.get(conversationId);
          if (!current || current.agentVersionRecorded) return;
          update(conversationId, { agentVersionRecorded: true });
          persistVersion(current, agentVersionId);
        },
        onTurn: (metrics) => persistTurn(entry, turnIndex, metrics),
      };
    },

    /** Fim da ligação (close limpo ou queda). Só o primeiro evento conta: o segundo não acha a ligação. */
    finish(conversationId: string, event: { cleanClose: boolean }): void {
      const entry = calls.get(conversationId);
      if (!entry) return;
      calls.delete(conversationId);
      const signals: CallEndSignals = { ...entry.signals, cleanClose: event.cleanClose };
      const endedAt = new Date();
      track(
        entry.callId.then(async (callId) => {
          if (!callId) return;
          const closed = await guarded(
            conversationId,
            "closeCall",
            false,
            repository
              .closeCall({
                callId,
                transcript: transcriptToTurns(entry.transcript ?? []),
                endedAt,
                signals,
              })
              .then(() => true),
          );
          if (!closed) return;
          console.info("voz: ligação salva", {
            conversationId,
            endReason: resolveEndReason(signals).endReason,
          });
        }),
      );
    },

    /**
     * Desligamento (deploy, SIGTERM): encerra toda ligação aberta como queda (`dropped`; a pessoa não
     * desligou nem houve erro) e espera as gravações pendentes por até `timeoutMs`. Devolve quantas
     * ligações foram encerradas e se tudo foi gravado a tempo.
     */
    async shutdown(timeoutMs: number): Promise<{ closedCalls: number; drained: boolean }> {
      const openIds = [...calls.keys()];
      for (const id of openIds) this.finish(id, { cleanClose: false });
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeoutMs);
      });
      const result = await Promise.race([
        (async () => {
          while (pendingWrites.size > 0) await Promise.allSettled([...pendingWrites]);
          return "drained" as const;
        })(),
        timedOut,
      ]);
      clearTimeout(timer);
      return { closedCalls: openIds.length, drained: result === "drained" };
    },
  };
}

export type VoiceCallTracker = ReturnType<typeof createVoiceCallTracker>;
