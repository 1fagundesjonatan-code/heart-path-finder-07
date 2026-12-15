import type { Testimonial } from "../../content";

/** Pronta, porém oculta: não renderiza nada enquanto a lista estiver vazia. */
export function Testimonials({ items }: { items: readonly Testimonial[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Depoimentos" className="section-container pt-16">
      <ul className="grid gap-8 md:grid-cols-2">
        {items.map((item) => (
          <li key={`${item.author}-${item.quote}`}>
            <figure>
              <blockquote className="font-serif text-xl leading-snug">{item.quote}</blockquote>
              <figcaption className="mt-3 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                {item.author}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}
