import { describe, expect, test } from "vitest";
import {
  PROGRESS_STORAGE_KEY,
  clearProgress,
  loadProgress,
  parseProgress,
  saveProgress,
  serializeProgress,
} from "./saved-progress";

const ids = [10, 11, 12, 13];

const raw = (answers: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ v: 1, answers, ...extra });

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("parseProgress", () => {
  test("round-trip de um progresso válido (primeiras N na ordem)", () => {
    const progress = { answers: { 10: 3, 11: 5 } };
    expect(parseProgress(serializeProgress(progress), ids)).toEqual(progress);
  });

  test("null quando não há nada salvo", () => {
    expect(parseProgress(null, ids)).toBeNull();
  });

  test("descarta JSON inválido, formato errado e versão desconhecida", () => {
    expect(parseProgress("{nope", ids)).toBeNull();
    expect(parseProgress(JSON.stringify({ v: 2, answers: { 10: 1 } }), ids)).toBeNull();
    expect(parseProgress(JSON.stringify({ answers: {} }), ids)).toBeNull();
    expect(parseProgress("42", ids)).toBeNull();
  });

  test("descarta resposta fora de 1-5 ou não inteira", () => {
    expect(parseProgress(raw({ 10: 6 }), ids)).toBeNull();
    expect(parseProgress(raw({ 10: 2.5 }), ids)).toBeNull();
  });

  test("descarta ids desconhecidos", () => {
    expect(parseProgress(raw({ 99: 3 }), ids)).toBeNull();
    expect(parseProgress(raw({ abc: 3 }), ids)).toBeNull();
  });

  test("descarta respostas fora de ordem (não são as primeiras N)", () => {
    expect(parseProgress(raw({ 11: 3, 12: 3 }), ids)).toBeNull();
    expect(parseProgress(raw({ 12: 3 }), ids)).toBeNull();
  });

  test("descarta buraco no meio", () => {
    expect(parseProgress(raw({ 10: 3, 12: 3 }), ids)).toBeNull();
  });

  test("descarta ids a mais (mais respostas que o permitido ou id extra)", () => {
    expect(parseProgress(raw({ 10: 3, 11: 3, 99: 3 }), ids)).toBeNull();
    expect(parseProgress(raw({ 10: 3, 11: 3, 12: 3, 13: 3 }), ids)).toBeNull();
  });

  test("descarta vazio", () => {
    expect(parseProgress(raw({}), ids)).toBeNull();
  });

  test("aceita só as primeiras N mesmo com chaves em outra ordem no JSON", () => {
    expect(parseProgress(raw({ 11: 2, 10: 4 }), ids)).toEqual({ answers: { 10: 4, 11: 2 } });
  });
});

describe("armazenamento", () => {
  test("salva, carrega e limpa", () => {
    const storage = memoryStorage();
    saveProgress({ answers: { 10: 4 } }, storage);
    expect(loadProgress(ids, storage)).toEqual({ answers: { 10: 4 } });
    clearProgress(storage);
    expect(loadProgress(ids, storage)).toBeNull();
  });

  test("não salva progresso sem respostas", () => {
    const storage = memoryStorage();
    saveProgress({ answers: {} }, storage);
    expect(storage.data.size).toBe(0);
  });

  test("remove entrada inválida ao carregar", () => {
    const storage = memoryStorage({ [PROGRESS_STORAGE_KEY]: "lixo" });
    expect(loadProgress(ids, storage)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  test("remove entrada com buraco ao carregar", () => {
    const storage = memoryStorage({ [PROGRESS_STORAGE_KEY]: raw({ 10: 3, 12: 3 }) });
    expect(loadProgress(ids, storage)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  test("storage que lança erro não quebra", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadProgress(ids, broken)).toBeNull();
    expect(() => saveProgress({ answers: { 10: 1 } }, broken)).not.toThrow();
    expect(() => clearProgress(broken)).not.toThrow();
  });

  test("sem storage (SSR) devolve null", () => {
    expect(loadProgress(ids, null)).toBeNull();
  });
});
