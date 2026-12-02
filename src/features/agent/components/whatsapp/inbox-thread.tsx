import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Pause, Play } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getWhatsappConversationFn, setConversationPausedFn } from "../../functions/whatsapp-fns";
import { formatPhone } from "./allowlist";
import { ConversationBadges } from "./conversation-badges";
import { conversationTitle, isPaused } from "./conversation-display";
import { reportError, WHATSAPP_CONVERSATIONS_KEY, whatsappConversationKey } from "./queries";
import type { WhatsappConversation, WhatsappMessage } from "./whatsapp-types";

const THREAD_POLL_MS = 10_000;

const timeFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const AUTHOR_LABELS: Record<WhatsappMessage["author"], string> = {
  contact: "Contato",
  agent: "Agente",
  human: "Equipe pelo app",
};

const KIND_LABELS: Record<WhatsappMessage["kind"], string> = {
  text: "Mensagem sem texto",
  audio: "[Áudio]",
  image: "[Imagem]",
  other: "[Mensagem de outro tipo]",
};

function messageText(message: WhatsappMessage): string {
  return message.body ?? KIND_LABELS[message.kind];
}

function Bubble({ message }: { message: WhatsappMessage }) {
  const isContact = message.author === "contact";
  return (
    <li className={cn("flex", isContact ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-[88%] space-y-1 rounded-2xl px-4 py-2.5 text-sm leading-relaxed md:max-w-[75%]",
          isContact && "border border-border bg-card",
          message.author === "agent" && "bg-primary text-primary-foreground",
          message.author === "human" && "bg-secondary text-secondary-foreground",
        )}
      >
        <span className="block text-xs opacity-80">{AUTHOR_LABELS[message.author]}</span>
        <p className="whitespace-pre-wrap break-words">{messageText(message)}</p>
        <span className="flex justify-end gap-2 text-xs tabular-nums opacity-70">
          {message.status === "failed" && <span>Falhou ao enviar</span>}
          {timeFormat.format(new Date(message.createdAt))}
        </span>
      </div>
    </li>
  );
}

type Props = { conversation: WhatsappConversation; onBack: () => void };

export function InboxThread({ conversation, onBack }: Props) {
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);

  const thread = useQuery({
    queryKey: whatsappConversationKey(conversation.id),
    queryFn: () => getWhatsappConversationFn({ data: { id: conversation.id } }),
    refetchInterval: THREAD_POLL_MS,
  });
  const messageCount = thread.data?.length ?? 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messageCount, conversation.id]);

  const now = new Date();
  const paused = isPaused(conversation, now);
  const togglePause = useMutation({
    mutationFn: () => setConversationPausedFn({ data: { id: conversation.id, paused: !paused } }),
    onError: reportError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: WHATSAPP_CONVERSATIONS_KEY }),
  });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b p-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={onBack}
          aria-label="Voltar para a lista de conversas"
          className="size-11 lg:hidden"
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="truncate font-medium">{conversationTitle(conversation)}</h3>
          <div className="flex flex-wrap items-center gap-2">
            {conversation.phone && (
              <span className="text-xs text-muted-foreground">
                {formatPhone(conversation.phone)}
              </span>
            )}
            <ConversationBadges conversation={conversation} now={now} />
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => togglePause.mutate()}
          disabled={togglePause.isPending}
          className="min-h-11 shrink-0"
        >
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {paused ? "Retomar agente" : "Pausar agente"}
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {thread.isPending && (
          <div role="status" aria-label="Carregando mensagens" className="space-y-3">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="ml-auto h-12 w-2/3" />
            <Skeleton className="h-12 w-1/2" />
          </div>
        )}
        {thread.isError && (
          <div role="alert" className="space-y-3 text-sm">
            <p>Não foi possível carregar as mensagens.</p>
            <Button variant="outline" size="sm" onClick={() => void thread.refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}
        {thread.isSuccess && messageCount === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            Esta conversa ainda não tem mensagens.
          </p>
        )}
        {thread.isSuccess && messageCount > 0 && (
          <ul aria-label="Mensagens" aria-live="polite" className="space-y-3">
            {thread.data.map((message) => (
              <Bubble key={message.id} message={message} />
            ))}
          </ul>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
