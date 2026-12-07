import { cn } from "@/lib/utils";

const DOT_DELAYS_MS = [0, 160, 320] as const;

export function AgentReplyingIndicator({ className }: { className?: string }) {
  return (
    <span
      role="status"
      className={cn("inline-flex items-center gap-1.5 text-xs text-primary", className)}
    >
      <span aria-hidden="true" className="flex gap-0.5">
        {DOT_DELAYS_MS.map((delay) => (
          <span
            key={delay}
            className="size-1.5 rounded-full bg-current motion-safe:animate-pulse"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
      Mentor respondendo...
    </span>
  );
}
