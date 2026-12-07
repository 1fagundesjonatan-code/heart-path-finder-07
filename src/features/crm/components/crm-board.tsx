import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LEAD_STAGES, type LeadStage } from "@/shared/lead-stage";
import { staffMoveError } from "../domain/stage-transitions";
import type { LeadCard } from "../types";
import { LeadColumn } from "./lead-column";
import { LeadSheet } from "./lead-sheet";
import { leadDetailQueryOptions, leadsQueryOptions, useMoveLead } from "./queries";
import { STAGE_LABELS } from "./stage-labels";
import { useLeadsRealtime } from "./use-leads-realtime";
import { useNow } from "./use-now";

const CLOCK_TICK_MS = 30_000;

type Props = { selectedLeadId: string | null; onSelect: (id: string | null) => void };

function groupByStage(leads: readonly LeadCard[]): Record<LeadStage, LeadCard[]> {
  const groups = Object.fromEntries(LEAD_STAGES.map((stage) => [stage, []])) as unknown as Record<
    LeadStage,
    LeadCard[]
  >;
  for (const lead of leads) groups[lead.stage].push(lead);
  return groups;
}

function BoardSkeleton() {
  return (
    <div role="status" aria-label="Carregando leads" className="grid gap-3 lg:grid-cols-6">
      {LEAD_STAGES.map((stage) => (
        <div key={stage} className="space-y-2 rounded-xl bg-muted/40 p-3">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ))}
    </div>
  );
}

export function CrmBoard({ selectedLeadId, onSelect }: Props) {
  const nowMs = useNow(CLOCK_TICK_MS);
  const [mobileStage, setMobileStage] = useState<LeadStage>("new");
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const leads = useQuery(leadsQueryOptions);
  const detail = useQuery({
    ...leadDetailQueryOptions(selectedLeadId ?? ""),
    enabled: selectedLeadId !== null,
  });
  const move = useMoveLead();

  useLeadsRealtime(detail.data?.conversationId ?? null);

  const groups = useMemo(() => groupByStage(leads.data?.leads ?? []), [leads.data]);
  const selectedCard = leads.data?.leads.find((lead) => lead.id === selectedLeadId);

  const handleMove = (id: string, to: LeadStage) => move.mutate({ id, to });
  const handleDragEnd = () => setDraggingId(null);

  if (leads.isPending) return <BoardSkeleton />;

  if (leads.isError) {
    return (
      <div role="alert" className="space-y-3 text-sm">
        <p>Não foi possível carregar os leads.</p>
        <Button variant="outline" className="min-h-11" onClick={() => void leads.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  const dragging = leads.data.leads.find((lead) => lead.id === draggingId);
  const dropState = (stage: LeadStage) => {
    if (!dragging) return { acceptsDrop: false, needsProfessional: false };
    const error = staffMoveError(dragging.stage, stage, {
      hasProfessional: dragging.assignedProfessionalId !== null,
    });
    const blocked = staffMoveError(dragging.stage, stage, { hasProfessional: false });
    return { acceptsDrop: error === null, needsProfessional: blocked === "needs_professional" };
  };

  const columnProps = {
    nowMs,
    draggingId,
    onOpen: onSelect,
    onMove: handleMove,
    onDragStart: setDraggingId,
    onDragEnd: handleDragEnd,
  };

  return (
    <div className="space-y-4">
      {leads.data.truncated && (
        <Alert>
          <AlertDescription>
            Há mais leads do que o quadro mostra. Os mais recentes aparecem primeiro.
          </AlertDescription>
        </Alert>
      )}

      {leads.data.leads.length === 0 ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          Nenhum lead ainda. Assim que alguém mandar mensagem no WhatsApp, ele aparece aqui.
        </p>
      ) : (
        <>
          <Tabs
            value={mobileStage}
            onValueChange={(value) => setMobileStage(value as LeadStage)}
            className="lg:hidden"
          >
            <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto">
              {LEAD_STAGES.map((stage) => (
                <TabsTrigger key={stage} value={stage} className="min-h-11 shrink-0 gap-1.5">
                  {STAGE_LABELS[stage]}
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {groups[stage].length}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value={mobileStage} className="mt-3">
              <LeadColumn
                stage={mobileStage}
                leads={groups[mobileStage]}
                showHeader={false}
                draggable={false}
                acceptsDrop={false}
                needsProfessional={false}
                {...columnProps}
              />
            </TabsContent>
          </Tabs>

          <div className="hidden gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-[repeat(6,minmax(16rem,1fr))]">
            {LEAD_STAGES.map((stage) => (
              <div key={stage} className="max-h-[calc(100vh-14rem)] min-h-48 flex flex-col">
                <LeadColumn
                  stage={stage}
                  leads={groups[stage]}
                  showHeader
                  draggable
                  {...dropState(stage)}
                  {...columnProps}
                />
              </div>
            ))}
          </div>
        </>
      )}

      <LeadSheet
        leadId={selectedLeadId}
        detail={detail}
        card={selectedCard}
        nowMs={nowMs}
        onClose={() => onSelect(null)}
        onMove={handleMove}
      />
    </div>
  );
}
