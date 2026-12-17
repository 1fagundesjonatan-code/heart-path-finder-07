import type { SupabaseClient } from "@supabase/supabase-js";
import { generateText, type LanguageModel, type SystemModelMessage } from "ai";
import { z } from "zod";
import { comparisonModel } from "@/integrations/ai/openai.server";
import {
  COMPARISON_MODEL_IDS,
  COMPARISON_MODEL_LABELS,
  TEXT_MODEL_LABELS,
  isTextModelId,
  type TextModelId,
} from "@/integrations/ai/models";
import {
  buildCachedInstructions,
  textModel,
  textProviderOptions,
} from "@/integrations/ai/text.server";
import { recordUsage, type AiUsageRecord } from "@/integrations/ai/usage.server";
import type { Database } from "@/integrations/supabase/types";
import { compareRequestSchema, type CompareModelRun, type CompareResponse } from "./compare-types";
import { assemblePrompt } from "./domain/assemble-prompt";
import {
  runScenarioTurns,
  type CompareGenerate,
  type CompareGenerateInput,
} from "./domain/compare-runner";
import { getCompareScenario, type CompareScenario } from "./domain/compare-scenarios";
import {
  classifyGeneration,
  providerErrorCode,
  resolveRespondingModel,
} from "./domain/generation-outcome";
import { identitySchema } from "./domain/identity";
import type { PlaygroundContextProvider } from "./domain/prompt-context";
import { isSameOrigin } from "./request-origin";

const INSTRUCTIONS_MAX_CHARS = 32_000;
const GENERATION_TIMEOUT_MS = 90_000;
const typeGuidesSchema = z.record(z.string(), z.string());

type CompareAuth = { supabase: SupabaseClient<Database>; userId: string };
type VersionRow = Pick<
  Database["public"]["Tables"]["ai_agent_versions"]["Row"],
  "id" | "persona" | "type_guides" | "identity" | "max_output_tokens"
> & { model: TextModelId };

const reply = (message: string, status: number) => new Response(message, { status });

type ModelSpec = {
  id: string;
  label: string;
  isClaude: boolean;
  model: () => LanguageModel;
};

function modelSpecs(claudeId: TextModelId): ModelSpec[] {
  return [
    {
      id: claudeId,
      label: TEXT_MODEL_LABELS[claudeId],
      isClaude: true,
      model: () => textModel(claudeId),
    },
    ...COMPARISON_MODEL_IDS.map((id) => ({
      id,
      label: COMPARISON_MODEL_LABELS[id],
      isClaude: false,
      model: () => comparisonModel(id),
    })),
  ];
}

function buildInstructionsFor(
  spec: ModelSpec,
  prompt: { stable: string; variable: string },
): string | SystemModelMessage[] {
  return spec.isClaude
    ? buildCachedInstructions(prompt.stable, prompt.variable)
    : [prompt.stable, prompt.variable].filter(Boolean).join("\n\n");
}

