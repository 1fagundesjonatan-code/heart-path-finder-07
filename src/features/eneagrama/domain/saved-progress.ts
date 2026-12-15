import { z } from "zod";
import type { Answers } from "./scoring";

export const PROGRESS_STORAGE_KEY = "eneagrama:progresso:v1";

export type SavedProgress = { answers: Answers };

const storedSchema = z.object({
  v: z.literal(1),
  answers: z.record(z.string(), z.number().int().min(1).max(5)),
});

/** Ids das afirmações na ordem em que o teste as apresenta. */
type OrderedIds = readonly number[];

export function serializeProgress(progress: SavedProgress): string {
  return JSON.stringify({ v: 1, answers: progress.answers });
}

/**
 * Lê e valida o progresso salvo. Devolve null para qualquer dado inválido: JSON quebrado,
 * formato errado, vazio, completo, ou respostas que não sejam exatamente as N primeiras
 * afirmações da ordem do teste (ids desconhecidos, fora de ordem, com buraco ou a mais).
 */
export function parseProgress(raw: string | null, orderedIds: OrderedIds): SavedProgress | null {
  if (raw === null) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = storedSchema.safeParse(json);
  if (!parsed.success) return null;

  const keys = Object.keys(parsed.data.answers);
  const answered = keys.length;
  if (answered === 0 || answered >= orderedIds.length) return null;
  const expected = new Set(orderedIds.slice(0, answered));
  const answers: Record<number, number> = {};
  for (const key of keys) {
    const id = Number(key);
    if (!Number.isInteger(id) || !expected.has(id)) return null;
    answers[id] = parsed.data.answers[key] as number;
  }
  return { answers };
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadProgress(
  knownIds: OrderedIds,
  storage: StorageLike | null = browserStorage(),
): SavedProgress | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PROGRESS_STORAGE_KEY);
    const progress = parseProgress(raw, knownIds);
    if (raw !== null && progress === null) storage.removeItem(PROGRESS_STORAGE_KEY);
    return progress;
  } catch {
    return null;
  }
}

export function saveProgress(
  progress: SavedProgress,
  storage: StorageLike | null = browserStorage(),
): void {
  if (!storage || Object.keys(progress.answers).length === 0) return;
  try {
    storage.setItem(PROGRESS_STORAGE_KEY, serializeProgress(progress));
  } catch {
    // Armazenamento indisponível (modo privado/cota): o teste segue, sem salvar.
  }
}

export function clearProgress(storage: StorageLike | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(PROGRESS_STORAGE_KEY);
  } catch {
    // Sem armazenamento, não há o que limpar.
  }
}
