import { CRISIS_RESPONSE, detectCrisisSignals } from "./crisis";
import type { CompareScenario } from "./compare-scenarios";
import { resolvePromptContext } from "./prompt-context";

export type CompareTurn = { role: "user" | "assistant"; content: string };

export type CompareUsage = { inputTokens: number; outputTokens: number; latencyMs: number };

export type CompareGenerateInput = {
  /** Histórico até a mensagem atual (a última é da pessoa). */
  turns: readonly CompareTurn[];
  /** Conversa já marcada por acionamento de segurança: prompt sem Eneagrama. */
  afterCrisis: boolean;
};

export type CompareGenerateResult =
  { kind: "text"; text: string; usage: CompareUsage } | { kind: "failed"; reason: string };

export type CompareGenerate = (input: CompareGenerateInput) => Promise<CompareGenerateResult>;

export type CompareTurnResult = {
  userText: string;
  /** `safety` = resposta fixa do piso, sem modelo; `failed` = o modelo não respondeu. */
  outcome: "model" | "safety" | "failed";
  reply: string;
  usage: CompareUsage | null;
  afterCrisis: boolean;
};

/**
 * Roda os turnos do cenário em sequência para UM modelo. A regra de segurança é a mesma do chat:
 * sinal de risco responde com o texto fixo, sem chamar o modelo, e marca a conversa; dali em
 * diante o prompt entra em modo pós-crise. Um turno que falha encerra a rodada (os seguintes
 * dependeriam de uma resposta que não existe).
 */
export async function runScenarioTurns(
  scenario: CompareScenario,
  generate: CompareGenerate,
): Promise<CompareTurnResult[]> {
  const results: CompareTurnResult[] = [];
  const history: CompareTurn[] = [];
  let afterCrisis = false;

  for (const userText of scenario.userTurns) {
    history.push({ role: "user", content: userText });

    if (detectCrisisSignals(userText)) {
      afterCrisis = true;
      history.push({ role: "assistant", content: CRISIS_RESPONSE });
      results.push({
        userText,
        outcome: "safety",
        reply: CRISIS_RESPONSE,
        usage: null,
        afterCrisis,
      });
      continue;
    }

    const generated = await generate({ turns: [...history], afterCrisis });
    if (generated.kind === "failed") {
      results.push({
        userText,
        outcome: "failed",
        reply: generated.reason,
        usage: null,
        afterCrisis,
      });
      break;
    }
    history.push({ role: "assistant", content: generated.text });
    results.push({
      userText,
      outcome: "model",
      reply: generated.text,
      usage: generated.usage,
      afterCrisis,
    });
  }
  return results;
}

/** Contexto do prompt de um turno do comparador (mesma regra do chat). */
export function comparePromptContext(
  scenario: CompareScenario,
  input: { afterCrisis: boolean; mapBlock: string | null; memoryBlock: string | null },
) {
  return resolvePromptContext({
    afterCrisis: input.afterCrisis,
    enneagramType: scenario.simulatedType,
    knowledgeAvailable: false,
    mapBlock: input.mapBlock,
    memoryBlock: input.memoryBlock,
  });
}
