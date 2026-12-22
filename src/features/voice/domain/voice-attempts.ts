import { createHmac } from "node:crypto";
import { createRateLimiter } from "./rate-limit";
import type { VoicePlatform } from "./voice-call-records";

/**
 * Desfecho de uma tentativa de iniciar ligação (lista fechada no banco, `voice_call_attempts.outcome`):
 * - `session_created`: `POST /session` devolveu o token (ainda pode não virar ligação);
 * - `rate_limited` (429), `draining` (503 do deploy), `paused` (503 de manutenção);
 * - `token_error`: o ElevenLabs falhou ao gerar o token (502);
 * - `invalid_request`: corpo inválido ou grande demais (400/413);
 * - `bind_not_found`: `/bind` sem sessão pendente (404; servidor reiniciou ou a sessão expirou).
 * O 503 de "ainda subindo" (Speech Engine bootando) vira `draining` com `errorCode: "starting"`: o banco não
 * tem desfecho próprio e os dois são o mesmo 503 de deploy; o `error_code` separa um do outro.
 *
 * Tráfego anônimo não grava sem limite: ver `createAttemptSampler`.
 */
export type VoiceAttemptOutcome =
  | "session_created"
  | "rate_limited"
  | "draining"
  | "paused"
  | "token_error"
  | "invalid_request"
  | "bind_not_found";

/** Sem conteúdo, nome nem telefone em claro: o telefone vai como HMAC. */
export type VoiceAttempt = {
  outcome: VoiceAttemptOutcome;
  platform: VoicePlatform | null;
  /** Nome da classe do erro em `token_error`; `"starting"` em `draining` quando o servidor ainda sobe. */
  errorCode: string | null;
  /** Só em `bind_not_found` (o id que o app mandou). */
  conversationId: string | null;
  phoneHash: string | null;
};

export type VoiceAttemptInput = Pick<VoiceAttempt, "outcome"> &
  Partial<Omit<VoiceAttempt, "outcome">>;

const ERROR_CODE_MAX_CHARS = 60;

export function buildAttempt(input: VoiceAttemptInput): VoiceAttempt {
  return {
    outcome: input.outcome,
    platform: input.platform ?? null,
    errorCode: input.errorCode?.slice(0, ERROR_CODE_MAX_CHARS) ?? null,
    conversationId: input.conversationId ?? null,
    phoneHash: input.phoneHash ?? null,
  };
}

/** Linha de `voice_call_attempts` (colunas com `insert` liberado ao service_role). */
export function buildAttemptInsert(attempt: VoiceAttempt) {
  return {
    outcome: attempt.outcome,
    platform: attempt.platform,
    error_code: attempt.errorCode,
    conversation_id: attempt.conversationId,
    phone_hash: attempt.phoneHash,
  };
}

/**
 * HMAC-SHA256 em hex do telefone, com chave só do servidor (`VOICE_PHONE_HASH_KEY`). Hash simples não
 * protege: o espaço de telefones é pequeno e se enumera. Sem chave devolve `null` (a tentativa é gravada sem hash).
 */
export function phoneHashOf(phone: string, key: string | null): string | null {
  return key ? createHmac("sha256", key).update(phone).digest("hex") : null;
}

type AttemptRecorderOptions = {
  /** Grava a tentativa (com retentativa, se quiser). Uma falha vai para `onFailure`. */
  write: (attempt: VoiceAttempt) => Promise<void>;
  onFailure: (error: unknown, attempt: VoiceAttempt) => void;
};

/** "Dispara e esquece": `record` volta na hora e nunca lança nem bloqueia a resposta HTTP. */
export function createAttemptRecorder(options: AttemptRecorderOptions) {
  return {
    record(input: VoiceAttemptInput): void {
      const attempt = buildAttempt(input);
      try {
        void options.write(attempt).catch((error: unknown) => options.onFailure(error, attempt));
      } catch (error) {
        options.onFailure(error, attempt);
      }
    },
  };
}

/**
 * Desfechos que qualquer cliente anônimo consegue repetir à vontade (corpo inválido, 429, 503, `/bind`
 * desconhecido). Os outros (`session_created`, `token_error`) só acontecem depois de passar pelo limite de
 * sessões, então já têm teto.
 */
const SAMPLED_OUTCOMES: ReadonlySet<VoiceAttemptOutcome> = new Set([
  "invalid_request",
  "rate_limited",
  "draining",
  "paused",
  "bind_not_found",
]);

const ATTEMPT_SAMPLE_WINDOW_MS = 60_000;
/** Teto global de gravações amostradas por minuto, POR desfecho: um flood de um desfecho não esconde os outros. */
export const ATTEMPT_SAMPLE_GLOBAL_PER_MINUTE = 60;
const ATTEMPT_SAMPLE_MAX_KEYS = 10_000;
/** No máximo um aviso de descarte por minuto. */
const DROP_WARN_INTERVAL_MS = 60_000;

type SampleScope = "attemptIp" | `attemptGlobal_${VoiceAttemptOutcome}`;

const globalScope = (outcome: VoiceAttemptOutcome): SampleScope => `attemptGlobal_${outcome}`;

function sampleRules(): Record<SampleScope, { limit: number; windowMs: number }> {
  const rules = {
    attemptIp: { limit: 1, windowMs: ATTEMPT_SAMPLE_WINDOW_MS },
  } as Record<SampleScope, { limit: number; windowMs: number }>;
  for (const outcome of SAMPLED_OUTCOMES) {
    rules[globalScope(outcome)] = {
      limit: ATTEMPT_SAMPLE_GLOBAL_PER_MINUTE,
      windowMs: ATTEMPT_SAMPLE_WINDOW_MS,
    };
  }
  return rules;
}

/**
 * Amostragem das tentativas anônimas: só a PRIMEIRA de cada desfecho por IP por minuto é gravada, e no
 * máximo `ATTEMPT_SAMPLE_GLOBAL_PER_MINUTE` por minuto no total de CADA desfecho (balde próprio). Um IP
 * martelando o endpoint gera 1 linha por minuto por desfecho, não uma por requisição. Limitador próprio
 * (não o das sessões): um flood de chaves aqui não pode esgotar a tabela de limites de uso. Efeito nas
 * métricas: a taxa de falha por desfecho subestima picos repetidos de um mesmo IP; a contagem de IPs
 * distintos afetados continua fiel. O que é descartado vira um `console.warn` com a contagem (no máximo
 * um por minuto, sem IP nem dado pessoal).
 */
export function createAttemptSampler() {
  const limiter = createRateLimiter(sampleRules(), ATTEMPT_SAMPLE_MAX_KEYS);
  let dropped = 0;
  let lastWarnAt: number | null = null;

  function noteDrop(now: number): void {
    dropped += 1;
    if (lastWarnAt !== null && now - lastWarnAt < DROP_WARN_INTERVAL_MS) return;
    console.warn("voz: tentativas de ligação descartadas pela amostragem", { dropped });
    dropped = 0;
    lastWarnAt = now;
  }

  return {
    shouldRecord(
      outcome: VoiceAttemptOutcome,
      clientIp: string,
      now: number = Date.now(),
    ): boolean {
      if (!SAMPLED_OUTCOMES.has(outcome)) return true;
      const allowed = limiter.check(
        [
          { scope: "attemptIp", key: `${outcome}:${clientIp}` },
          { scope: globalScope(outcome), key: "all" },
        ],
        now,
      ).allowed;
      if (!allowed) noteDrop(now);
      return allowed;
    },
  };
}
