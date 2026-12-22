import { z } from "zod";
import { isCanonicalIdKey } from "./answer-keys";
import type { ResultSummary } from "./result-summary";
import type { Answers } from "./scoring";

export const RESULT_STORAGE_KEY = "eneagrama:resultado:v1";

/** Quanto tempo o resultado fica no aparelho. Depois disso, a leitura descarta e apaga. */
export const RESULT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

type StoredBase = {
  attemptId: string;
  /** Instante (ms desde 1970) a partir do qual o dado é descartado. */
  expiresAt: number;
};

/**
 * Resultado no aparelho. Enquanto não foi guardado no servidor, ficam as respostas (preciso delas
 * para enviar). Depois de guardado, ficam só as notas: o servidor já tem as respostas e o aparelho
 * não precisa manter as 162 (dado sensível) para reexibir o resultado.
 */
export type StoredResult =
  | (StoredBase & {
      saved: false;
      /** A pessoa escolheu "ver meu resultado sem guardar": ao voltar, vai direto ao resultado. */
      skipped: boolean;
      answers: Answers;
    })
  | (StoredBase & { saved: true; summary: ResultSummary });

const TYPE_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

function hasExactlyTypeKeys(record: Record<string, unknown>): boolean {
  const keys = Object.keys(record);
  return keys.length === TYPE_KEYS.length && TYPE_KEYS.every((key) => key in record);
}

const percent = z.number().min(0).max(100);

const summarySchema = z
  .object({
    scores: z.record(z.string(), percent),
    dimensions: z.record(z.string(), z.object({ C: percent, M: percent, E: percent }).strict()),
  })
  .strict()
  .refine((s) => hasExactlyTypeKeys(s.scores) && hasExactlyTypeKeys(s.dimensions));

const baseShape = {
  v: z.literal(1),
  attemptId: z.string().uuid(),
  expiresAt: z.number().int().positive(),
};

const storedSchema = z.union([
  z
    .object({
      ...baseShape,
      saved: z.literal(false),
      skipped: z.boolean(),
      answers: z.record(z.string(), z.number().int().min(1).max(5)),
    })
    .strict(),
  z.object({ ...baseShape, saved: z.literal(true), summary: summarySchema }).strict(),
]);

/**
 * Lê o resultado guardado no aparelho. Devolve null para qualquer dado inválido: JSON quebrado,
 * versão errada, prazo vencido, ou respostas que não sejam exatamente todas as afirmações do teste
 * (incompleto, id desconhecido, chave não canônica ou a mais).
 */
export function parseStoredResult(
  raw: string | null,
  orderedIds: readonly number[],
  now: number = Date.now(),
): StoredResult | null {
  if (raw === null) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = storedSchema.safeParse(json);
  if (!parsed.success) return null;

  const data = parsed.data;
  if (data.expiresAt <= now) return null;
  const base = { attemptId: data.attemptId, expiresAt: data.expiresAt };
  if (data.saved) return { ...base, saved: true, summary: data.summary };

  const keys = Object.keys(data.answers);
  const known = new Set(orderedIds);
  if (keys.length !== known.size) return null;
  const answers: Record<number, number> = {};
  for (const key of keys) {
    const id = Number(key);
    const value = data.answers[key];
    if (!isCanonicalIdKey(key) || !known.has(id) || value === undefined) return null;
    answers[id] = value;
  }
  return { ...base, saved: false, skipped: data.skipped, answers };
}

export function serializeStoredResult(result: StoredResult): string {
  return JSON.stringify({ v: 1, ...result });
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Lê e confere o prazo. Dado inválido ou vencido é apagado na hora. */
export function loadStoredResult(
  knownIds: readonly number[],
  storage: StorageLike | null = browserStorage(),
  now: number = Date.now(),
): StoredResult | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(RESULT_STORAGE_KEY);
    const result = parseStoredResult(raw, knownIds, now);
    if (raw !== null && result === null) storage.removeItem(RESULT_STORAGE_KEY);
    return result;
  } catch {
    return null;
  }
}

/** Devolve false quando o armazenamento não aceitou (modo privado, cota): o teste segue em memória. */
export function saveStoredResult(
  result: StoredResult,
  storage: StorageLike | null = browserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(RESULT_STORAGE_KEY, serializeStoredResult(result));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredResult(storage: StorageLike | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(RESULT_STORAGE_KEY);
  } catch {
    // Sem armazenamento, não há o que limpar.
  }
}
