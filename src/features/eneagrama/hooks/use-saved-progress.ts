import { useCallback, useEffect, useState } from "react";
import { questions } from "@/data/enneagram";
import {
  clearProgress,
  loadProgress,
  saveProgress,
  type SavedProgress,
} from "../domain/saved-progress";

const ORDERED_IDS: readonly number[] = [...questions]
  .sort((a, b) => a.order - b.order)
  .map((q) => q.id);

/**
 * Progresso salvo no localStorage. Lê só depois de montar (evita divergência SSR/hidratação):
 * `saved` é null até a leitura terminar e quando não há progresso válido.
 */
export function useSavedProgress() {
  const [saved, setSaved] = useState<SavedProgress | null>(null);

  useEffect(() => {
    setSaved(loadProgress(ORDERED_IDS));
  }, []);

  const save = useCallback((progress: SavedProgress) => saveProgress(progress), []);

  const clear = useCallback(() => {
    clearProgress();
    setSaved(null);
  }, []);

  return { saved, save, clear };
}
