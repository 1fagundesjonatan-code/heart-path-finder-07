import { CrisisNote } from "@/features/landing/components/crisis-note";
import { footer } from "@/features/landing/content";
import { NON_DIAGNOSTIC_TEXT } from "../non-diagnostic-notice";

const LINK_CLASS =
  "focus-ring inline-flex min-h-11 items-center rounded-sm text-[15px] text-muted-foreground transition-colors duration-150 hover:text-foreground";

export function LandingFooter() {
  return (
    <footer id="rodape" className="section-container pb-24 pt-24 md:pb-0 md:pt-36">
      <CrisisNote />
      <div className="mt-8 flex flex-col gap-3 py-6 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
        <p role="note" className="max-w-2xl text-sm leading-relaxed">
          {NON_DIAGNOSTIC_TEXT}
        </p>
        <div className="flex items-center gap-6">
          <a
            href={footer.instagram.href}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK_CLASS}
          >
            {footer.instagram.handle}
            <span className="sr-only"> no Instagram (abre em nova aba)</span>
          </a>
          <span>© The Self Map</span>
        </div>
      </div>
    </footer>
  );
}
