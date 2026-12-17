import type { TypeNumber } from "@/features/mapas/reference/schema";

/**
 * Regra do símbolo (ADR 0020): o 9 fica no topo; o triângulo liga 3, 6 e 9; o hexágono liga 1, 4, 2, 8, 5 e 7.
 * Estresse segue as linhas na ordem listada abaixo (o 9 vai ao 6, o 6 ao 3, o 3 ao 9; o 1 vai ao 4, o 4 ao 2...).
 * Crescimento segue o sentido inverso.
 */
const STRESS_CYCLES: readonly (readonly TypeNumber[])[] = [
  [9, 6, 3],
  [1, 4, 2, 8, 5, 7],
];

export type Arrows = { growth: TypeNumber; stress: TypeNumber };

export function arrowsFor(type: TypeNumber): Arrows {
  const cycle = STRESS_CYCLES.find((c) => c.includes(type));
  if (!cycle) throw new Error(`Tipo sem ciclo no símbolo: ${type}`);
  const index = cycle.indexOf(type);
  const size = cycle.length;
  return {
    stress: cycle[(index + 1) % size],
    growth: cycle[(index - 1 + size) % size],
  };
}
