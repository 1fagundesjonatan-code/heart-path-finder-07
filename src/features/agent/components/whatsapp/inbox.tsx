import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { listWhatsappConversationsFn } from "../../functions/whatsapp-fns";
import { InboxList } from "./inbox-list";
import { InboxThread } from "./inbox-thread";
import { WHATSAPP_CONVERSATIONS_KEY } from "./queries";
import type { WhatsappConversation } from "./whatsapp-types";

const PAGE_SIZE = 30;

export function Inbox() {
  const [selected, setSelected] = useState<WhatsappConversation | null>(null);

  const list = useInfiniteQuery({
    queryKey: WHATSAPP_CONVERSATIONS_KEY,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      listWhatsappConversationsFn({ data: { after: pageParam, limit: PAGE_SIZE } }),
    getNextPageParam: (lastPage) =>
      lastPage.length === PAGE_SIZE ? lastPage[lastPage.length - 1]?.id : undefined,
  });

  const conversations = list.data?.pages.flat() ?? [];
  const current = selected
    ? (conversations.find((item) => item.id === selected.id) ?? selected)
    : null;

  return (
    <section aria-labelledby="whatsapp-inbox-title" className="space-y-3">
      <h2 id="whatsapp-inbox-title" className="font-serif text-xl">
        Conversas
      </h2>
      <div className="grid h-[70vh] min-h-[28rem] overflow-hidden rounded-md border lg:grid-cols-[22rem_1fr]">
        <div className={cn("flex min-h-0 flex-col border-r", current && "hidden lg:flex")}>
          <InboxList
            conversations={conversations}
            isPending={list.isPending}
            isError={list.isError}
            hasNextPage={list.hasNextPage}
            isFetchingNextPage={list.isFetchingNextPage}
            activeId={current?.id ?? null}
            onRetry={() => void list.refetch()}
            onLoadMore={() => void list.fetchNextPage()}
            onSelect={setSelected}
          />
        </div>
        <div className={cn("min-h-0", !current && "hidden lg:block")}>
          {current ? (
            <InboxThread key={current.id} conversation={current} onBack={() => setSelected(null)} />
          ) : (
            <p className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground">
              Selecione uma conversa para ver as mensagens.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
