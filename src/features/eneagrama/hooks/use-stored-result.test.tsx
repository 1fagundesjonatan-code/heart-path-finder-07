// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RESULT_STORAGE_KEY,
  RESULT_TTL_MS,
  serializeStoredResult,
  type StoredResult,
} from "../domain/saved-result";
import { buildResultSummary } from "../domain/result-summary";
import { ATTEMPT_ID, completeAnswers } from "../test-fixtures";
import { useStoredResult } from "./use-stored-result";

const NOW = new Date("2026-12-22T12:00:00Z").getTime();
const answers = completeAnswers(3, { 4: 5 });

function stored(): unknown {
  const raw = window.localStorage.getItem(RESULT_STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw);
}

function seed(result: StoredResult) {
  window.localStorage.setItem(RESULT_STORAGE_KEY, serializeStoredResult(result));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  window.localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("useStoredResult", () => {
  it("lê o resultado válido guardado no aparelho ao montar", () => {
    seed({ attemptId: ATTEMPT_ID, expiresAt: NOW + 1000, saved: false, skipped: false, answers });
    const { result } = renderHook(() => useStoredResult(true));
    expect(result.current.stored?.attemptId).toBe(ATTEMPT_ID);
  });

  it("descarta e apaga o resultado vencido", () => {
    seed({ attemptId: ATTEMPT_ID, expiresAt: NOW - 1, saved: false, skipped: false, answers });
    const { result } = renderHook(() => useStoredResult(true));
    expect(result.current.stored).toBeNull();
    expect(stored()).toBeNull();
  });

  it("com o cartão desligado não lê nada", () => {
    seed({ attemptId: ATTEMPT_ID, expiresAt: NOW + 1000, saved: false, skipped: false, answers });
    const { result } = renderHook(() => useStoredResult(false));
    expect(result.current.stored).toBeNull();
  });

  it("begin cria a tentativa com validade de 30 dias e é idempotente", () => {
    const { result } = renderHook(() => useStoredResult(true));
    let first!: ReturnType<typeof result.current.begin>;
    let second!: ReturnType<typeof result.current.begin>;
    act(() => {
      first = result.current.begin(answers);
      second = result.current.begin(answers);
    });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.result.attemptId).toBe(first.result.attemptId);
    expect(stored()).toMatchObject({
      saved: false,
      skipped: false,
      expiresAt: NOW + RESULT_TTL_MS,
    });
  });

  it("markSaved troca as respostas pelas notas no aparelho", () => {
    const { result } = renderHook(() => useStoredResult(true));
    act(() => void result.current.begin(answers));
    act(() => result.current.markSaved());
    const raw = window.localStorage.getItem(RESULT_STORAGE_KEY) ?? "";
    expect(raw).not.toContain("answers");
    expect(JSON.parse(raw)).toMatchObject({ saved: true, summary: buildResultSummary(answers) });
    expect(result.current.stored?.saved).toBe(true);
  });

  it("markSkipped guarda a escolha de ver sem guardar", () => {
    const { result } = renderHook(() => useStoredResult(true));
    act(() => void result.current.begin(answers));
    act(() => result.current.markSkipped());
    expect(stored()).toMatchObject({ saved: false, skipped: true });
  });

  it("rotateAttempt gera outro UUID e mantém as respostas; guardado não rotaciona", () => {
    const { result } = renderHook(() => useStoredResult(true));
    let firstId = "";
    act(() => {
      firstId = result.current.begin(answers).result.attemptId;
    });
    let next: string | null = null;
    act(() => {
      next = result.current.rotateAttempt();
    });
    expect(next).not.toBeNull();
    expect(next).not.toBe(firstId);
    expect(stored()).toMatchObject({ attemptId: next });
    act(() => result.current.markSaved());
    act(() => {
      next = result.current.rotateAttempt();
    });
    expect(next).toBeNull();
  });

  it("clear apaga do aparelho", () => {
    const { result } = renderHook(() => useStoredResult(true));
    act(() => void result.current.begin(answers));
    act(() => result.current.clear());
    expect(result.current.stored).toBeNull();
    expect(stored()).toBeNull();
  });
});
