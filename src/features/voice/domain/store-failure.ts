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

/**
 * A gravação que falhou com este código vale tentar de novo? Sim: falha de transporte (`unknown`, sem
 * código do Postgres), conexão (08), serialização/deadlock (40), falta de recurso (53), reinício do
 * banco (57) e `PGRST000-003` (sem conexão com o banco). Não: violação de constraint, tipo, permissão
 * ou contrato (22, 23, 42, outros `PGRST`): repetir dá o mesmo erro.
 */
export function isTransientStoreCode(code: string): boolean {
  return /^(unknown$|08|40|53|57|PGRST00[0-3]$)/.test(code);
}
