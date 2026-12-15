import { ctaVariants } from "@/features/landing/components/cta-styles";
import { CtaArrow } from "@/features/landing/components/cta-arrow";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  onClick: () => void;
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** Botão dourado do app (mesmo da landing), com a seta animada. */
export function StartCta({ label, onClick, size = "lg", className }: Props) {
  return (
    <button type="button" onClick={onClick} className={cn(ctaVariants({ size }), className)}>
      {label}
      <CtaArrow size={size} />
    </button>
  );
}
