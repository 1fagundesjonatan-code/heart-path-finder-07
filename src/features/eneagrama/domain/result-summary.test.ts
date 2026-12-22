import { describe, expect, it } from "vitest";
import { completeAnswers } from "../test-fixtures";
import { buildResultSummary, dimensionScore, rankSummary } from "./result-summary";
import { computeDimensionScore, computeScores } from "./scoring";

describe("buildResultSummary", () => {
  const answers = completeAnswers(3, { 4: 5, 7: 4 });
  const summary = buildResultSummary(answers);

  it("tem as notas e o perfil por dimensão dos nove tipos", () => {
    expect(Object.keys(summary.scores)).toHaveLength(9);
    expect(Object.keys(summary.dimensions)).toHaveLength(9);
  });

  it("o ranking reproduz o computeScores (inclusive o desempate)", () => {
    const expected = computeScores(answers).map(({ type, score }) => ({ type, score }));
    expect(rankSummary(summary)).toEqual(expected);
    expect(rankSummary(buildResultSummary(completeAnswers(3)))[0]?.type).toBe(1);
  });

  it("as dimensões reproduzem o computeDimensionScore", () => {
    expect(dimensionScore(summary, 4, "M")).toBe(computeDimensionScore(answers, 4, "M"));
    expect(dimensionScore(summary, 99, "C")).toBe(0);
  });

  it("não carrega as respostas", () => {
    expect(JSON.stringify(summary)).not.toContain("answers");
  });
});
