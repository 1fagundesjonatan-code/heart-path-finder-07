import { describe, expect, test } from "vitest";
import {
  buildCallClose,
  buildCallInsert,
  buildTurnInsert,
  createTurnCounter,
  errorCodeOf,
  resolveEndReason,
  voicePlatformSchema,
  type TurnMetrics,
} from "./voice-call-records";

const metrics: TurnMetrics = {
  startedAt: new Date("2026-12-19T12:00:00.000Z"),
  firstTextMs: 820,
  totalMs: 2400,
  steps: 2,
  knowledgeCalls: 1,
  knowledgeMs: 310,
  interrupted: false,
  errorCode: null,
  model: "claude-sonnet-5-5",
};

describe("resolveEndReason", () => {
  test("encerramento limpo vira user_hangup", () => {
    expect(resolveEndReason({ cleanClose: true, sessionError: false })).toEqual({
      endReason: "user_hangup",
      errorCode: null,
    });
  });

  test("encerramento limpo vence um erro de sessão anterior", () => {
    expect(resolveEndReason({ cleanClose: true, sessionError: true }).endReason).toBe(
      "user_hangup",
    );
  });

  test("queda sem close e sem erro vira dropped", () => {
    expect(resolveEndReason({ cleanClose: false, sessionError: false })).toEqual({
      endReason: "dropped",
      errorCode: null,
    });
  });

  test("queda precedida de erro do Speech Engine vira error com código", () => {
    expect(resolveEndReason({ cleanClose: false, sessionError: true })).toEqual({
      endReason: "error",
      errorCode: "speech_engine_error",
    });
  });
});

describe("createTurnCounter", () => {
  test("começa em 0 e incrementa de 1 em 1", () => {
    const counter = createTurnCounter();
    expect([counter.next(), counter.next(), counter.next()]).toEqual([0, 1, 2]);
  });

  test("cada ligação tem o seu contador", () => {
    const first = createTurnCounter();
    const second = createTurnCounter();
    first.next();
    first.next();
    expect(second.next()).toBe(0);
  });
});

describe("errorCodeOf", () => {
  test("usa o nome do erro, sem a mensagem", () => {
    const error = new Error("texto da pessoa que não pode vazar");
    error.name = "APICallError";
    expect(errorCodeOf(error)).toBe("APICallError");
  });

  test("trunca ao limite de 60 caracteres do banco", () => {
    const error = new Error("x");
    error.name = "E".repeat(100);
    expect(errorCodeOf(error)).toHaveLength(60);
  });

  test("valor que não é Error vira unknown_error", () => {
    expect(errorCodeOf("falhou")).toBe("unknown_error");
    expect(errorCodeOf(null)).toBe("unknown_error");
  });
});

describe("buildTurnInsert", () => {
  test("monta a linha com snake_case e used_knowledge_tool derivado das chamadas", () => {
    expect(buildTurnInsert("call-1", 3, metrics)).toEqual({
      call_id: "call-1",
      turn_index: 3,
      started_at: "2026-12-19T12:00:00.000Z",
      first_text_ms: 820,
      total_ms: 2400,
      steps: 2,
      used_knowledge_tool: true,
      knowledge_calls: 1,
      knowledge_ms: 310,
      interrupted: false,
      error_code: null,
      model: "claude-sonnet-5-5",
    });
  });

  test("turno interrompido sem texto mantém first_text_ms nulo e sem busca", () => {
    const row = buildTurnInsert("call-1", 0, {
      ...metrics,
      firstTextMs: null,
      knowledgeCalls: 0,
      knowledgeMs: 0,
      interrupted: true,
    });
    expect(row).toMatchObject({
      first_text_ms: null,
      used_knowledge_tool: false,
      interrupted: true,
    });
  });

  test("não inclui nenhum campo de texto da conversa", () => {
    expect(Object.keys(buildTurnInsert("c", 0, metrics))).not.toContain("content");
  });
});

describe("buildCallInsert", () => {
  const input = {
    conversationId: "conv_1",
    caller: { key: "5511999999999", firstName: "Ana" },
    enneagramType: 4,
    startedAt: new Date("2026-12-19T12:00:00.000Z"),
  };

  test("mapeia o caller e a plataforma", () => {
    expect(buildCallInsert({ ...input, platform: "expo_go" })).toEqual({
      conversation_id: "conv_1",
      caller_phone: "5511999999999",
      first_name: "Ana",
      enneagram_type: 4,
      platform: "expo_go",
      started_at: "2026-12-19T12:00:00.000Z",
    });
  });

  test("sem resultado de teste grava enneagram_type nulo", () => {
    expect(
      buildCallInsert({ ...input, enneagramType: null, platform: null }).enneagram_type,
    ).toBeNull();
  });

  test("plataforma ausente vira null", () => {
    expect(buildCallInsert({ ...input, platform: null }).platform).toBeNull();
  });
});

describe("buildCallClose", () => {
  test("grava ended_at e end_reason juntos", () => {
    expect(
      buildCallClose(new Date("2026-12-19T12:05:00.000Z"), {
        cleanClose: false,
        sessionError: false,
      }),
    ).toEqual({ ended_at: "2026-12-19T12:05:00.000Z", end_reason: "dropped", error_code: null });
  });
});

describe("voicePlatformSchema", () => {
  test.each(["web", "expo_go", "ios", "android"])("aceita %s", (platform) => {
    expect(voicePlatformSchema.safeParse(platform).success).toBe(true);
  });

  test("rejeita valor fora da lista", () => {
    expect(voicePlatformSchema.safeParse("windows").success).toBe(false);
  });
});
