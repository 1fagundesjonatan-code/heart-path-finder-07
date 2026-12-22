import { saveCard } from "../content";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

type Props = { saved: true } | { saved: false; onSave: () => void };

/** Faixa do resultado: confirma que foi guardado ou convida quem escolheu "ver sem guardar". */
export function ResultBanner(props: Props) {
  if (props.saved) {
    return (
      <p className="mb-8 border-l-2 border-primary bg-primary/[0.08] px-5 py-4 text-[15px] leading-relaxed text-foreground/90">
        {saveCard.resultBanner.saved}
      </p>
    );
  }
  return (
    <div className="mb-8 flex flex-col gap-3 border-l-2 border-primary bg-primary/[0.08] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[15px] leading-relaxed text-foreground/90">
        {saveCard.resultBanner.offer}
      </p>
      <button
        type="button"
        onClick={props.onSave}
        className={`min-h-11 shrink-0 rounded-full border border-foreground/30 px-5 py-2 text-sm transition-colors hover:bg-foreground hover:text-background ${FOCUS_RING}`}
      >
        {saveCard.resultBanner.offerAction}
      </button>
    </div>
  );
}
