import { errorCodeOf } from "./voice-call-records";
import { TimeoutError } from "./with-timeout";

/** Sem o primeiro trecho do modelo até aqui, o Guia fala uma frase de espera (uma vez por turno). */
export const FILLER_AFTER_MS = 3_500;
/** Teto do turno inteiro: passou disso, o Guia fala a frase de recuperação em vez de ficar mudo. */
export const TURN_DEADLINE_MS = 15_000;
/** Uma chamada nova ao mesmo modelo se a primeira falhar antes de qualquer texto (sobrecarga, rede). */
export const MAX_MODEL_ATTEMPTS = 2;
const RETRY_DELAY_MS = 400;

/** Status HTTP do erro do provedor (429, 529...), se houver: separa sobrecarga de falha de rede nos logs e no retry. */
export function statusCodeOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("statusCode" in error)) return undefined;
  return typeof error.statusCode === "number" ? error.statusCode : undefined;
}

/**
 * Vale uma segunda chamada ao modelo? Sim para resposta vazia, 429, 5xx (inclui 529 de sobrecarga) e
 * erro sem status (rede, conexão cortada). Não para 4xx (pedido inválido, chave, cota): repetir o mesmo
 * pedido só gasta o prazo do turno.
 */
export function isRetryableModelError(error: unknown): boolean {
  if (error instanceof EmptyReplyError) return true;
  const status = statusCodeOf(error);
  if (status === undefined) return true;
  return status === 429 || status >= 500;
}

/** Terminam com espaço: o texto real do modelo continua no mesmo turno, sem colar na palavra seguinte. */
export const FILLER_PHRASES = [
  "Hum, deixa eu pensar um instante... ",
  "Boa, me dá só um segundo pra pensar nisso... ",
  "Deixa eu organizar aqui o que você disse... ",
] as const;

export const RECOVERY_PHRASE =
  "Desculpa, me perdi aqui por um segundo. Pode repetir o que você disse por último?";

/** O modelo terminou o turno sem nenhum texto: tratado como falha, nunca como silêncio. */
export class EmptyReplyError extends Error {
  constructor() {
    super("O modelo terminou o turno sem texto");
    this.name = "EmptyReplyError";
  }
}

/** O que a guarda fez no turno. Preenchido por `guardTurn` e lido por quem chama no fim do turno. */
export type TurnGuardOutcome = {
  filler: boolean;
  retried: boolean;
  recovery: "timeout" | "model_error" | null;
  /** Erro que cortou o turno depois de o modelo já ter falado: não há frase de recuperação. */
  partialError: unknown;
  /** Último erro do modelo no turno (mesmo que a nova tentativa tenha dado certo). */
  modelError: unknown;
};

export function createTurnGuardOutcome(): TurnGuardOutcome {
  return { filler: false, retried: false, recovery: null, partialError: null, modelError: null };
}

/**
 * Valor de `voice_call_turns.error_code`: só erro de verdade. `filler`, `retried` e `recovered` têm
 * colunas próprias. Há erro quando o modelo falou e algo cortou o turno (`partialError`) ou quando o
 * turno terminou na frase de recuperação por falha do modelo; o código é o nome da classe do erro.
 * Recuperação por prazo é `recovered = 'timeout'`, sem `error_code`. `null` caso contrário.
 */
export function turnGuardErrorCode(outcome: TurnGuardOutcome): string | null {
  if (outcome.partialError) return errorCodeOf(outcome.partialError);
  if (outcome.recovery === "model_error") return errorCodeOf(outcome.modelError);
  return null;
}

export type TurnGuardOptions = {
  /** Inicia uma tentativa do modelo; deve parar quando o `signal` recebido abortar. */
  start: (signal: AbortSignal, attempt: number) => AsyncIterable<string>;
  /** Sinal do ElevenLabs: aborta quando a pessoa fala por cima. Interrompido: sem espera e sem recuperação. */
  signal: AbortSignal;
  outcome: TurnGuardOutcome;
  onAttemptFailed?: (error: unknown, attempt: number) => void;
  fillerAfterMs?: number;
  deadlineMs?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  shouldRetry?: (error: unknown) => boolean;
  fillers?: readonly string[];
  recovery?: string;
  random?: () => number;
};

type Wake =
  | { kind: "filler" }
  | { kind: "deadline" }
  | { kind: "abort" }
  | { kind: "retry" }
  | { kind: "next"; result: IteratorResult<string> };

function closeQuietly(iterator: AsyncIterator<string>): void {
  void Promise.resolve(iterator.return?.()).catch(() => undefined);
}