function createGenerator(
  spec: ModelSpec,
  scenario: CompareScenario,
  version: VersionRow,
  context: PlaygroundContextProvider,
  auth: CompareAuth,
): CompareGenerate {
  const guides = typeGuidesSchema.safeParse(version.type_guides);
  const identity = identitySchema.safeParse(version.identity);

  return async (input: CompareGenerateInput) => {
    const prompt = assemblePrompt({
      version: { persona: version.persona, typeGuides: guides.success ? guides.data : {} },
      identity: identity.success ? identity.data : {},
      channel: "playground",
      afterCrisis: input.afterCrisis,
      enneagramType: scenario.simulatedType,
      knowledgeAvailable: false,
      mapBlock: scenario.simulatedType === null ? null : context.mapBlock(scenario.simulatedType),
      memoryBlock: scenario.simulatedCommitment ? context.memoryBlock() : null,
      maxChars: INSTRUCTIONS_MAX_CHARS,
    });
    const usageBase = {
      user_id: auth.userId,
      agent_version_id: version.id,
      feature: "compare",
    } satisfies Partial<AiUsageRecord>;
    const startedAt = Date.now();

    try {
      const result = await generateText({
        model: spec.model(),
        ...(spec.isClaude ? { providerOptions: textProviderOptions() } : {}),
        abortSignal: AbortSignal.timeout(GENERATION_TIMEOUT_MS),
        instructions: buildInstructionsFor(spec, prompt),
        messages: input.turns.map((turn) => ({ role: turn.role, content: turn.content })),
        maxOutputTokens: version.max_output_tokens,
      });
      const latencyMs = Date.now() - startedAt;
      const outcome = classifyGeneration(result);
      await recordUsage({
        ...usageBase,
        model: spec.isClaude
          ? resolveRespondingModel(result.response.modelId, result.providerMetadata)
          : spec.id,
        status: outcome.kind === "text" ? "ok" : "error",
        ...(outcome.kind === "refused" ? { error_code: "refusal" } : {}),
        ...(outcome.kind === "empty"
          ? { error_code: outcome.truncated ? "truncated" : "empty" }
          : {}),
        input_tokens: result.totalUsage.inputTokens ?? 0,
        output_tokens: result.totalUsage.outputTokens ?? 0,
        cached_input_tokens: result.totalUsage.inputTokenDetails.cacheReadTokens ?? 0,
        latency_ms: latencyMs,
      });
      if (outcome.kind === "refused")
        return { kind: "failed", reason: "O modelo recusou responder." };
      if (outcome.kind === "empty") {
        return {
          kind: "failed",
          reason: outcome.truncated
            ? "O limite de saída acabou no raciocínio, sem texto. Aumente o limite da versão."
            : "O modelo devolveu resposta vazia.",
        };
      }
      return {
        kind: "text",
        text: outcome.text,
        usage: {
          inputTokens: result.totalUsage.inputTokens ?? 0,
          outputTokens: result.totalUsage.outputTokens ?? 0,
          latencyMs,
        },
      };
    } catch (error) {
      const code = providerErrorCode(error);
      console.error("compare: falha do provedor", {
        model: spec.id,
        code,
        name: error instanceof Error ? error.name : "unknown",
      });
      await recordUsage({
        ...usageBase,
        model: spec.id,
        status: "error",
        error_code: code,
        latency_ms: Date.now() - startedAt,
      });
      return {
        kind: "failed",
        reason: code === "timeout" ? "O provedor demorou demais." : "Falha ao chamar o provedor.",
      };
    }
  };
}

/** Comparação sem estado entre o Claude da versão e o gpt-5.4-mini, só no rascunho (ADR 0015). */
export async function handleCompareRequest(
  request: Request,
  auth: CompareAuth,
  context: PlaygroundContextProvider,
): Promise<Response> {
  if (!isSameOrigin(request)) return reply("Origem não permitida.", 403);

  const body = compareRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return reply("Requisição inválida.", 400);
  const scenario = getCompareScenario(body.data.scenarioId);
  if (!scenario) return reply("Cenário inválido.", 400);

  const { data, error } = await auth.supabase
    .from("ai_agent_versions")
    .select("id, persona, type_guides, identity, model, max_output_tokens")
    .eq("id", body.data.versionId)
    .maybeSingle();
  if (error) {
    console.error("compare: falha ao carregar a versão", { code: error.code });
    return reply("Não foi possível carregar a versão.", 500);
  }
  if (!data || !isTextModelId(data.model)) return reply("Versão do agente indisponível.", 404);
  const version: VersionRow = { ...data, model: data.model };

  const specs = modelSpecs(version.model);
  const runs = await Promise.all(
    Array.from({ length: body.data.runs }, async () => {
      const models: CompareModelRun[] = await Promise.all(
        specs.map(async (spec) => ({
          modelId: spec.id,
          label: spec.label,
          turns: await runScenarioTurns(
            scenario,
            createGenerator(spec, scenario, version, context, auth),
          ),
        })),
      );
      return { models };
    }),
  );

  const response: CompareResponse = {
    versionId: version.id,
    scenarioId: scenario.id,
    runs,
  };
  return Response.json(response);
}
