import { useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { VariantProps } from "class-variance-authority";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { WaitlistForm } from "@/features/waitlist/components/waitlist-form";
import { isGroupUrlConfigured } from "@/features/waitlist/group-url";
import { cn } from "@/lib/utils";
import { cta, pendingRoutes, WAITLIST_URL, waitlistForm } from "../content";
import { ctaIconSizes, ctaVariants } from "./cta-styles";

type Props = VariantProps<typeof ctaVariants> & {
  label?: string;
  className?: string;
};

const ARROW_CLASS =
  "col-start-1 row-start-1 size-4 transition-transform duration-200 ease-out motion-reduce:transition-none";

// Tela cheia no mobile (formulário com teclado), modal centralizado do sm em diante.
const DIALOG_CLASS =
  "inset-0 left-0 top-0 h-dvh max-w-none translate-x-0 translate-y-0 content-start overflow-y-auto rounded-none p-6 sm:left-1/2 sm:top-1/2 sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl";

function WaitlistSuccess({ onClose }: { onClose: () => void }) {
  const { success } = waitlistForm;
  return (
    <div className="grid gap-4 pt-6 text-center">
      <CheckCircle2 aria-hidden="true" className="mx-auto size-10 text-primary" />
      <DialogTitle className="text-xl">{success.title}</DialogTitle>
      <DialogDescription>{success.body}</DialogDescription>
      {isGroupUrlConfigured(WAITLIST_URL) ? (
        <a
          href={WAITLIST_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full border border-border px-6 text-[15px] font-medium transition-colors hover:bg-accent"
        >
          {success.group}
          <span className="sr-only"> (abre o WhatsApp em nova aba)</span>
        </a>
      ) : null}
      <button
        type="button"
        onClick={onClose}
        className="focus-ring min-h-11 rounded-full text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        {success.done}
      </button>
    </div>
  );
}

// A seta sai pela direita e outra entra pela esquerda dentro da pílula, que clareia no hover.
export function WaitlistCta({ label = cta.primary, className, size }: Props) {
  const [open, setOpen] = useState(false);
  const [joined, setJoined] = useState(false);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setJoined(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button type="button" className={cn(ctaVariants({ size }), className)}>
          {label}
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
        </button>
      </DialogTrigger>
      <DialogContent className={DIALOG_CLASS}>
        {joined ? (
          <WaitlistSuccess onClose={() => handleOpenChange(false)} />
        ) : (
          <>
            <div className="grid gap-1.5 pr-6">
              <DialogTitle className="text-xl">{waitlistForm.title}</DialogTitle>
              <DialogDescription>{waitlistForm.description}</DialogDescription>
            </div>
            <WaitlistForm
              copy={waitlistForm}
              privacyHref={pendingRoutes.privacy}
              submitClassName={cn(
                ctaVariants({ size: "md" }),
                "justify-center px-6 disabled:pointer-events-none disabled:opacity-60",
              )}
              onJoined={() => setJoined(true)}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
