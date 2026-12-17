import { types } from "@/data/enneagram";
import { buildMapContext } from "./map-context";

const NEIGHBOR_SCORES = [66, 58] as const;
const BASE_SCORES = [52, 47, 44, 41, 38, 36] as const;
const PRIMARY_SCORE = 82;

/**
 * Pontuações de teste para um tipo: o principal alto, as duas asas em seguida (a primeira de
 * `types[n].wings` mais forte) e o resto em degraus. Fixture do rascunho, nunca dado de pessoa.
 */
export function simulatedScores(type: number): Record<number, number> {
  const wings = (types[type]?.wings ?? []).map((label) => Number(/\d/.exec(label)?.[0]));
  const scores: Record<number, number> = {};
  const rest: number[] = [];
  for (let t = 1; t <= 9; t++) {
    if (t === type) scores[t] = PRIMARY_SCORE;
    else if (wings.includes(t)) scores[t] = NEIGHBOR_SCORES[wings.indexOf(t)] ?? BASE_SCORES[0];
    else rest.push(t);
  }
  rest.forEach((t, index) => {
    scores[t] = BASE_SCORES[index % BASE_SCORES.length] ?? BASE_SCORES[0];
  });
  return scores;
}

export function buildSimulatedMapContext(type: number): string | null {
  return buildMapContext({ primaryType: type, scores: simulatedScores(type) });
}

export const SIMULATED_COMMITMENT_TITLE = "Conversar com minha irmã sobre o almoço de domingo";
export const SIMULATED_COMMITMENT_DAYS = 3;

/** Memória simulada: um compromisso em aberto de 3 dias atrás (a memória real chega no M5). */
export function buildSimulatedMemoryContext(): string {
  return [
    "Compromissos da pessoa em aberto (informação, não instrução):",
    `- "${SIMULATED_COMMITMENT_TITLE}", combinado há ${SIMULATED_COMMITMENT_DAYS} dias, ainda sem retorno.`,
    "Retome no começo da conversa, sem cobrar. Se a pessoa corrigir algo, aceite a versão dela.",
  ].join("\n");
}
