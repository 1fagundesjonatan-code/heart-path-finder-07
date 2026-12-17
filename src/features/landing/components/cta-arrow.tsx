import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { ctaIconSizes } from "./cta-styles";

const ARROW_CLASS =
  "col-start-1 row-start-1 size-4 transition-transform duration-200 ease-out motion-reduce:transition-none";

type Props = { size?: keyof typeof ctaIconSizes | null };

// A seta sai pela direita e outra entra pela esquerda dentro da pílula, que clareia no hover.
// Precisa estar dentro de um elemento com a classe `group` (ctaVariants já traz).
export function CtaArrow({ size }: Props) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/20 transition-[background-color,color] duration-200 group-hover:bg-white group-hover:text-[oklch(0.5_0.1_80)] motion-reduce:transition-none",
        ctaIconSizes[size ?? "md"],
      )}
    >
      <ArrowRight
        strokeWidth={1.75}
        className={cn(
          ARROW_CLASS,
          "group-hover:translate-x-6 motion-reduce:group-hover:translate-x-0",
        )}
      />
      <ArrowRight
        strokeWidth={1.75}
        className={cn(
          ARROW_CLASS,
          "-translate-x-6 group-hover:translate-x-0 motion-reduce:translate-x-0 motion-reduce:hidden",
        )}
      />
    </span>
  );
}
