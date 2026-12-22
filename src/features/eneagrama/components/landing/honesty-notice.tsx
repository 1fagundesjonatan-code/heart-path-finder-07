import { Eye } from "lucide-react";
import { honesty } from "../../content";
import { isAssessmentCardEnabled } from "../../flags";

export function HonestyNotice() {
  return (
    <section aria-labelledby="honestidade-titulo" className="section-container pt-16 md:pt-24">
      <div className="max-w-3xl border-l-2 border-primary bg-primary/[0.08] py-6 pl-5 pr-5 md:py-8 md:pl-8 md:pr-8">
        <Eye aria-hidden="true" strokeWidth={1.5} className="size-6 text-foreground/70" />
        <h2
          id="honestidade-titulo"
          className="display mt-4 text-balance text-2xl leading-[1.15] md:text-[32px]"
        >
          {honesty.title}
        </h2>
        <div className="mt-5 space-y-4 text-pretty text-[17px] leading-[1.65] text-foreground/85">
          <p>
            {honesty.lead +
              (isAssessmentCardEnabled() ? honesty.endings.cardOn : honesty.endings.cardOff)}
          </p>
          {honesty.paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </div>
    </section>
  );
}
