import { useCallback, useEffect, useRef, useState } from "react";
import { questions } from "@/data/enneagram";
import { buildResultSummary } from "../domain/result-summary";
import {
  clearStoredResult,
  loadStoredResult,
  RESULT_TTL_MS,
  saveStoredResult,
  type StoredResult,
} from "../domain/saved-result";
import type { Answers } from "../domain/scoring";

const ORDERED_IDS: readonly number[] = [...questions]
  .sort((a, b) => a.order - b.order)
  .map((q) => q.id);

/**
 * Resultado guardado no aparelho (`eneagrama:resultado:v1`, vale 30 dias): sobrevive a recarregar a
 * página e a uma falha de rede ao salvar. Lê só depois de montar (evita divergência SSR/hidratação).
 * `begin` é idempotente: o UUID da tentativa nasce uma vez só (inclusive no StrictMode).
 * Depois de guardado no servidor, as respostas saem do aparelho e ficam só as notas.
 */
export function useStoredResult(enabled: boolean) {
  const current = useRef<StoredResult | null>(null);
  const [stored, setStored] = useState<StoredResult | null>(null);

  const commit = useCallback((next: StoredResult | null) => {
    current.current = next;
    setStored(next);
  }, []);

  useEffect(() => {
    if (enabled) commit(loadStoredResult(ORDERED_IDS));
  }, [enabled, commit]);

  /** Guarda a tentativa nova. `created` é false quando já havia uma (não repete o evento de conclusão). */
  const begin = useCallback(
    (answers: Answers): { result: StoredResult; created: boolean } => {
      if (current.current) return { result: current.current, created: false };
      const result: StoredResult = {
        attemptId: crypto.randomUUID(),
        expiresAt: Date.now() + RESULT_TTL_MS,
        saved: false,
        skipped: false,
        answers,
      };
      saveStoredResult(result);
      commit(result);
      return { result, created: true };
    },
    [commit],
  );

  const markSaved = useCallback(() => {
    const prev = current.current;
    if (!prev || prev.saved) return;
    const next: StoredResult = {
      attemptId: prev.attemptId,
      expiresAt: prev.expiresAt,
      saved: true,
      summary: buildResultSummary(prev.answers),
    };
    saveStoredResult(next);
    commit(next);
  }, [commit]);

  /** "Ver meu resultado sem guardar": ao recarregar, a pessoa volta ao resultado, não ao cartão. */
  const markSkipped = useCallback(() => {
    const prev = current.current;
    if (!prev || prev.saved || prev.skipped) return;
    const next: StoredResult = { ...prev, skipped: true };
    saveStoredResult(next);
    commit(next);
  }, [commit]);

  /**
   * Nova tentativa (UUID novo) com as mesmas respostas. Usada quando o reenvio muda o consentimento:
   * o banco trata a mesma tentativa como idempotente e ignoraria a mudança.
   */
  const rotateAttempt = useCallback((): string | null => {
    const prev = current.current;
    if (!prev || prev.saved) return null;
    const next: StoredResult = { ...prev, attemptId: crypto.randomUUID() };
    saveStoredResult(next);
    commit(next);
    return next.attemptId;
  }, [commit]);

  const clear = useCallback(() => {
    clearStoredResult();
    commit(null);
  }, [commit]);

  return { stored, begin, markSaved, markSkipped, rotateAttempt, clear };
}
