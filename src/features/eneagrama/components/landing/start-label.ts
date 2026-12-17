import { hero } from "../../content";
import type { SavedProgress } from "../../domain/saved-progress";

export function startLabel(saved: SavedProgress | null): string {
  return saved ? hero.continueLabel : hero.startLabel;
}
