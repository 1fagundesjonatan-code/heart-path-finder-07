import { PhoneMockup } from "@/features/landing/components/phone-mockup";
import { SectionHeader } from "@/features/landing/components/section-header";
import { resultPreview } from "../../content";

/**
 * Prévia ilustrativa: reaproveita a tela de resultado da landing (dados fictícios) com os textos
 * borrados e um selo por cima. Não é resultado real.
 */
export function ResultPreview() {
  return (
    <section
      aria-labelledby="previa-titulo"
      className="section-container grid gap-y-12 pt-20 md:pt-28 lg:grid-cols-12 lg:items-center lg:gap-x-8"
    >
      <SectionHeader id="previa-titulo" title={resultPreview.title} className="lg:col-span-5" />
      <figure className="relative mx-auto w-[min(64vw,260px)] md:w-[280px] lg:col-span-6 lg:col-start-7">
        <figcaption className="sr-only">{resultPreview.alt}</figcaption>
        <PhoneMockup
          screens={["result"]}
          className="[&_.grid-cols-2]:blur-[6px] [&_.leading-\[1\.05\]]:blur-[6px] [&_p]:blur-[6px]"
        />
        <div aria-hidden="true" className="absolute inset-x-0 top-[44%] flex justify-center">
          <span className="rounded-full border border-primary bg-background px-5 py-3 text-[15px] font-medium shadow-[0_8px_24px_-12px_oklch(0.14_0_0/30%)]">
            {resultPreview.badge}
          </span>
        </div>
      </figure>
    </section>
  );
}
