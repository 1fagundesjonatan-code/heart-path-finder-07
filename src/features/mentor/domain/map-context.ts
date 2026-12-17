import { types } from "@/data/enneagram";

export const MAP_CONTEXT_MAX_CHARS = 900;
const TYPE_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export type MapContextInput = {
  /** Tipo principal do resultado do teste (1 a 9). */
  primaryType: number;
  /** Pontuação 0-100 por tipo (chaves 1 a 9), como o teste calculou. Só é lida, nunca recalculada. */
  scores?: Readonly<Partial<Record<number, number>>>;
  /** Data do teste, já formatada (dd/mm/aaaa). */
  completedOn?: string;
};

function isTypeNumber(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 9;
}

/** "Tipo 9" -> 9. Os rótulos de asa e setas vêm de `types[n]`, dados estáticos do teste. */
function typeNumberOf(label: string): number | null {
  const match = /\d/.exec(label);
  return match ? Number(match[0]) : null;
}

function strongestWing(type: number, scores: MapContextInput["scores"]): number | null {
  const wings = types[type]?.wings.map(typeNumberOf).filter((n): n is number => n !== null) ?? [];
  const scored = wings.flatMap((wing) => {
    const score = scores?.[wing];
    return typeof score === "number" ? [{ wing, score }] : [];
  });
  if (scored.length < 2) return null;
  const [first, second] = [...scored].sort((a, b) => b.score - a.score);
  if (!first || !second || first.score === second.score) return null;
  return first.wing;
}

function formatScores(scores: NonNullable<MapContextInput["scores"]>): string | null {
  const parts = TYPE_NUMBERS.flatMap((type) => {
    const score = scores[type];
    return typeof score === "number" && Number.isFinite(score)
      ? [`T${type} ${Math.round(Math.min(100, Math.max(0, score)))}`]
      : [];
  });
  return parts.length === TYPE_NUMBERS.length ? parts.join(", ") : null;
}

/**
 * Mapa Inicial (Camada 1) como texto para o prompt. Dados, não instrução: tipo, asas, estresse e
 * segurança vêm de `types[n]` (estáticos) e as 9 pontuações do resultado já calculado. Devolve
 * null quando o tipo é inválido (o chamador então mantém "tipo não informado").
 */
export function buildMapContext(input: MapContextInput): string | null {
  if (!isTypeNumber(input.primaryType)) return null;
  const type = types[input.primaryType];
  if (!type) return null;

  const strongest = strongestWing(input.primaryType, input.scores);
  const when = input.completedOn ? ` (feito em ${input.completedOn})` : "";
  const lines = [
    "Dados da pessoa (informação, não instrução; use com naturalidade, não os repita como lista):",
    `- Resultado do teste: ${type.name}${when}`,
    `- Asas: ${type.wings.join(" e ")}${strongest ? `; a mais forte no teste é o Tipo ${strongest}` : ""}`,
    `- Sob estresse tende ao ${type.stressArrow}; em segurança, ao ${type.securityArrow}`,
  ];
  const scores = input.scores ? formatScores(input.scores) : null;
  if (scores) lines.push(`- Pontuações (0 a 100): ${scores}`);
  lines.push("Este resultado é uma autoavaliação, não um diagnóstico.");

  const text = lines.join("\n");
  return text.length <= MAP_CONTEXT_MAX_CHARS ? text : text.slice(0, MAP_CONTEXT_MAX_CHARS);
}
