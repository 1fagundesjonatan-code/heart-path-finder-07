import { highlightQuote } from "../../content";

export function HighlightQuote() {
  return (
    <section className="section-container pt-24 text-center md:pt-36">
      <span aria-hidden="true" className="mx-auto block h-[3px] w-10 bg-primary" />
      <p className="display mx-auto mt-8 max-w-4xl text-balance text-[32px] leading-[1.1] md:text-[52px]">
        {highlightQuote}
      </p>
    </section>
  );
}
