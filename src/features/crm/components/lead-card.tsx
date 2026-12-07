import { AlertTriangle, Clock, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { LeadStage } from "@/shared/lead-stage";
import { isAgentReplying } from "../domain/agent-replying";
import { maskPhone } from "../domain/lead-phone";
import type { LeadCard as LeadCardData } from "../types";
import { AgentReplyingIndicator } from "./agent-replying-indicator";
import { leadTitle, specialtyLabel, timeInStage } from "./lead-display";
import { ATTENTION_LABELS } from "./stage-labels";
import { StageMenu } from "./stage-menu";

export const LEAD_DRAG_TYPE = "application/x-crm-lead-id";

type Props = {
  lead: LeadCardData;
  nowMs: number;
  draggable: boolean;
  isDragging: boolean;
  onOpen: (id: string) => void;
  onMove: (id: string, to: LeadStage) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
};

export function LeadCard({
  lead,
  nowMs,
  draggable,
  isDragging,
  onOpen,
  onMove,
  onDragStart,
  onDragEnd,
}: Props) {
  const title = leadTitle(lead);
  const hasUnread = lead.unreadCount > 0;
  const replying = isAgentReplying(lead.agentReplyingSince, nowMs);

  return (
    <li
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.setData(LEAD_DRAG_TYPE, lead.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart(lead.id);
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "relative rounded-lg border bg-card transition-[border-color,box-shadow,opacity] duration-150 ease-out hover:border-foreground/25 hover:shadow-sm",
        draggable && "cursor-grab active:cursor-grabbing",
        hasUnread && "border-emerald-500 ring-1 ring-emerald-500/40",
        isDragging && "opacity-40",
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(lead.id)}
        className="block min-h-11 w-full space-y-2 rounded-lg p-3 pr-14 text-left transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
      >
        <span className="flex items-start gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{title}</span>
          {hasUnread && (
            <Badge className="shrink-0 border-transparent bg-emerald-600 px-1.5 py-0 text-white tabular-nums hover:bg-emerald-600">
              {lead.unreadCount > 99 ? "99+" : lead.unreadCount}
              <span className="sr-only">
                {lead.unreadCount === 1 ? " mensagem não lida" : " mensagens não lidas"}
              </span>
            </Badge>
          )}
        </span>

        <span className="block text-xs tabular-nums text-muted-foreground">
          {maskPhone(lead.phone)}
        </span>

        {lead.lastMessagePreview && (
          <span className="line-clamp-2 block text-xs text-muted-foreground">
            {lead.lastMessageDirection === "out" && <span className="font-medium">Resposta: </span>}
            {lead.lastMessagePreview}
          </span>
        )}

        {replying && <AgentReplyingIndicator className="block" />}

        {lead.needsAttention && lead.attentionReason && (
          <span
            className={cn(
              "flex items-start gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium",
              lead.attentionReason === "crisis"
                ? "bg-destructive text-destructive-foreground"
                : "bg-destructive/10 text-destructive",
            )}
          >
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {ATTENTION_LABELS[lead.attentionReason]}
          </span>
        )}

        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {lead.desiredSpecialty && (
            <Badge variant="secondary" className="font-normal">
              {specialtyLabel(lead.desiredSpecialty)}
            </Badge>
          )}
          {lead.professionalName && (
            <span className="inline-flex items-center gap-1">
              <UserRound className="size-3.5" aria-hidden="true" />
              {lead.professionalName}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden="true" />
            {timeInStage(lead.stageChangedAt, nowMs)}
          </span>
        </span>
      </button>

      <div className="absolute right-0.5 top-0.5">
        <StageMenu
          variant="icon"
          stage={lead.stage}
          leadName={title}
          hasProfessional={lead.assignedProfessionalId !== null}
          onMove={(to) => onMove(lead.id, to)}
        />
      </div>
    </li>
  );
}
