import { InkCardBackground } from "@/features/landing/components/ink-card-background";
import { finalCta } from "../../content";
import type { SavedProgress } from "../../domain/saved-progress";
import { StartActions } from "./start-actions";

type Props = {
  saved: SavedProgress | null;
  hasResult?: boolean;
  onStart: () => void;
  onResume: () => void;
  onShowResult?: () => void;
  onDiscard: () => void;
};

export function FinalCta(props: Props) {
  return (
    <section
      id="cta-final"
      aria-labelledby="cta-final-titulo"
      className="section-container pt-24 md:pt-36"
    >
      <div className="section-ink relative isolate overflow-hidden rounded-[2rem] px-6 py-20 md:px-12 md:py-28 lg:rounded-[2.5rem] lg:px-16">
        <InkCardBackground />
        <h2
          id="cta-final-titulo"
          className="display max-w-3xl text-balance text-[34px] leading-[1.04] text-background md:text-[56px]"
        >
          {finalCta.title}
        </h2>
        <StartActions {...props} className="mt-10" />
      </div>
    </section>
  );
}
