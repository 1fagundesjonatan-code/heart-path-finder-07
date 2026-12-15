import { Eyebrow } from "@/features/landing/components/section-header";
import { discoveries } from "../../content";

export function Discoveries() {
  return (
    <section aria-labelledby="descobrir-titulo" className="section-container pt-20 md:pt-28">
      <Eyebrow as="h2">
        <span id="descobrir-titulo">{discoveries.eyebrow}</span>
      </Eyebrow>
      <ol className="relative mt-12 grid gap-12 border-l border-border pl-8 lg:grid-cols-3 lg:gap-8 lg:border-l-0 lg:border-t lg:pl-0">
        {discoveries.items.map((item) => (
          <li key={item.number} className="relative lg:pt-10">
            <span
              aria-hidden="true"
              className="absolute -left-8 top-6 size-2 -translate-x-1/2 rounded-full bg-primary lg:left-0 lg:top-0 lg:-translate-y-1/2 lg:translate-x-0"
            />
            <span
              aria-hidden="true"
              className="block font-serif text-[64px] leading-none tracking-[-0.04em] tabular-nums"
            >
              {item.number}
            </span>
            <span aria-hidden="true" className="mt-3 block h-[3px] w-10 bg-primary" />
            <h3 className="mt-6 text-balance text-2xl font-medium leading-[1.15] tracking-[-0.025em]">
              {item.title}
            </h3>
            <p className="mt-3 max-w-[40ch] text-pretty text-[17px] leading-[1.65] text-muted-foreground">
              {item.text}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
