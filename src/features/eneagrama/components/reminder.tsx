import { useEffect, useRef } from "react";
import { reminder } from "../content";
import { StartCta } from "./landing/start-button";

export function Reminder({ onContinue }: { onContinue: () => void }) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section
      aria-labelledby="lembrete-titulo"
      className="mx-auto flex min-h-[70vh] max-w-2xl flex-col justify-center px-6 py-16 md:py-24"
    >
      <h1
        ref={titleRef}
        tabIndex={-1}
        id="lembrete-titulo"
        className="display text-balance outline-none text-[40px] leading-[1.04] md:text-[60px]"
      >
        <span className="mark-gold">{reminder.title}</span>
      </h1>
      <p className="mt-6 max-w-lg text-pretty text-lg leading-[1.55] text-muted-foreground md:text-xl">
        {reminder.body}
      </p>
      <StartCta label={reminder.action} onClick={onContinue} className="mt-10 self-start" />
    </section>
  );
}