/**
 * Guarda anti-silêncio de um turno de voz. Repassa o texto do modelo e garante que a pessoa nunca
 * fique no vácuo:
 * - sem o primeiro texto em `fillerAfterMs`: fala uma frase de espera (uma vez, e o texto real segue
 *   no mesmo turno, pois o ElevenLabs só concatena os trechos enviados);
 * - falha retentável (ver `isRetryableModelError`) ou resposta vazia antes de qualquer texto: tenta de
 *   novo, dentro do prazo e sem esperar se a pessoa interrompeu;
 * - falha final, 4xx ou prazo total estourado sem texto do modelo: fala a frase de recuperação;
 * - o prazo só vale até o primeiro texto: com o modelo já falando, uma resposta longa não é cortada;
 * - se o modelo já falou e algo falha depois, só encerra o turno (sem frase por cima da fala).
 * A pessoa interromper (`signal`) corre junto com tudo isso e encerra o turno na hora, mesmo que a
 * fonte do modelo não respeite o abort. Nunca lança: a falha vira fala. O que aconteceu fica em `outcome`.
 */
export async function* guardTurn(options: TurnGuardOptions): AsyncGenerator<string> {
  const { signal, outcome } = options;
  const fillerAfterMs = options.fillerAfterMs ?? FILLER_AFTER_MS;
  const deadlineMs = options.deadlineMs ?? TURN_DEADLINE_MS;
  const maxAttempts = options.maxAttempts ?? MAX_MODEL_ATTEMPTS;
  const retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS;
  const shouldRetry = options.shouldRetry ?? isRetryableModelError;
  const fillers = options.fillers ?? FILLER_PHRASES;
  const recovery = options.recovery ?? RECOVERY_PHRASE;
  const random = options.random ?? Math.random;

  const turn = new AbortController();
  const attemptSignal = AbortSignal.any([signal, turn.signal]);
  const timers: ReturnType<typeof setTimeout>[] = [];
  const timer = <K extends "filler" | "deadline" | "retry">(ms: number, kind: K) =>
    new Promise<{ kind: K }>((resolve) => {
      timers.push(setTimeout(() => resolve({ kind }), ms));
    });
  const fillerTimer = timer(fillerAfterMs, "filler");
  const deadlineTimer = timer(deadlineMs, "deadline");
  const deadlineHandle = timers[1];
  let isDeadlineArmed = true;
  let isFillerOpen = true;
  let hasModelText = false;

  let onAbort: (() => void) | undefined;
  const abortWake = new Promise<{ kind: "abort" }>((resolve) => {
    if (signal.aborted) return resolve({ kind: "abort" });
    onAbort = () => resolve({ kind: "abort" });
    signal.addEventListener("abort", onAbort, { once: true });
  });

  function disarmDeadline(): void {
    isDeadlineArmed = false;
    clearTimeout(deadlineHandle);
  }

  try {
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const iterator = options.start(attemptSignal, attempt)[Symbol.asyncIterator]();
      try {
        let pending: Promise<Wake> | null = null;
        while (true) {
          if (!pending) {
            pending = iterator.next().then((result): Wake => ({ kind: "next", result }));
            pending.catch(() => undefined); // se outro corredor vencer, a rejeição tardia não vira "unhandled"
          }
          const racers: Promise<Wake>[] = [abortWake, pending];
          if (isDeadlineArmed) racers.push(deadlineTimer);
          if (isFillerOpen) racers.push(fillerTimer);
          const wake = await Promise.race(racers);

          if (wake.kind === "abort") return;
          if (wake.kind === "deadline") {
            turn.abort(new TimeoutError(deadlineMs));
            if (signal.aborted) return;
            outcome.recovery = "timeout";
            yield recovery;
            return;
          }
          if (wake.kind === "filler") {
            isFillerOpen = false;
            if (!signal.aborted && !hasModelText) {
              outcome.filler = true;
              yield fillers[Math.floor(random() * fillers.length) % fillers.length];
            }
            continue;
          }
          if (wake.kind !== "next") continue;
          if (wake.result.done) break;
          pending = null;
          if (wake.result.value.trim()) {
            hasModelText = true;
            disarmDeadline();
          }
          yield wake.result.value;
        }
        if (hasModelText) return;
        throw new EmptyReplyError();
      } catch (error) {
        if (signal.aborted) return;
        outcome.modelError = error;
        options.onAttemptFailed?.(error, attempt);
        if (hasModelText) {
          outcome.partialError = error;
          return;
        }
        if (attempt < maxAttempts && shouldRetry(error)) {
          outcome.retried = true;
          const wake = await Promise.race<Wake>([
            abortWake,
            deadlineTimer,
            timer(retryDelayMs, "retry"),
          ]);
          if (wake.kind === "abort" || signal.aborted) return;
          if (wake.kind === "deadline") {
            turn.abort(new TimeoutError(deadlineMs));
            outcome.recovery = "timeout";
            yield recovery;
            return;
          }
          continue;
        }
        outcome.recovery = "model_error";
        yield recovery;
        return;
      } finally {
        closeQuietly(iterator);
      }
    }
  } finally {
    for (const handle of timers) clearTimeout(handle);
    if (onAbort) signal.removeEventListener("abort", onAbort);
    turn.abort();
  }
}
