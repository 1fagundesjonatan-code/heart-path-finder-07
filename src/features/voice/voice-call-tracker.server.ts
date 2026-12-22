import {
  callTimeStatus,
  MAX_CALL_MS,
  SILENT_CLOSE_GRACE_MS,
  type CallTimeStatus,
  type TimeNotice,
} from "./domain/call-limits";
import type { EndReason } from "./domain/end-request";
import { retryWithBackoff } from "./domain/retry";
import { isTransientStoreCode } from "./domain/store-failure";
import { readOrFallback } from "./domain/with-timeout";
import {
  createTurnCounter,
  resolveEndReason,
  type CallEndSignals,
  type TurnMetrics,
  type VoicePlatform,
} from "./domain/voice-call-records";
import {
  MEMORY_TURN_LIMIT,
  countUserTurns,
  transcriptToTurns,
  withFinalReply,
  type SentReply,
  type SpeechTranscript,
  type VoiceCaller,
  type VoiceTurn,
} from "./domain/voice-session";
import { VoiceStoreError, type VoiceCallsRepository } from "./voice-calls.repository.server";
import type { VoiceReplyHooks } from "./voice-reply.server";

const BIND_POLL_MS = 100;
/** Espera antes da 2ª e da 3ª tentativa de uma gravação (até 3 tentativas): cobre um soluço de rede sem segurar o fechamento. */
export const STORE_RETRY_DELAYS_MS: readonly number[] = [250, 750];
/**
 * Quanto `openCall` espera o tipo do Eneagrama. Passou disso, a ligação abre com tipo `null`: o registro da
 * ligação (e as métricas dela) vale mais que esse campo, e o banco só aceita o tipo na abertura.
 */
export const OPEN_CALL_TYPE_WAIT_MS = 1_500;
/**
 * Janela que o fim da ligação espera pelo `POST /api/voice/end` quando o disconnect chega sem motivo
 * (`serverEnded`/`userEnded`). O app manda o `/end` (HTTP) e logo derruba o WebSocket; o fechamento do
 * socket costuma chegar ao servidor primeiro. Passada a janela, o `/end` é ignorado.
 */
export const END_NOTICE_WAIT_MS = 2_000;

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
  /** O que o servidor enviou ao Speech Engine no turno mais recente; completa a transcrição no fechamento. */
  lastReply: SentReply | null;
  signals: CallEndSignals;
  /** A pessoa aceitou gravar a transcrição; sem isso só as métricas são gravadas. */
  consent: boolean;
  startedAtMs: number;
  /** Já houve um turno com o aviso de "faltam minutos" para o modelo. */
  hasWarned: boolean;
  limitTimer: ReturnType<typeof setTimeout> | null;
  /** Disconnect já chegou sem motivo explícito: a decisão do `end_reason` espera o `/end` até o timer disparar. */
  pendingClose: { cleanClose: boolean; timer: ReturnType<typeof setTimeout> } | null;
};

