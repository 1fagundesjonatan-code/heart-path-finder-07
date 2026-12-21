import { createHmac } from "node:crypto";
import type { VoicePlatform } from "./voice-call-records";

/**
 * Desfecho de uma tentativa de iniciar ligação (lista fechada no banco, `voice_call_attempts.outcome`):
 * - `session_created`: `POST /session` devolveu o token (ainda pode não virar ligação);
 * - `rate_limited` (429), `draining` (503 do deploy), `paused` (503 de manutenção);
 * - `token_error`: o ElevenLabs falhou ao gerar o token (502);
 * - `invalid_request`: corpo inválido ou grande demais (400/413);
 * - `bind_not_found`: `/bind` sem sessão pendente (404; servidor reiniciou ou a sessão expirou).
 * O 503 de "ainda subindo" não é gravado (o banco não tem esse desfecho): fica só no log.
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
  /** Nome da classe do erro, só em `token_error`. */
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
