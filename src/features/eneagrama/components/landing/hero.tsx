import type { CSSProperties } from "react";
import { EmphasisText, Eyebrow } from "@/features/landing/components/section-header";
import { InkCardBackground } from "@/features/landing/components/ink-card-background";
import { hero, resultAccess } from "../../content";
import type { SavedProgress } from "../../domain/saved-progress";
import { EnneagramSymbol } from "./enneagram-symbol";
import { StartActions } from "./start-actions";

const STAGGER_MS = 90;
const enter = (step: number): CSSProperties => ({ animationDelay: `${step * STAGGER_MS}ms` });

type Props = {
  total: number;
  saved: SavedProgress | null;
  hasResult?: boolean;
  resultSaved?: boolean;
  onStart: () => void;
  onResume: () => void;
  onShowResult?: () => void;
  onDiscard: () => void;
};

export function Hero({
  total,
  saved,
  hasResult = false,
  resultSaved = false,
  onStart,
  onResume,
  onShowResult,
  onDiscard,
}: Props) {
  const nextQuestion = saved ? Object.keys(saved.answers).length + 1 : 0;
  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="section-ink relative isolate -mt-16 overflow-clip rounded-b-[2rem] lg:rounded-b-[2.5rem]"
    >
      <InkCardBackground />
      <EnneagramSymbol className="pointer-events-none absolute -right-24 top-24 -z-10 w-[22rem] opacity-30 lg:right-16 lg:top-1/2 lg:w-[32rem] lg:-translate-y-1/2" />

      <div className="section-container relative pb-16 pt-28 md:pt-32 lg:pb-24 lg:pt-40">
        <div className="max-w-[44rem]">
          <div className="hero-in" style={enter(0)}>
            <Eyebrow>{hero.eyebrow}</Eyebrow>
          </div>
          <h1
            id="hero-title"
            style={enter(1)}
            className="hero-in display mt-6 text-balance text-[34px] leading-[1.04] text-background min-[390px]:text-[40px] md:text-[60px] xl:text-[64px]"
          >
            <span className="max-[359px]:hidden">
              <EmphasisText text={hero.title} animate />
            </span>
            <span className="hidden max-[359px]:inline">
              <EmphasisText text={hero.titleShort} animate />
            </span>
          </h1>
          <p
            style={enter(2)}
            className="hero-in mt-5 text-balance text-[22px] font-medium leading-[1.2] tracking-[-0.02em] text-[var(--gold-light)] md:text-[28px]"
          >
            {hero.tagline}
          </p>
          <p
            style={enter(3)}
            className="hero-in mt-6 max-w-[52ch] text-pretty text-lg leading-[1.55] text-muted-foreground md:text-xl"
          >
            {hero.subtitle}
          </p>
          <div style={enter(4)} className="hero-in mt-10">
            <StartActions
              saved={saved}
              hasResult={hasResult}
              onStart={onStart}
              onResume={onResume}
              onShowResult={onShowResult}
              onDiscard={onDiscard}
            />
          </div>
          <p
            style={enter(5)}
            className="hero-in mt-5 text-sm tabular-nums leading-relaxed text-muted-foreground"
          >
            {hasResult
              ? resultSaved
                ? resultAccess.metaSaved
                : resultAccess.meta
              : saved
                ? hero.savedMeta(nextQuestion, total)
                : hero.meta(total)}
            {saved && !hasResult && (
              <span className="mt-1 block text-[13px] text-muted-foreground/80">
                {hero.savedNote}
              </span>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
