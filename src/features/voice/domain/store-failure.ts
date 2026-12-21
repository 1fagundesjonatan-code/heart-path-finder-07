/** Forma mínima do erro do PostgREST que interessa aqui. */
type PostgrestFailure = { code?: string; message?: string; details?: string };

/** Diagnóstico de falha de transporte (rede), sem dado pessoal: só nomes e códigos técnicos. */
export type TransportDiagnostics = { errorName?: string; causeCode?: string };

const ERROR_NAME_PATTERN = /^([A-Za-z][A-Za-z0-9_]{0,40}):/;
const CAUSE_CODE_PATTERN = /^Caused by: .*\(([A-Z][A-Z0-9_]{1,40})\)$/m;

/**
 * Quando o fetch do Supabase falha, o PostgREST devolve `code: ""` com `message` "TypeError: fetch failed"
 * e, em `details`, a causa de rede (ex.: `UND_ERR_CONNECT_TIMEOUT`, `ENOTFOUND`). Só esses dois
 * identificadores saem daqui. Erros com código do Postgres não passam: a mensagem deles pode citar a linha.
 */
export function transportDiagnosticsOf(error: PostgrestFailure): TransportDiagnostics {
  if (error.code) return {};
  const errorName = ERROR_NAME_PATTERN.exec(error.message ?? "")?.[1];
  const causeCode = CAUSE_CODE_PATTERN.exec(error.details ?? "")?.[1];
  return { ...(errorName && { errorName }), ...(causeCode && { causeCode }) };
}
