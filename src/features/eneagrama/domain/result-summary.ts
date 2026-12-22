import { questions, type Question } from "@/data/enneagram";
import {
  computeDimensionScore,
  computeScores,
  TYPE_NUMBERS,
  type Answers,
  type DimensionKey,
  type TypeScore,
} from "./scoring";

export type DimensionScores = Record<DimensionKey, number>;

/**
 * Tudo o que a tela de resultado precisa, sem as respostas: nota (0-100) de cada tipo e o perfil
 * por dimensão de cada tipo. É o que fica no aparelho depois que o servidor guardou o resultado.
 * Chaves de tipo em texto ("1".."9"): é como o JSON as devolve.
 */
export type ResultSummary = {
  scores: Record<string, number>;
  dimensions: Record<string, DimensionScores>;
};

export function buildResultSummary(
  answers: Answers,
  items: readonly Question[] = questions,
): ResultSummary {
  const scores: Record<string, number> = {};
  const dimensions: Record<string, DimensionScores> = {};
  for (const { type, score } of computeScores(answers, items)) scores[String(type)] = score;
  for (const type of TYPE_NUMBERS) {
    const score = (key: DimensionKey) => computeDimensionScore(answers, type, key, items);
    dimensions[String(type)] = { C: score("C"), M: score("M"), E: score("E") };
  }
  return { scores, dimensions };
}

/** Mesma ordem de `computeScores`: nota decrescente; empate desfeito pelo número do tipo. */
export function rankSummary(summary: ResultSummary): Array<Pick<TypeScore, "type" | "score">> {
  return TYPE_NUMBERS.map((type) => ({ type, score: summary.scores[String(type)] ?? 0 })).sort(
    (a, b) => b.score - a.score || a.type - b.type,
  );
}

export function dimensionScore(summary: ResultSummary, type: number, key: DimensionKey): number {
  return summary.dimensions[String(type)]?.[key] ?? 0;
}
