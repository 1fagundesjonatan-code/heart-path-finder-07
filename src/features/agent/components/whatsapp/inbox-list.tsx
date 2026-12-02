import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ConversationBadges } from "./conversation-badges";
import { conversationTitle, isPaused } from "./conversation-display";
import type { WhatsappConversation } from "./whatsapp-types";

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

type Props = {
  conversations: WhatsappConversation[];
  isPending: boolean;
  isError: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  activeId: string | null;
  onRetry: () => void;
  onLoadMore: () => void;
  onSelect: (conversation: WhatsappConversation) => void;
};

export function InboxList({
  conversations,
  isPending,
  isError,
  hasNextPage,
  isFetchingNextPage,
  activeId,
  onRetry,
  onLoadMore,
  onSelect,
}: Props) {
  if (isPending) {
    return (
      <div role="status" aria-label="Carregando conversas" className="space-y-2 p-2">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="space-y-3 p-4 text-sm">
        <p>Não foi possível carregar as conversas.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="p-6 text-center">
        <p className="font-serif text-lg">Nenhuma conversa ainda</p>
        <p className="mt-1 text-sm text-muted-foreground">
          As conversas aparecem aqui quando alguém escrever para o número conectado.
        </p>
      </div>
    );
  }

  const now = new Date();
  return (
    <nav aria-label="Conversas do WhatsApp" className="min-h-0 flex-1 overflow-y-auto p-2">
      <ul className="space-y-1">
        {conversations.map((conversation) => (
          <li key={conversation.id}>
            <button
              type="button"
              onClick={() => onSelect(conversation)}
              aria-current={conversation.id === activeId ? "true" : undefined}
              className={cn(
                "min-h-16 w-full space-y-1 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                conversation.id === activeId && "bg-accent",
              )}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate font-medium">{conversationTitle(conversation)}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {conversation.lastMessageAt
                    ? dateFormat.format(new Date(conversation.lastMessageAt))
                    : ""}
                </span>
              </span>
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-xs text-muted-foreground">
                  {conversation.lastMessagePreview ?? "Sem mensagens"}
                </span>
                {(conversation.unreadCount ?? 0) > 0 && (
                  <span className="shrink-0 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                    <span className="sr-only">Não lidas: </span>
                    {conversation.unreadCount}
                  </span>
                )}
              </span>
              {(isPaused(conversation, now) || conversation.optedOut) && (
                <ConversationBadges conversation={conversation} now={now} />
              )}
            </button>
          </li>
        ))}
      </ul>
      {hasNextPage && (
        <Button
          variant="ghost"
          onClick={onLoadMore}
          disabled={isFetchingNextPage}
          className="mt-2 min-h-11 w-full"
        >
          {isFetchingNextPage ? "Carregando..." : "Carregar mais"}
        </Button>
      )}
    </nav>
  );
}
