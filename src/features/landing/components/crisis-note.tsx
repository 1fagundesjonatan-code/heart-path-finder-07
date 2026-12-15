import { cn } from "@/lib/utils";
import { footer } from "../content";

export function CrisisNote({ className }: { className?: string }) {
  return (
    <p
      role="note"
      className={cn(
        "rounded-xl bg-secondary px-5 py-4 text-[15px] leading-[1.5] md:px-6",
        className,
      )}
    >
      <strong className="font-medium">{footer.crisis.lead}</strong>{" "}
      <a
        href="tel:188"
        className="focus-ring rounded-sm font-medium underline decoration-primary decoration-2 underline-offset-4"
      >
        {footer.crisis.action}
      </a>{" "}
      {footer.crisis.rest}
    </p>
  );
}
