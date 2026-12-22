export type RetryOptions = {
  /** Espera antes de cada nova tentativa; o tamanho da lista define o total (`delaysMs.length + 1` tentativas). */
  delaysMs: readonly number[];
  /** Falha que não vale repetir (erro de contrato, violação de constraint) sobe na hora. Padrão: repete tudo. */
  shouldRetry?: (error: unknown) => boolean;
  /** Chamado antes de cada espera, com o erro que a causou e o número da tentativa que falhou (a partir de 1). */
  onRetry?: (error: unknown, attempt: number) => void;
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Executa `task` e repete com espera fixa por tentativa. Esgotadas as tentativas, lança o último erro. */
export async function retryWithBackoff<T>(
  task: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const shouldRetry = options.shouldRetry ?? (() => true);
  const sleep = options.sleep ?? defaultSleep;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      const delay = options.delaysMs[attempt - 1];
      if (delay === undefined || !shouldRetry(error)) throw error;
      options.onRetry?.(error, attempt);
      await sleep(delay);
    }
  }
}
