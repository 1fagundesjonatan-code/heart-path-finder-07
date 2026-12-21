/** Teto da drenagem no deploy: abaixo do `maxShutdownDelaySeconds` do Render (300 s), com folga para gravar o fim das ligações. */
export const DRAIN_MAX_MS = 240_000;
export const DRAIN_POLL_MS = 1_000;
/** Sessão criada e ainda sem vínculo conta como "ligação a caminho" só por este tempo (a pessoa acabou de tocar em ligar). */
export const PENDING_SESSION_GRACE_MS = 30_000;
/** Quanto o app deve esperar antes de tentar de novo (o deploy novo já recebe o tráfego). */
export const DRAINING_RETRY_AFTER_SECONDS = 15;
export const DRAINING_MESSAGE = "Estamos atualizando o Guia. Tente de novo em alguns segundos.";

export type DrainResult = { remainingCalls: number; waitedMs: number };

type DrainOptions = {
  /** Ligações abertas (e a caminho) neste instante. */
  openCalls: () => number;
  maxMs?: number;
  pollMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

/**
 * Drenagem no desligamento (SIGTERM do deploy): `start()` passa a recusar sessões novas
 * (`isDraining()`) e espera as ligações abertas terminarem sozinhas, até `maxMs`. Só então devolve,
 * e quem chama encerra o que sobrou. Chamar de novo devolve a mesma espera.
 */
export function createDrain(options: DrainOptions) {
  const maxMs = options.maxMs ?? DRAIN_MAX_MS;
  const pollMs = options.pollMs ?? DRAIN_POLL_MS;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let running: Promise<DrainResult> | null = null;

  async function waitForCalls(): Promise<DrainResult> {
    const startedAt = now();
    while (options.openCalls() > 0 && now() - startedAt < maxMs) await sleep(pollMs);
    return { remainingCalls: options.openCalls(), waitedMs: now() - startedAt };
  }

  return {
    isDraining: () => running !== null,
    start(): Promise<DrainResult> {
      running ??= waitForCalls();
      return running;
    },
  };
}

type ActiveCallsInput = {
  /** Ligações vinculadas pelo `/bind` e ainda abertas (rastreador). */
  boundConversationIds: Iterable<string>;
  /** Conexões do ElevenLabs já estabelecidas (`onInit`), mesmo sem `/bind` ainda. */
  connectedConversationIds: Iterable<string>;
  /** Instante de criação de cada sessão que ainda espera o `/bind`. */
  pendingCreatedAts: Iterable<number>;
  now: number;
  graceMs?: number;
};

/**
 * Ligações que a drenagem precisa esperar: as abertas e as a caminho, sem contar duas vezes.
 * - vinculadas e conectadas: unidas por `conversationId` (a mesma ligação nos dois lados conta uma vez);
 * - conectada sem `/bind` ainda: conta, pois o WebSocket já existe (o `/bind` pode ter dado 404 ou demorado);
 * - sessão criada e sem nenhuma conexão: conta só por `graceMs` (a pessoa acabou de tocar em ligar).
 * Antes do `/bind` o servidor não sabe qual sessão é qual conexão, então uma ligação conectada e
 * ainda não vinculada pode contar em dobro por até a graça: o erro é a favor de esperar, nunca de cortar.
 */
export function countActiveCalls(input: ActiveCallsInput): number {
  const graceMs = input.graceMs ?? PENDING_SESSION_GRACE_MS;
  const open = new Set([...input.boundConversationIds, ...input.connectedConversationIds]);
  let arriving = 0;
  for (const createdAt of input.pendingCreatedAts) {
    if (input.now - createdAt < graceMs) arriving += 1;
  }
  return open.size + arriving;
}
