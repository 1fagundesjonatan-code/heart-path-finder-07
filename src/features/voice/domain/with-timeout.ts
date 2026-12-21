export class TimeoutError extends Error {
  constructor(readonly ms: number) {
    super(`Tempo esgotado após ${ms} ms`);
    this.name = "TimeoutError";
  }
}

/** Resolve com a tarefa, ou rejeita com `TimeoutError` se ela passar de `ms`. O timer sempre é limpo. */
export async function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(ms)), ms);
  });
  try {
    return await Promise.race([task, expired]);
  } finally {
    clearTimeout(timer);
  }
}

export type ReadFailureReason = "timeout" | "error";

/**
 * Leitura no caminho da fala: nunca atrasa nem derruba a resposta. Em timeout ou erro devolve
 * `fallback` e avisa `onFailure` (quem chama registra o log, sem dados pessoais).
 */
export async function readOrFallback<T>(
  task: Promise<T>,
  ms: number,
  fallback: T,
  onFailure: (reason: ReadFailureReason) => void,
): Promise<T> {
  try {
    return await withTimeout(task, ms);
  } catch (error) {
    onFailure(error instanceof TimeoutError ? "timeout" : "error");
    return fallback;
  }
}
