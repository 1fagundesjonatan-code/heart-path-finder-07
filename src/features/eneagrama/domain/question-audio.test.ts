import { describe, expect, test } from "vitest";
import {
  nextQuestionId,
  parseVoicePreference,
  questionAudioUrl,
  serializeVoicePreference,
} from "./question-audio";

describe("questionAudioUrl", () => {
  test("monta o caminho a partir do id da pergunta", () => {
    expect(questionAudioUrl(102)).toBe("/audio/eneagrama/102.m4a");
  });
});

describe("nextQuestionId", () => {
  const ordered = [{ id: 102 }, { id: 20 }, { id: 7 }];

  test("retorna o id da pergunta seguinte na ordem do teste", () => {
    expect(nextQuestionId(ordered, 0)).toBe(20);
  });

  test("retorna undefined na última pergunta e fora do intervalo", () => {
    expect(nextQuestionId(ordered, 2)).toBeUndefined();
    expect(nextQuestionId(ordered, 9)).toBeUndefined();
    expect(nextQuestionId([], 0)).toBeUndefined();
  });
});

describe("preferência de voz", () => {
  test("liga por padrão quando nada foi salvo ou o valor é desconhecido", () => {
    expect(parseVoicePreference(null)).toBe(true);
    expect(parseVoicePreference("")).toBe(true);
    expect(parseVoicePreference("lixo")).toBe(true);
  });

  test("respeita o valor salvo e faz round-trip", () => {
    expect(parseVoicePreference(serializeVoicePreference(false))).toBe(false);
    expect(parseVoicePreference(serializeVoicePreference(true))).toBe(true);
  });
});
