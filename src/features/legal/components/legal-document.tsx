import { ChevronDown } from "lucide-react";
import type { ParsedLegalDoc } from "../parse-legal-doc";
import { LegalMarkdown } from "./legal-markdown";

type Props = { doc: ParsedLegalDoc; isApproved: boolean };

const tocLinkClass =
  "focus-ring flex min-h-11 items-center rounded-md px-3 text-[15px] leading-snug text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground lg:min-h-9 lg:py-1";

function TableOfContents({ doc }: { doc: ParsedLegalDoc }) {
  return (
    <nav aria-label="Índice">
      <ul>
        {doc.sections.map((section) => (
          <li key={section.id}>
            <a href={`#${section.id}`} className={tocLinkClass}>
              {section.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ReviewNotice() {
  return (
    <p
      role="note"
      className="rounded-r-xl border-l-4 border-primary bg-secondary px-4 py-3 text-sm leading-[1.5] text-foreground/80"
    >
      <strong className="font-medium text-foreground">Versão em revisão.</strong> Este texto ainda
      não foi aprovado pelo jurídico e pode mudar. Os trechos entre [colchetes] serão preenchidos
      antes da versão final.
    </p>
  );
}

export function LegalDocument({ doc, isApproved }: Props) {
  return (
    <article>
      <header className="max-w-3xl">
        {isApproved ? null : <ReviewNotice />}
        <h1 className="display mt-6 text-balance text-4xl leading-[1.1] md:text-5xl">
          {doc.title}
        </h1>
        <p className="mt-4 text-[15px] tabular-nums text-muted-foreground">Versão {doc.version}</p>
      </header>

      <div className="mt-8 lg:mt-12 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
        <details className="group rounded-xl border border-border lg:hidden">
          <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl px-4 font-medium [&::-webkit-details-marker]:hidden">
            Índice
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="border-t border-border p-2">
            <TableOfContents doc={doc} />
          </div>
        </details>

        <aside className="hidden lg:block">
          <div className="sticky top-8 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <p className="px-3 pb-2 text-xs font-medium uppercase tracking-[0.16em] text-foreground/70">
              Neste documento
            </p>
            <TableOfContents doc={doc} />
          </div>
        </aside>

        <div className="min-w-0 max-w-3xl pb-8 [&>*:first-child]:mt-0 [&>h2:first-child]:border-0 [&>h2:first-child]:pt-0">
          <LegalMarkdown source={doc.body} />
        </div>
      </div>
    </article>
  );
}