/** Registra a falha sem telefone, nome nem conteúdo e segue: métrica nunca derruba nem atrasa a ligação. */
function logStoreFailure(
  context: string,
  conversationId: string,
  error: unknown,
  attempts: number,
): void {
  console.error("voz: falha ao gravar métrica", {
    context,
    conversationId,
    attempts,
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
  /** Esperas entre as tentativas de gravação; `[]` desliga a retentativa. Padrão: `STORE_RETRY_DELAYS_MS`. */
  retryDelaysMs?: readonly number[];
  /**
   * Passou `MAX_CALL_MS` mais a folga sem a pessoa falar de novo: o Guia só fala em resposta a um
   * turno, então quem fecha a sessão é o servidor. Quem chama fecha o WebSocket e marca `markServerEnded`.
   */
  onSilentLimit?: (conversationId: string) => void;
  /** Janela de espera pelo `/end` depois de um disconnect sem motivo; `0` decide na hora. Padrão: `END_NOTICE_WAIT_MS`. */
  endWaitMs?: number;
};

export function createVoiceCallTracker(
  repository: VoiceCallsRepository,
  options: VoiceCallTrackerOptions,
) {
  const retryDelaysMs = options.retryDelaysMs ?? STORE_RETRY_DELAYS_MS;
  const endWaitMs = options.endWaitMs ?? END_NOTICE_WAIT_MS;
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

  /**
   * Roda a gravação com até 1 + `retryDelaysMs.length` tentativas (só para falha transitória: rede,
   * conexão, deadlock; constraint e permissão sobem na hora). No fim, erro no log e `fallback`: nunca lança.
   */
  async function guarded<T>(
    conversationId: string,
    context: string,
    fallback: T,
    task: () => Promise<T>,
  ): Promise<T> {
    let attempts = 1;
    try {
      return await retryWithBackoff(task, {
        delaysMs: retryDelaysMs,
        shouldRetry: (error) =>
          !(error instanceof VoiceStoreError) || isTransientStoreCode(error.code),
        onRetry: (error, attempt) => {
          attempts = attempt + 1;
          console.warn("voz: gravação falhou, tentando de novo", {
            context,
            conversationId,
            attempt,
            name: error instanceof Error ? error.name : "unknown",
            code: error instanceof VoiceStoreError ? error.code : undefined,
          });
        },
      });
    } catch (error) {
      logStoreFailure(context, conversationId, error, attempts);
      return fallback;
    }
  }

  function persistTurn(entry: CallEntry, turnIndex: number, metrics: TurnMetrics): void {
    track(
      entry.callId.then(async (callId) => {
        if (!callId) return;
        await guarded(entry.conversationId, "recordTurn", undefined, () =>
          repository.recordTurn(callId, turnIndex, metrics),
        );
      }),
    );
  }

  function persistVersion(entry: CallEntry, agentVersionId: number): void {
    track(
      entry.callId.then(async (callId) => {
        if (!callId) return;
        await guarded(entry.conversationId, "setAgentVersion", undefined, () =>
          repository.setAgentVersion(callId, agentVersionId),
        );
      }),
    );
  }

  function silentLimitTimer(conversationId: string): ReturnType<typeof setTimeout> {
    const timer = setTimeout(
      () => options.onSilentLimit?.(conversationId),
      MAX_CALL_MS + SILENT_CLOSE_GRACE_MS,
    );
    timer.unref();
    return timer;
  }

  /**
   * Registra texto que o servidor enviou ao Speech Engine no turno da fala `userOrdinal`. `chunk` continua
   * a mesma fala; `segment` é um envio novo no mesmo turno (ex.: frase de recuperação). Sem consentimento
   * não guarda nada; turno mais antigo que o já registrado (resposta interrompida que ainda escorre) é ignorado.
   */
  function noteReply(
    conversationId: string,
    userOrdinal: number,
    text: string,
    kind: "chunk" | "segment",
  ): void {
    const entry = calls.get(conversationId);
    if (!entry?.consent || !text) return;
    const current = entry.lastReply;
    if (current && userOrdinal < current.userOrdinal) return;
    const sameTurn = current !== null && current.userOrdinal === userOrdinal;
    const joiner = sameTurn && kind === "segment" ? " " : "";
    update(conversationId, {
      lastReply: { userOrdinal, text: sameTurn ? `${current.text}${joiner}${text}` : text },
    });
  }

  /** Decide o `end_reason` com os sinais de agora, tira a ligação do mapa e grava o fechamento. */
  function finalize(conversationId: string, cleanClose: boolean): void {
    const entry = calls.get(conversationId);
    if (!entry) return;
    calls.delete(conversationId);
    if (entry.limitTimer) clearTimeout(entry.limitTimer);
    if (entry.pendingClose) clearTimeout(entry.pendingClose.timer);
    const signals: CallEndSignals = { ...entry.signals, cleanClose };
    const endedAt = new Date();
    track(
      entry.callId.then(async (callId) => {
        if (!callId) return;
        const closed = await guarded(conversationId, "closeCall", false, () =>
          repository
            .closeCall({
              callId,
              // sem consentimento a conversa não é gravada: só o fechamento e as métricas
              transcript: entry.consent
                ? transcriptToTurns(withFinalReply(entry.transcript ?? [], entry.lastReply))
                : [],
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
  }

  return {
    /** Quantas ligações estão abertas (vinculadas e ainda não encerradas). */
    openCount: () => calls.size,

    /** Ids das ligações abertas, para a contagem da drenagem não contar a mesma ligação duas vezes. */
    openConversationIds: (): string[] => [...calls.keys()],

    /** A ligação ganhou `conversationId`: abre o registro e já começa a buscar a memória. */
    bind(input: {
      conversationId: string;
      caller: VoiceCaller;
      platform: VoicePlatform | null;
      /** Versão do texto de aceite da sessão (`POST /api/voice/session`); `null` = sem consentimento: sem transcrição e sem memória. */
      consentVersion: string | null;
    }): void {
      const { conversationId, caller } = input;
      const consent = input.consentVersion !== null;
      const startedAt = new Date();
      const enneagramType = options.phoneDataEnabled
        ? guarded(conversationId, "callerAssessment", null, () =>
            repository.callerEnneagramType(caller.key),
          )
        : Promise.resolve(null);
      calls.set(conversationId, {
        conversationId,
        caller,
        enneagramType,
        callId: readOrFallback(enneagramType, OPEN_CALL_TYPE_WAIT_MS, null, (reason) =>
          console.error("voz: tipo do Eneagrama demorou ou falhou, abrindo a ligação sem ele", {
            conversationId,
            reason,
          }),
        ).then((type) =>
          guarded(conversationId, "openCall", null, () =>
            repository.openCall({ ...input, enneagramType: type, startedAt }),
          ),
        ),
        // memória é ler a conversa de ligações passadas: só com o consentimento desta sessão
        past:
          options.phoneDataEnabled && consent
            ? guarded(conversationId, "recentTurns", [], () =>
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
        lastReply: null,
        signals: { cleanClose: false, sessionError: false },
        consent,
        startedAtMs: startedAt.getTime(),
        hasWarned: false,
        limitTimer: silentLimitTimer(conversationId),
        pendingClose: null,
      });
    },

    /**
     * Onde a ligação está no relógio de 30 min. `notice` é o que o modelo deve saber neste turno:
     * `warn_now` uma única vez (primeiro turno depois dos 27 min), depois `already_warned`.
     */
    checkTime(
      conversationId: string,
      nowMs: number = Date.now(),
    ): { status: CallTimeStatus; notice: TimeNotice | null } {
      const entry = calls.get(conversationId);
      if (!entry) return { status: "normal", notice: null };
      const status = callTimeStatus(nowMs - entry.startedAtMs);
      if (status === "normal") return { status, notice: null };
      const notice: TimeNotice = entry.hasWarned ? "already_warned" : "warn_now";
      if (!entry.hasWarned) update(conversationId, { hasWarned: true });
      return { status, notice };
    },

    /** O servidor vai fechar a sessão (duração máxima): o fim vira `completed`, não queda. */
    markServerEnded(conversationId: string): void {
      const entry = calls.get(conversationId);
      if (entry) update(conversationId, { signals: { ...entry.signals, serverEnded: true } });
    },

    /**
     * O app avisou que encerrou a ligação (`POST /api/voice/end`). Marca o motivo do fim para o fechamento,
     * mesmo que o Speech Engine mande só disconnect sem close. Devolve `false` (sem efeito) se a ligação é
     * desconhecida ou já fechada; o primeiro motivo vale, um segundo aviso não troca o primeiro.
     */
    requestEnd(conversationId: string, reason: EndReason): boolean {
      const entry = calls.get(conversationId);
      if (!entry) return false;
      if (entry.signals.serverEnded || entry.signals.userEnded) return true;
      const signal = reason === "user" ? { userEnded: true } : { serverEnded: true };
      update(conversationId, { signals: { ...entry.signals, ...signal } });
      // o disconnect já chegou e esperava só este aviso: decide agora
      if (entry.pendingClose) finalize(conversationId, entry.pendingClose.cleanClose);
      return true;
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

    /**
     * Sessão que registra tudo o que é enviado ao Speech Engine: a string inteira (depois de enviada) ou cada
     * trecho do stream, no instante em que o SDK o consome; se a resposta é interrompida, só o que saiu fica.
     * `transcript` é o que disparou o turno (define a que fala da pessoa a resposta pertence).
     */
    recordedSession(
      conversationId: string,
      transcript: SpeechTranscript,
      session: { sendResponse(response: string | AsyncIterable<string>): Promise<void> },
    ): { sendResponse(response: string | AsyncIterable<string>): Promise<void> } {
      const userOrdinal = countUserTurns(transcript);
      return {
        sendResponse: async (response) => {
          if (typeof response === "string") {
            await session.sendResponse(response);
            noteReply(conversationId, userOrdinal, response, "segment");
            return;
          }
          const source = response;
          async function* recorded(): AsyncGenerator<string> {
            for await (const chunk of source) {
              // antes do yield: o SDK envia o trecho assim que o recebe, e um `return` na interrupção não roda o que vem depois
              noteReply(conversationId, userOrdinal, chunk, "chunk");
              yield chunk;
            }
          }
          await session.sendResponse(recorded());
        },
      };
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

    /**
     * Fim da ligação (close limpo ou queda). Só o primeiro evento conta. Sem motivo explícito, a decisão
     * espera até `endWaitMs` pelo `/end` (a entrada continua alcançável por ele); com motivo, decide na hora.
     */
    finish(conversationId: string, event: { cleanClose: boolean }): void {
      const entry = calls.get(conversationId);
      if (!entry || entry.pendingClose) return;
      const hasReason = entry.signals.serverEnded || entry.signals.userEnded;
      if (hasReason || endWaitMs <= 0) {
        finalize(conversationId, event.cleanClose);
        return;
      }
      const timer = setTimeout(() => finalize(conversationId, event.cleanClose), endWaitMs);
      timer.unref();
      update(conversationId, { pendingClose: { cleanClose: event.cleanClose, timer } });
    },

    /**
     * Desligamento (deploy, SIGTERM): encerra toda ligação aberta como queda (`dropped`; a pessoa não
     * desligou nem houve erro) e espera as gravações pendentes por até `timeoutMs`. Devolve quantas
     * ligações foram encerradas e se tudo foi gravado a tempo.
     */
    async shutdown(timeoutMs: number): Promise<{ closedCalls: number; drained: boolean }> {
      const openIds = [...calls.keys()];
      // no desligamento não há como esperar o /end: as que já esperavam fecham com o evento que tinham
      for (const id of openIds) finalize(id, calls.get(id)?.pendingClose?.cleanClose ?? false);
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
