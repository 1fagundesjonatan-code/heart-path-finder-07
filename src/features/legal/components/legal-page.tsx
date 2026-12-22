import { Link } from "@tanstack/react-router";
import { SkipLink } from "@/features/eneagrama/components/site-chrome";
import { Logo } from "@/features/landing/components/logo";
import { SiteFooter } from "@/features/landing/components/site-footer";
import { LEGAL_DOCS_APPROVED, LEGAL_LABELS, LEGAL_PATHS } from "../legal-docs";
import type { LegalDocKey } from "../legal-docs";
import type { ParsedLegalDoc } from "../parse-legal-doc";
import { LegalDocument } from "./legal-document";

const docKeys = Object.keys(LEGAL_PATHS) as LegalDocKey[];

const navLinkClass =
  "focus-ring inline-flex min-h-11 items-center rounded-md px-3 text-[15px] text-muted-foreground transition-colors duration-150 hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground";

export function LegalPage({ docKey, doc }: { docKey: LegalDocKey; doc: ParsedLegalDoc }) {
  return (
    <>
      <SkipLink />
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-5 py-1 md:px-8">
          <Logo />
          <nav aria-label="Documentos legais" className="flex items-center">
            {docKeys.map((key) => (
              <Link
                key={key}
                to={LEGAL_PATHS[key]}
                aria-current={key === docKey ? "page" : undefined}
                className={navLinkClass}
              >
                {LEGAL_LABELS[key]}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main
        id="conteudo"
        tabIndex={-1}
        className="mx-auto max-w-6xl px-5 py-10 focus:outline-none md:px-8 md:py-16"
      >
        <LegalDocument doc={doc} isApproved={LEGAL_DOCS_APPROVED} />
      </main>
      <SiteFooter />
    </>
  );
}
