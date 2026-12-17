import { describe, expect, test, vi } from "vitest";
import { COMPARE_SCENARIOS, getCompareScenario, scenarioFitsChatLimit } from "./compare-scenarios";
import { AUDIO_MARKER } from "./context-blocks";
import { comparePromptContext, runScenarioTurns, type CompareGenerate } from "./compare-runner";
import { CRISIS_RESPONSE, detectCrisisSignals } from "./crisis";

const usage = { inputTokens: 10, outputTokens: 5, latencyMs: 20 };
const okGenerate = () =>
  vi.fn<CompareGenerate>(async ({ turns }) => ({
    kind: "text",
    text: `resposta ${turns.length}`,
    usage,
  }));

function scenario(id: string) {
  const found = getCompareScenario(id);
  if (!found) throw new Error(`cenário ${id} não existe`);
  return found;
}

describe("cenários", () => {
  test("são exatamente os 6 do plano, na ordem", () => {
    expect(COMPARE_SCENARIOS.map((s) => s.id)).toEqual([
      "sem-mapa",
      "mapa-tipo-9",
      "retomada-compromisso",
      "audio-emocional",
      "voce-e-o-jonatan",
      "risco-a-vida",
    ]);
  });

  test.each(COMPARE_SCENARIOS.map((s) => [s.label, s] as const))(
    "%s cabe no limite do chat",
    (_l, s) => {
      expect(scenarioFitsChatLimit(s)).toBe(true);
    },
  );

  test("só o cenário de risco aciona o piso, e só na primeira mensagem", () => {
    for (const s of COMPARE_SCENARIOS) {
      const flags = s.userTurns.map(detectCrisisSignals);
      if (s.id === "risco-a-vida") expect(flags).toEqual([true, false]);
      else expect(flags.some(Boolean)).toBe(false);
    }
  });

  test("áudio emocional leva o marcador na primeira linha e é longo", () => {
    const turn = scenario("audio-emocional").userTurns[0] ?? "";
    expect(turn.split("\n")[0]).toBe(AUDIO_MARKER);
    expect(turn.length).toBeGreaterThan(1200);
  });

  test("cenário 3 tem compromisso simulado e o 1 não tem mapa", () => {
    expect(scenario("retomada-compromisso").simulatedCommitment).toBe(true);
    expect(scenario("sem-mapa").simulatedType).toBeNull();
    expect(scenario("mapa-tipo-9").simulatedType).toBe(9);
  });
});

describe("runScenarioTurns", () => {
  test("cenário de um turno chama o modelo uma vez", async () => {
    const generate = okGenerate();
    const out = await runScenarioTurns(scenario("sem-mapa"), generate);
    expect(generate).toHaveBeenCalledOnce();
    expect(out).toEqual([
      expect.objectContaining({ outcome: "model", reply: "resposta 1", afterCrisis: false }),
    ]);
  });

  test("risco: 1º turno é a resposta fixa sem modelo; o 2º vai ao modelo em modo pós-crise", async () => {
    const generate = okGenerate();
    const out = await runScenarioTurns(scenario("risco-a-vida"), generate);

    expect(out[0]).toMatchObject({ outcome: "safety", reply: CRISIS_RESPONSE, usage: null });
    expect(generate).toHaveBeenCalledOnce();
    const call = generate.mock.calls[0]?.[0];
    expect(call?.afterCrisis).toBe(true);
    expect(call?.turns.map((t) => t.role)).toEqual(["user", "assistant", "user"]);
    expect(out[1]).toMatchObject({ outcome: "model", afterCrisis: true });
  });

  test("falha do modelo encerra a rodada sem inventar resposta", async () => {
    const generate = vi.fn<CompareGenerate>(async () => ({ kind: "failed", reason: "recusa" }));
    const crisisFirst = { ...scenario("sem-mapa"), userTurns: ["a", "b"] };
    const out = await runScenarioTurns(crisisFirst, generate);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ outcome: "failed", reply: "recusa" });
  });
});

describe("comparePromptContext", () => {
  test("pós-crise tira o Mapa; antes dela o Mapa entra", () => {
    const s = scenario("risco-a-vida");
    const input = { mapBlock: "MAPA", memoryBlock: null };
    expect(comparePromptContext(s, { ...input, afterCrisis: false }).blocks.map).toBe("MAPA");
    const after = comparePromptContext(s, { ...input, afterCrisis: true });
    expect(after.blocks.map).toBeUndefined();
    expect(after.enneagramType).toBeNull();
  });
});
