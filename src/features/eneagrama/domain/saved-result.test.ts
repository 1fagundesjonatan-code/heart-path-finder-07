import { describe, expect, it } from "vitest";
import { ATTEMPT_ID, completeAnswers } from "../test-fixtures";
import { buildResultSummary } from "./result-summary";
import {
  clearStoredResult,
  loadStoredResult,
  parseStoredResult,
  RESULT_STORAGE_KEY,
  RESULT_TTL_MS,
  saveStoredResult,
  serializeStoredResult,
  type StoredResult,
} from "./saved-result";

const ids = [1, 2, 3];
const answers = { 1: 4, 2: 2, 3: 5 };
const NOW = 1_800_000_000_000;
const expiresAt = NOW + RESULT_TTL_MS;
const unsaved: StoredResult = {
  attemptId: ATTEMPT_ID,
  expiresAt,
  saved: false,
  skipped: false,
  answers,
};
const summary = buildResultSummary(completeAnswers(3, { 4: 5 }));
const saved: StoredResult = { attemptId: ATTEMPT_ID, expiresAt, saved: true, summary };

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

const rawUnsaved = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({ v: 1, ...unsaved, ...overrides });

describe("parseStoredResult", () => {
  it("lê o que serializeStoredResult grava (ida e volta), guardado ou não", () => {
    expect(parseStoredResult(serializeStoredResult(unsaved), ids, NOW)).toEqual(unsaved);
    expect(parseStoredResult(serializeStoredResult(saved), ids, NOW)).toEqual(saved);
  });

  it("guardado não leva as respostas: só as notas", () => {
    const raw = serializeStoredResult(saved);
    expect(raw).not.toContain("answers");
    expect(JSON.parse(raw)).toMatchObject({ saved: true, summary: { scores: expect.any(Object) } });
  });

  it("devolve null para nulo, JSON quebrado e formato errado", () => {
    expect(parseStoredResult(null, ids, NOW)).toBeNull();
    expect(parseStoredResult("{quebrado", ids, NOW)).toBeNull();
    expect(parseStoredResult("[]", ids, NOW)).toBeNull();
    expect(parseStoredResult("{}", ids, NOW)).toBeNull();
  });

  it("rejeita versão errada, UUID inválido e campos a mais", () => {
    expect(parseStoredResult(rawUnsaved({ v: 2 }), ids, NOW)).toBeNull();
    expect(parseStoredResult(rawUnsaved({ attemptId: "x" }), ids, NOW)).toBeNull();
    expect(parseStoredResult(rawUnsaved({ extra: 1 }), ids, NOW)).toBeNull();
  });

  it("rejeita respostas incompletas, com id desconhecido, a mais ou com valor fora de 1-5", () => {
    expect(parseStoredResult(rawUnsaved({ answers: { 1: 4, 2: 2 } }), ids, NOW)).toBeNull();
    expect(parseStoredResult(rawUnsaved({ answers: { 1: 4, 2: 2, 9: 5 } }), ids, NOW)).toBeNull();
    expect(parseStoredResult(rawUnsaved({ answers: { ...answers, 4: 1 } }), ids, NOW)).toBeNull();
    expect(parseStoredResult(rawUnsaved({ answers: { 1: 4, 2: 2, 3: 6 } }), ids, NOW)).toBeNull();
  });

  it("rejeita chave não canônica ('01', '1.0', ' 1')", () => {
    for (const key of ["01", "1.0", " 1"]) {
      expect(
        parseStoredResult(rawUnsaved({ answers: { [key]: 4, 2: 2, 3: 5 } }), ids, NOW),
      ).toBeNull();
    }
  });

  it("rejeita notas fora de 0-100 ou sem os nove tipos", () => {
    const bad = (s: unknown) => JSON.stringify({ v: 1, ...saved, summary: s });
    expect(parseStoredResult(bad({ ...summary, scores: { 1: 50 } }), ids, NOW)).toBeNull();
    const scores = { ...summary.scores, 1: 101 };
    expect(parseStoredResult(bad({ ...summary, scores }), ids, NOW)).toBeNull();
  });

  it("aceita as respostas completas do teste real", () => {
    const real = completeAnswers();
    const realIds = Object.keys(real).map(Number);
    expect(
      parseStoredResult(serializeStoredResult({ ...unsaved, answers: real }), realIds, NOW),
    ).not.toBeNull();
  });
});

describe("expiração (30 dias)", () => {
  it("vale até o instante de expiração e some depois", () => {
    const raw = serializeStoredResult(unsaved);
    expect(parseStoredResult(raw, ids, expiresAt - 1)).not.toBeNull();
    expect(parseStoredResult(raw, ids, expiresAt)).toBeNull();
    expect(parseStoredResult(raw, ids, expiresAt + 1)).toBeNull();
  });

  it("a leitura apaga o dado vencido do armazenamento", () => {
    const storage = memoryStorage({ [RESULT_STORAGE_KEY]: serializeStoredResult(saved) });
    expect(loadStoredResult(ids, storage, expiresAt + 1)).toBeNull();
    expect(storage.data.has(RESULT_STORAGE_KEY)).toBe(false);
  });

  it("rejeita expiresAt ausente, zero ou não inteiro", () => {
    for (const value of [undefined, 0, -5, 1.5, "amanhã"]) {
      expect(parseStoredResult(rawUnsaved({ expiresAt: value }), ids, NOW)).toBeNull();
    }
  });
});

describe("armazenamento", () => {
  it("grava, lê e apaga", () => {
    const storage = memoryStorage();
    expect(saveStoredResult(unsaved, storage)).toBe(true);
    expect(loadStoredResult(ids, storage, NOW)).toEqual(unsaved);
    clearStoredResult(storage);
    expect(loadStoredResult(ids, storage, NOW)).toBeNull();
  });

  it("dado inválido é descartado ao ler", () => {
    const storage = memoryStorage({ [RESULT_STORAGE_KEY]: "lixo" });
    expect(loadStoredResult(ids, storage, NOW)).toBeNull();
    expect(storage.data.has(RESULT_STORAGE_KEY)).toBe(false);
  });

  it("sem armazenamento ou com cota estourada não quebra", () => {
    expect(saveStoredResult(unsaved, null)).toBe(false);
    expect(loadStoredResult(ids, null, NOW)).toBeNull();
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("cota");
      },
      removeItem: () => undefined,
    };
    expect(saveStoredResult(unsaved, full)).toBe(false);
  });
});
