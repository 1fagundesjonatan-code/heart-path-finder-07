import { BookOpen, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ChatUIMessage } from "../../chat-types";
import { extractMessageText } from "../../domain/chat-input";
import { MarkdownText } from "./markdown-text";

type Props = { message: ChatUIMessage };

function knowledgeLabel(message: ChatUIMessage): string | null {
  const part = message.parts.find((p) => p.type === "tool-searchKnowledge");
  if (!part) return null;
  if (part.state === "output-error") return "Falha ao consultar a base de conhecimento";
  if (part.state !== "output-available") return "Consultando a base de conhecimento…";
  const titles = [...new Set(part.output.results.map((r) => r.title))];
  return titles.length > 0
    ? `Consultou a base: ${titles.join(", ")}`
    : "Consultou a base de conhecimento (sem resultados)";
}

export function MessageBubble({ message }: Props) {
  const isUser = message.role === "user";
  const text = extractMessageText(message.parts);
  const crisis = message.parts.some((part) => part.type === "data-crisis");
  const knowledge = isUser ? null : knowledgeLabel(message);

  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[88%] space-y-2 rounded-2xl px-4 py-3 text-sm leading-relaxed md:max-w-[75%]",
          isUser ? "bg-primary text-primary-foreground" : "border border-border bg-card",
        )}
      >
        <span className="sr-only">{isUser ? "Você disse:" : "O agente respondeu:"}</span>
        {crisis && (
          <Badge variant="destructive" className="gap-1">
            <ShieldAlert className="size-3" aria-hidden="true" />
            Protocolo de crise acionado
          </Badge>
        )}
        {knowledge && (
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground" role="status">
            <BookOpen className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
            <span className="break-words">{knowledge}</span>
          </p>
        )}
        {isUser ? (
          <p className="whitespace-pre-wrap break-words">{text}</p>
        ) : (
          <MarkdownText text={text} />
        )}
      </div>
    </div>
  );
}
