import { useRef, useState, type KeyboardEvent } from "react";
import { SectionHeader } from "@/features/landing/components/section-header";
import { scaleLabels, scaleLetters } from "@/data/enneagram";
import { cn } from "@/lib/utils";
import { sampleStatement } from "../../content";

const OPTIONS = [1, 2, 3, 4, 5] as const;

/** Demonstração da escala A–E. Estado local: não salva nada e não toca áudio. */
export function SampleStatement() {
  const [selected, setSelected] = useState<number | null>(null);
  const [focusable, setFocusable] = useState(0);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const choose = (index: number) => {
    setSelected(index);
    setFocusable(index);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (focusable + step + OPTIONS.length) % OPTIONS.length;
    choose(next);
    refs.current[next]?.focus();
  };

  return (
    <section aria-labelledby="exemplo-titulo" className="section-container pt-20 md:pt-28">
      <SectionHeader id="exemplo-titulo" title={sampleStatement.title} />
      <div className="mt-10 max-w-3xl rounded-3xl border border-border bg-card p-6 shadow-[0_1px_0_oklch(0_0_0/0.04)] md:p-10">
        <p id="exemplo-afirmacao" className="font-serif text-2xl leading-snug md:text-3xl">
          {sampleStatement.text}
        </p>
        <div
          role="radiogroup"
          aria-labelledby="exemplo-afirmacao"
          onKeyDown={handleKeyDown}
          className="mt-8 grid grid-cols-1 gap-2.5 sm:grid-cols-5"
        >
          {OPTIONS.map((value, index) => {
            const active = selected === index;
            return (
              <button
                key={value}
                ref={(el) => {
                  refs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`${scaleLetters[value]}, ${scaleLabels[value]}`}
                tabIndex={index === focusable ? 0 : -1}
                onFocus={() => setFocusable(index)}
                onClick={() => choose(index)}
                className={cn(
                  "focus-ring flex min-h-11 flex-row items-center gap-3 rounded-2xl border p-4 text-left transition-colors sm:flex-col sm:items-start sm:gap-2",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:border-foreground/40 hover:bg-secondary",
                )}
              >
                <span className={cn("font-serif text-2xl", !active && "text-primary")}>
                  {scaleLetters[value]}
                </span>
                <span
                  className={cn(
                    "text-xs leading-snug",
                    active ? "text-primary-foreground/90" : "text-muted-foreground",
                  )}
                >
                  {scaleLabels[value]}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-6 text-sm text-muted-foreground">{sampleStatement.hint}</p>
      </div>
    </section>
  );
}
