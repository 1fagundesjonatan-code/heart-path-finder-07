import { CircleAlert, Loader2 } from "lucide-react";
import { saveCard } from "../content";
import { FOCUS_RING } from "./save-card-styles";

type Props = {
  isSubmitting: boolean;
  isSlow: boolean;
  alertMessage: string | null;
  allowSkip: boolean;
  /** Já existe um resultado guardado antes: o texto do "ver sem guardar" avisa que ele continua valendo. */
  previousSaved: boolean;
  onSkip: () => void;
};

function submitLabel(isSubmitting: boolean, hasAlert: boolean): string {
  if (isSubmitting) return saveCard.actions.submitting;
  return hasAlert ? saveCard.actions.retry : saveCard.actions.submitSave;
}

function AlertBox({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-destructive/40 p-3 text-sm font-medium text-destructive"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function SkipButton({
  isSubmitting,
  previousSaved,
  onSkip,
}: Omit<Props, "isSlow" | "alertMessage" | "allowSkip">) {
  const help = previousSaved ? saveCard.actions.skipHelpPreviousSaved : saveCard.actions.skipHelp;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!isSubmitting) onSkip();
        }}
        aria-disabled={isSubmitting}
        className={`min-h-11 w-full whitespace-normal rounded-full border border-foreground/30 px-6 py-3 text-center text-sm transition-colors hover:bg-foreground hover:text-background aria-disabled:opacity-60 ${FOCUS_RING}`}
      >
        {saveCard.actions.skip}
      </button>
      <p className="text-sm text-muted-foreground">{help}</p>
    </>
  );
}

/** Rodapé do cartão: aviso de erro, status para leitor de tela, "Guardar" e "Ver sem guardar". */
export function SaveCardActions(props: Props) {
  const { isSubmitting, isSlow, alertMessage, allowSkip } = props;
  const busyText = isSlow ? saveCard.status.slow : saveCard.actions.submitting;
  return (
    <>
      <p className="text-sm text-muted-foreground">{saveCard.summaryHint}</p>
      {alertMessage ? <AlertBox message={alertMessage} /> : null}
      <p role="status" aria-live="polite" className="sr-only">
        {isSubmitting ? busyText : ""}
      </p>
      <div className="grid gap-3">
        <button
          type="submit"
          aria-busy={isSubmitting}
          aria-disabled={isSubmitting}
          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 whitespace-normal rounded-full bg-primary px-6 py-3 text-center text-sm uppercase tracking-[0.16em] text-primary-foreground transition-colors hover:bg-primary/90 active:scale-[0.98] aria-disabled:cursor-wait aria-disabled:opacity-80 motion-reduce:transform-none ${FOCUS_RING}`}
        >
          {isSubmitting ? (
            <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" />
          ) : null}
          {submitLabel(isSubmitting, alertMessage !== null)}
        </button>
        {allowSkip ? (
          <SkipButton
            isSubmitting={isSubmitting}
            previousSaved={props.previousSaved}
            onSkip={props.onSkip}
          />
        ) : null}
      </div>
    </>
  );
}
