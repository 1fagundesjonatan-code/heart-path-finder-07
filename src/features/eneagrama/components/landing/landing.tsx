import type { SavedProgress } from "../../domain/saved-progress";
import { Creator } from "./creator";
import { Discoveries } from "./discoveries";
import { FinalCta } from "./final-cta";
import { Hero } from "./hero";
import { HighlightQuote } from "./highlight-quote";
import { HonestyNotice } from "./honesty-notice";
import { LandingFooter } from "./landing-footer";
import { LandingHeader } from "./landing-header";
import { MobileCta } from "./mobile-cta";
import { ResultPreview } from "./result-preview";
import { SampleStatement } from "./sample-statement";

type Props = {
  total: number;
  saved: SavedProgress | null;
  onStart: () => void;
  onResume: () => void;
  onDiscard: () => void;
};

export function Landing({ total, saved, onStart, onResume, onDiscard }: Props) {
  const actions = { saved, onStart, onResume, onDiscard };
  return (
    <>
      <LandingHeader />
      <main id="conteudo" tabIndex={-1} className="outline-none">
        <Hero total={total} {...actions} />
        <HonestyNotice />
        <Discoveries />
        <ResultPreview />
        <SampleStatement />
        <HighlightQuote />
        <Creator />
        <FinalCta {...actions} />
      </main>
      <LandingFooter />
      <MobileCta saved={saved} onStart={onStart} onResume={onResume} />
    </>
  );
}
