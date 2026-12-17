import { AFTER_CRISIS_BLOCK, type ContextBlocks } from "./context-blocks";

export type PromptContextInput = {
  /** Conversa marcada após acionamento do piso de segurança. */
  afterCrisis: boolean;
  /** Tipo do Mapa (real ou simulado). */
  enneagramType: number | null;
  knowledgeAvailable: boolean;
  mapBlock: string | null;
  memoryBlock: string | null;
};

export type PromptContext = {
  enneagramType: number | null;
  knowledgeAvailable: boolean;
  blocks: ContextBlocks;
};

/**
 * Decide o que entra no prompt. Depois de um acionamento de segurança o Eneagrama não volta à
 * conversa: sem tipo (o prompt manda não presumir), sem guia do tipo, sem Mapa, sem memória e sem
 * base de conhecimento (que traz conteúdo do método). Entra só o bloco de cuidado.
 */
export function resolvePromptContext(input: PromptContextInput): PromptContext {
  if (input.afterCrisis) {
    return {
      enneagramType: null,
      knowledgeAvailable: false,
      blocks: { afterCrisis: AFTER_CRISIS_BLOCK },
    };
  }
  return {
    enneagramType: input.enneagramType,
    knowledgeAvailable: input.knowledgeAvailable,
    blocks: { map: input.mapBlock, memory: input.memoryBlock },
  };
}

/** Porta do rascunho: quem monta o Mapa e a memória de teste (implementada fora de `agent`). */
export type PlaygroundContextProvider = {
  mapBlock: (type: number) => string | null;
  memoryBlock: () => string;
};
