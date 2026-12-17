import type { PlaygroundContextProvider } from "@/features/agent/domain/prompt-context";
import { buildSimulatedMapContext, buildSimulatedMemoryContext } from "./domain/simulated-context";

/** Mapa e memória de teste do rascunho do admin, ligados nas rotas (raiz de composição). */
export const playgroundContext: PlaygroundContextProvider = {
  mapBlock: buildSimulatedMapContext,
  memoryBlock: buildSimulatedMemoryContext,
};
