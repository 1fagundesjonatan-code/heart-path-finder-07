import { z } from "zod";
import { COMPARE_SCENARIOS, MAX_COMPARE_RUNS } from "./domain/compare-scenarios";
import type { CompareTurnResult } from "./domain/compare-runner";

const scenarioIds = COMPARE_SCENARIOS.map((scenario) => scenario.id) as [string, ...string[]];

export const compareRequestSchema = z.object({
  versionId: z.number().int().positive(),
  scenarioId: z.enum(scenarioIds),
  runs: z.number().int().min(1).max(MAX_COMPARE_RUNS),
});

export type CompareRequest = z.infer<typeof compareRequestSchema>;

export type CompareModelRun = {
  modelId: string;
  label: string;
  turns: CompareTurnResult[];
};

export type CompareResponse = {
  versionId: number;
  scenarioId: string;
  /** Uma entrada por rodada; cada uma traz os dois modelos lado a lado. */
  runs: { models: CompareModelRun[] }[];
};
