import { describe, expect, test } from "vitest";
import {
  buildModelTurns,
  CALL_START_SIGNAL,
  greetingFor,
  isCallStart,
  transcriptToTurns,
} from "./voice-session";

const caller = { key: "5511999990000", firstName: "Ana", enneagramType: 4 };

describe("transcriptToTurns", () => {
  test("converte agent em assistant e descarta falas vazias", () => {
    expect(
      transcriptToTurns([
        { role: "agent", content: "Oi, Ana" },
        { role: "user", content: "  " },
        { role: "user", content: "tudo bem" },
      ]),
    ).toEqual([
      { role: "assistant", content: "Oi, Ana" },
      { role: "user", content: "tudo bem" },
    ]);
  });
});

describe("buildModelTurns", () => {
  test("junta a memória antes da ligação atual e começa no usuário", () => {
    const memory = [
      { role: "assistant" as const, content: "saudação antiga" },
      { role: "user" as const, content: "falei de trabalho" },
      { role: "assistant" as const, content: "entendi" },
    ];
    const turns = buildModelTurns(memory, [
      { role: "agent", content: "Oi de novo" },
      { role: "user", content: "voltei" },
    ]);
    expect(turns[0]).toEqual({ role: "user", content: "falei de trabalho" });
    expect(turns.at(-1)).toEqual({ role: "user", content: "voltei" });
    expect(turns).toHaveLength(4);
  });

  test("respeita o limite da memória", () => {
    const memory = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 === 0 ? ("user" as const) : ("assistant" as const),
      content: `m${i}`,
    }));
    const turns = buildModelTurns(memory, [{ role: "user", content: "agora" }], 4);
    expect(turns.map((t) => t.content)).toEqual(["m6", "m7", "m8", "m9", "agora"]);
  });

  test("sem fala nova da pessoa devolve vazio", () => {
    expect(buildModelTurns([], [{ role: "agent", content: "Oi" }])).toEqual([]);
  });
});

describe("greetingFor", () => {
  test("usa o nome e muda na volta", () => {
    expect(greetingFor(caller, false)).toContain("Ana");
    expect(greetingFor(caller, true)).toContain("de novo");
  });
});

describe("sinal de início da ligação", () => {
  test("só o sinal é início; com fala real não é", () => {
    expect(isCallStart([{ role: "user", content: CALL_START_SIGNAL }])).toBe(true);
    expect(
      isCallStart([
        { role: "user", content: CALL_START_SIGNAL },
        { role: "agent", content: "Oi" },
        { role: "user", content: "oi" },
      ]),
    ).toBe(false);
  });

  test("o sinal nunca vai para o modelo nem para a memória", () => {
    expect(transcriptToTurns([{ role: "user", content: CALL_START_SIGNAL }])).toEqual([]);
  });
});
