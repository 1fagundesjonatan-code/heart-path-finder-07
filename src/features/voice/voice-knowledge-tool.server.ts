import { tool } from "ai";
import type { SearchKnowledgeOutput } from "@/features/agent/chat-types";
import type { createSearchKnowledgeTool } from "@/features/agent/knowledge/search.server";
import { TimeoutError, withTimeout } from "./domain/with-timeout";

/** Prazo da busca na base (embedding + RPC) dentro de um turno: passou disso, o Guia segue sem a base. */
export const KNOWLEDGE_SEARCH_TIMEOUT_MS = 2_500;

/** O que o modelo recebe quando a busca estourou o prazo ou falhou: curto e sem erro técnico. */
export const KNOWLEDGE_UNAVAILABLE_RESULT = {
  results: [],
  unavailable: true,
  message:
    "A busca na base de conhecimento está indisponível agora. Responda com o que você sabe, sem citar a base nem dizer que a consulta falhou.",
} as const;

/** Resultado por consulta dentro de um turno (a consulta é a chave; vive só o turno). */
export type KnowledgeSearchCache = Map<string, Promise<KnowledgeToolResult>>;
type KnowledgeToolResult = SearchKnowledgeOutput | typeof KNOWLEDGE_UNAVAILABLE_RESULT;

export type KnowledgeToolTiming = { calls: number; totalMs: number };

type KnowledgeTool = ReturnType<typeof createSearchKnowledgeTool>;
type KnowledgeInput = { query: string };
type KnowledgeExecuteOptions = Parameters<NonNullable<KnowledgeTool["execute"]>>[1];

/**
 * Envolve a tool de busca da voz com prazo e medição. Estourou o prazo ou deu erro: aborta o trabalho
 * por baixo (embedding e RPC recebem o `abortSignal`) e devolve um resultado "indisponível" em vez de
 * lançar, para o turno nunca ficar mudo esperando a rede. O log não leva a consulta nem o erro.
 */
export function withKnowledgeDeadline(
  base: KnowledgeTool,
  timing: { current: KnowledgeToolTiming },
  deadlineMs: number = KNOWLEDGE_SEARCH_TIMEOUT_MS,
  cache?: KnowledgeSearchCache,
) {
  const baseExecute = base.execute;
  if (!baseExecute) throw new Error("searchKnowledge sem execute");

  return tool({
    description: base.description,
    inputSchema: base.inputSchema,
    execute: (input: KnowledgeInput, options: KnowledgeExecuteOptions) => {
      // nova tentativa do modelo no mesmo turno pedindo a mesma consulta: reaproveita, sem contar nem cobrar de novo
      const key = input.query.trim().toLowerCase();
      const cached = cache?.get(key);
      if (cached) return cached;
      const search = run(input, options);
      cache?.set(key, search);
      return search;
    },
  });

  async function run(
    input: KnowledgeInput,
    options: KnowledgeExecuteOptions,
  ): Promise<KnowledgeToolResult> {
    const startedAt = performance.now();
    const deadline = new AbortController();
    const signals = [deadline.signal, options.abortSignal].filter(
      (signal): signal is AbortSignal => signal !== undefined,
    );
    let timedOut = false;
    let failed = false;
    let aborted = false;
    try {
      const search = Promise.resolve(
        baseExecute(input, { ...options, abortSignal: AbortSignal.any(signals) }),
      );
      return await withTimeout(search as Promise<SearchKnowledgeOutput>, deadlineMs);
    } catch (error) {
      timedOut = error instanceof TimeoutError;
      aborted = !timedOut && options.abortSignal?.aborted === true;
      failed = !timedOut && !aborted;
      deadline.abort();
      return KNOWLEDGE_UNAVAILABLE_RESULT;
    } finally {
      const ms = Math.round(performance.now() - startedAt);
      timing.current = { calls: timing.current.calls + 1, totalMs: timing.current.totalMs + ms };
      console.info("voz: searchKnowledge", { ms, timedOut, failed, aborted });
    }
  }
}
