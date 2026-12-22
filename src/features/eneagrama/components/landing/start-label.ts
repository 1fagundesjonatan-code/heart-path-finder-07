import { hero, resultAccess } from "../../content";
import type { SavedProgress } from "../../domain/saved-progress";

export function startLabel(saved: SavedProgress | null, hasResult = false): string {
  if (hasResult) return resultAccess.continueLabel;
  return saved ? hero.continueLabel : hero.startLabel;
}
