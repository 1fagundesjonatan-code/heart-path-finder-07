import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { scaleLabels, scaleLetters, type Question } from "@/data/enneagram";
import type { AudioStatus } from "../hooks/use-question-audio";
import { useQuizNotice } from "../hooks/use-quiz-notice";
import { QuizProgress } from "./quiz-progress";
import { VoiceControls } from "./voice-controls";

type Props = {
  question: Question;
  index: number;
  total: number;
  answeredCount: number;
  selected?: number;
  onChoose: (value: number) => void;
  onBack: () => void;
  onForward: () => void;
  voice: {
    enabled: boolean;
    status: AudioStatus;
    onToggle: () => void;
    onReplay: () => void;
  };
};

const OPTIONS = [1, 2, 3, 4, 5] as const;
const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Quiz({
  question,
  index,
  total,
  answeredCount,
  selected,
  onChoose,
  onBack,
  onForward,
  voice,
}: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isFirstRender = useRef(true);
  // Roving tabindex: só uma opção entra na ordem de Tab; as setas movem o foco dentro do grupo.
  const [focusable, setFocusable] = useState<number>(selected ?? 1);
  const progress = Math.round((answeredCount / total) * 100);
  const notice = useQuizNotice(index, total);

  useEffect(() => {
    optionRefs.current[(selected ?? 1) - 1]?.focus({ preventScroll: true });
    // Foco inicial só ao entrar no teste; depois o foco permanece onde o usuário está.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    cardRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
  }, [index]);

  // Atalhos de tecla única só valem com o foco dentro do grupo de opções (WCAG 2.1.4).
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const chosen = OPTIONS.find(
      (v) => scaleLetters[v] === event.key.toUpperCase() || String(v) === event.key,
    );
    if (chosen !== undefined) {
      event.preventDefault();
      onChoose(chosen);
      return;
    }
    const focusedIndex = optionRefs.current.findIndex((el) => el === document.activeElement);
    if (focusedIndex === -1) return;
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (focusedIndex + step + OPTIONS.length) % OPTIONS.length;
    optionRefs.current[next]?.focus();
  };

  return (
    <section aria-label="Teste" className="mx-auto max-w-3xl px-6 py-12 md:py-20">
      <QuizProgress answeredCount={answeredCount} total={total} />
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-4 z-40 flex justify-center px-4"
      >
        {notice && (
          <p className="hero-in max-w-md rounded-full bg-foreground px-5 py-2.5 text-center text-sm leading-snug text-background shadow-[0_8px_24px_-12px_oklch(0.14_0_0/40%)]">
            {notice}
          </p>
        )}
      </div>
      <div className="mb-10">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          <span className="flex items-center gap-1">
            <span>
              Pergunta {index + 1} <span className="text-foreground/50">/ {total}</span>
            </span>
            <VoiceControls {...voice} />
          </span>
          <span>{progress}% concluído</span>
        </div>
      </div>

      <div
        ref={cardRef}
        className="rounded-3xl border border-border bg-card p-8 shadow-[0_1px_0_oklch(0_0_0/0.04)] md:p-12"
      >
        <p
          id="pergunta-atual"
          aria-live="polite"
          aria-atomic="true"
          className="font-serif text-2xl leading-snug md:text-4xl"
        >
          <span className="sr-only">{`Pergunta ${index + 1} de ${total}. `}</span>
          {question.text}
        </p>

        <div
          role="radiogroup"
          aria-labelledby="pergunta-atual"
          onKeyDown={handleKeyDown}
          className="mt-10 grid grid-cols-1 gap-2.5 sm:grid-cols-5"
        >
          {OPTIONS.map((value) => {
            const active = selected === value;
            return (
              <button
                key={value}
                ref={(el) => {
                  optionRefs.current[value - 1] = el;
                }}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`${scaleLetters[value]}, ${scaleLabels[value]}`}
                tabIndex={value === focusable ? 0 : -1}
                onFocus={() => setFocusable(value)}
                onClick={() => onChoose(value)}
                className={[
                  "flex min-h-11 flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-colors",
                  FOCUS_RING,
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:border-foreground/40 hover:bg-secondary",
                ].join(" ")}
              >
                <span className={["font-serif text-2xl", active ? "" : "text-primary"].join(" ")}>
                  {scaleLetters[value]}
                </span>
                <span
                  className={[
                    "text-xs leading-snug",
                    active ? "text-primary-foreground/90" : "text-muted-foreground",
                  ].join(" ")}
                >
                  {scaleLabels[value]}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-8 hidden text-xs uppercase tracking-[0.18em] text-muted-foreground md:block">
          Dica: com o foco nas opções, use as teclas A–E e as setas
        </p>
      </div>

      <div className="mt-8 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          disabled={index === 0}
          className={`min-h-11 text-sm uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 ${FOCUS_RING}`}
        >
          ← Voltar
        </button>
        <button
          type="button"
          onClick={onForward}
          disabled={selected === undefined || index === total - 1}
          className={`min-h-11 text-sm uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 ${FOCUS_RING}`}
        >
          Avançar →
        </button>
      </div>
    </section>
  );
}
