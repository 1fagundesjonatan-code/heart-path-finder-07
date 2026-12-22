import { useStickyCta } from "../../hooks/use-sticky-cta";
import type { SavedProgress } from "../../domain/saved-progress";
import { StartCta } from "./start-button";
import { startLabel } from "./start-label";
import { cn } from "@/lib/utils";

const HIDE_IDS = ["cta-final", "rodape"] as const;

type Props = {
  saved: SavedProgress | null;
  hasResult?: boolean;
  onStart: () => void;
  onResume: () => void;
  onShowResult?: () => void;
};

/** Botão fixo no rodapé do celular. Não existe no desktop (md:hidden). */
export function MobileCta({ saved, hasResult = false, onStart, onResume, onShowResult }: Props) {
  const visible = useStickyCta("hero", HIDE_IDS);

  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 pt-3 backdrop-blur-sm transition-[transform,opacity] duration-300 motion-reduce:transition-none md:hidden",
        "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        visible ? "translate-y-0 opacity-100" : "invisible translate-y-full opacity-0",
      )}
    >
      <StartCta
        label={startLabel(saved, hasResult)}
        onClick={hasResult && onShowResult ? onShowResult : saved ? onResume : onStart}
        size="md"
        className="w-full justify-between"
      />
    </div>
  );
}
