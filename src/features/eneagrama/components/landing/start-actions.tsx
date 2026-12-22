import { useState } from "react";
import { textLinkClass } from "@/features/landing/components/cta-styles";
import { cn } from "@/lib/utils";
import { hero } from "../../content";
import type { SavedProgress } from "../../domain/saved-progress";
import { StartCta } from "./start-button";
import { startLabel } from "./start-label";

type Props = {
  saved: SavedProgress | null;
  /** Há um resultado completo guardado no aparelho (fase 0a): o botão principal vira "Ver meu resultado". */
  hasResult?: boolean;
  onStart: () => void;
  onResume: () => void;
  onShowResult?: () => void;
  onDiscard: () => void;
  className?: string;
};

export function StartActions({
  saved,
  hasResult = false,
  onStart,
  onResume,
  onShowResult,
  onDiscard,
  className,
}: Props) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className={cn("flex flex-col items-start gap-3", className)}>
      <StartCta
        label={startLabel(saved, hasResult)}
        onClick={hasResult && onShowResult ? onShowResult : saved ? onResume : onStart}
        className="min-w-[17rem]"
      />

      {(saved || hasResult) && !confirming && (
        <button type="button" onClick={() => setConfirming(true)} className={textLinkClass}>
          {hero.restartLabel}
        </button>
      )}

      {(saved || hasResult) && confirming && (
        <div
          role="alertdialog"
          aria-label={hero.restartConfirm}
          className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 text-left text-[15px] text-card-foreground"
        >
          <p>{hero.restartConfirm}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                onDiscard();
              }}
              className="focus-ring min-h-11 rounded-full bg-foreground px-5 text-[15px] font-medium text-background"
            >
              {hero.restartConfirmAction}
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => setConfirming(false)}
              className="focus-ring min-h-11 rounded-full border border-border px-5 text-[15px] font-medium"
            >
              {hero.restartCancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
