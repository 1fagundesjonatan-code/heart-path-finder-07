import { useState } from "react";
import { cn } from "@/lib/utils";
import type { LeadStage } from "@/shared/lead-stage";
import type { LeadCard as LeadCardData } from "../types";
import { LEAD_DRAG_TYPE, LeadCard } from "./lead-card";
import { STAGE_LABELS } from "./stage-labels";

type Props = {
  stage: LeadStage;
  leads: readonly LeadCardData[];
  nowMs: number;
  showHeader: boolean;
  draggable: boolean;
  /** Há um card sendo arrastado e esta etapa pode recebê-lo. */
  acceptsDrop: boolean;
  needsProfessional: boolean;
  draggingId: string | null;
  onOpen: (id: string) => void;
  onMove: (id: string, to: LeadStage) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
};

export function LeadColumn({
  stage,
  leads,
  nowMs,
  showHeader,
  draggable,
  acceptsDrop,
  needsProfessional,
  draggingId,
  onOpen,
  onMove,
  onDragStart,
  onDragEnd,
}: Props) {
  const [isOver, setIsOver] = useState(false);
  const headingId = `crm-column-${stage}`;

  return (
    <section
      aria-labelledby={headingId}
      onDragOver={(event) => {
        if (!acceptsDrop || !event.dataTransfer.types.includes(LEAD_DRAG_TYPE)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setIsOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false);
      }}
      onDrop={(event) => {
        setIsOver(false);
        const id = event.dataTransfer.getData(LEAD_DRAG_TYPE);
        const lead = leads.find((item) => item.id === id);
        if (!acceptsDrop || !id || lead) return;
        event.preventDefault();
        onMove(id, stage);
      }}
      className={cn(
        "flex min-h-0 flex-col rounded-xl bg-muted/40 transition-[background-color,box-shadow] duration-150 ease-out",
        isOver && acceptsDrop && "bg-primary/10 ring-2 ring-primary/50",
        draggable && needsProfessional && draggingId && !acceptsDrop && "opacity-60",
      )}
    >
      <h3
        id={headingId}
        className={cn(
          "flex items-center justify-between px-3 py-2.5 text-sm font-medium",
          !showHeader && "sr-only",
        )}
      >
        {STAGE_LABELS[stage]}
        <span className="rounded-full bg-background px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
          {leads.length}
        </span>
      </h3>
      {draggingId && needsProfessional && !acceptsDrop && (
        <p className="px-3 pb-2 text-xs text-muted-foreground">Requer profissional atribuído</p>
      )}
      {leads.length === 0 ? (
        <p className="px-3 pb-6 pt-2 text-center text-xs text-muted-foreground">
          Nenhum lead nesta etapa.
        </p>
      ) : (
        <ul className="min-h-0 space-y-2 overflow-y-auto px-2 pb-2">
          {leads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              nowMs={nowMs}
              draggable={draggable}
              isDragging={draggingId === lead.id}
              onOpen={onOpen}
              onMove={onMove}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
