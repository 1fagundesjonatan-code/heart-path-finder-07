import { Badge } from "@/components/ui/badge";
import { isPaused } from "./conversation-display";
import type { WhatsappConversation } from "./whatsapp-types";

export function ConversationBadges({
  conversation,
  now,
}: {
  conversation: WhatsappConversation;
  now: Date;
}) {
  return (
    <span className="flex flex-wrap gap-1">
      {isPaused(conversation, now) && <Badge variant="secondary">Agente pausado</Badge>}
      {conversation.optedOut && <Badge variant="destructive">Pediu para sair</Badge>}
    </span>
  );
}
