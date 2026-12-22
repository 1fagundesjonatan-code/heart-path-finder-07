import { forwardRef } from "react";
import { saveCard } from "../content";
import { SECTION_LABEL_CLASS } from "./save-card-styles";

/** Coluna de apresentação do cartão: título (recebe o foco), texto e os dois valores. */
export const SaveCardIntro = forwardRef<HTMLHeadingElement>(function SaveCardIntro(_, titleRef) {
  return (
    <div className="hero-in lg:sticky lg:top-12 lg:self-start">
      <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.16em] text-foreground/70">
        <span aria-hidden="true" className="h-0.5 w-6 shrink-0 bg-primary" />
        {saveCard.eyebrow}
      </div>
      <h1
        id="cartao-titulo"
        ref={titleRef}
        tabIndex={-1}
        className="mt-4 text-balance font-serif text-4xl leading-[1.05] outline-none md:text-6xl"
      >
        {saveCard.title}
      </h1>
      <p className="mt-6 text-pretty text-lg leading-relaxed text-muted-foreground">
        {saveCard.lead}
      </p>
      <p className="mt-4 text-[15px] text-foreground/80">{saveCard.effort}</p>
      <ul className="mt-8 hidden space-y-5 md:block">
        {saveCard.values.map((value) => (
          <li key={value.title}>
            <h2 className={`font-sans ${SECTION_LABEL_CLASS}`}>{value.title}</h2>
            <p className="mt-1 text-[15px] leading-relaxed text-foreground/85">{value.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
});
