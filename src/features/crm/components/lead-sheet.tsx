import type { UseQueryResult } from "@tanstack/react-query";
import { AlertTriangle, Check } from "lucide-react";
import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { InboxThread } from "@/features/agent/components/whatsapp/inbox-thread";
import type { LeadStage } from "@/shared/lead-stage";
import { isAgentReplying } from "../domain/agent-replying";
import { maskPhone } from "../domain/lead-phone";
import { clearLeadAttentionFn } from "../functions/leads-fns";
import { LEADS_KEY } from "../query-keys";
import type { LeadCard, LeadDetail } from "../types";
import { AgentReplyingIndicator } from "./agent-replying-indicator";
import { leadTitle, specialtyLabel, timeInStage } from "./lead-display";
import { LeadHistory } from "./lead-history";
import { useMarkLeadRead, reportCrmError } from "./queries";
import { ATTENTION_LABELS, CLOSED_REASON_LABELS, STAGE_LABELS } from "./stage-labels";
import { StageMenu } from "./stage-menu";

type Props = {
  leadId: string | null;
  detail: UseQueryResult<LeadDetail, unknown>;
  card: LeadCard | undefined;
  nowMs: number;
  onClose: () => void;
  onMove: (id: string, to: LeadStage) => void;
};

export function LeadSheet({ leadId, detail, card, nowMs, onClose, onMove }: Props) {
  return (
    <Sheet open={leadId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-6 overflow-y-auto sm:max-w-xl">
        {leadId && (
          <LeadPanel
            key={leadId}
            leadId={leadId}
            detail={detail}
            card={card}
            nowMs={nowMs}
            onClose={onClose}
            onMove={onMove}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function PanelSkeleton() {
  return (
    <div role="status" aria-label="Carregando lead" className="space-y-4">
      <SheetHeader>
        <SheetTitle>Lead</SheetTitle>
        <SheetDescription className="sr-only">Carregando os dados do lead.</SheetDescription>
      </SheetHeader>
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

function LeadPanel({ leadId, detail, card, nowMs, onClose, onMove }: Props & { leadId: string }) {
  const queryClient = useQueryClient();
  const markRead = useMarkLeadRead();
  const unreadCount = card?.unreadCount ?? 0;

  // Abrir o painel (e receber mensagem com ele aberto) conta como leitura.
  useEffect(() => {
    if (unreadCount > 0) markRead.mutate(leadId);
    // markRead.mutate é estável; só reagir à mudança do contador evita laço em caso de falha.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId, unreadCount]);

  const clearAttention = useMutation({
    mutationFn: async () => {
      const result = await clearLeadAttentionFn({ data: { id: leadId } });
      if (!result.ok) throw new Error(result.message);
    },
    onError: reportCrmError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: LEADS_KEY }),
  });

  if (detail.isPending) return <PanelSkeleton />;

  if (detail.isError) {
    return (
      <div role="alert" className="space-y-3 text-sm">
        <SheetHeader>
          <SheetTitle>Lead</SheetTitle>
          <SheetDescription>Não foi possível abrir este lead.</SheetDescription>
        </SheetHeader>
        <div className="flex gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => void detail.refetch()}>
            Tentar de novo
          </Button>
          <Button variant="ghost" className="min-h-11" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    );
  }

  const lead = detail.data;
  const title = leadTitle(lead);
  const replying = isAgentReplying(lead.agentReplyingSince, nowMs);

  return (
    <>
      <SheetHeader className="space-y-2 pr-6 text-left">
        <SheetTitle className="font-serif text-2xl">{title}</SheetTitle>
        <SheetDescription className="tabular-nums">
          {maskPhone(lead.phone)}
          {lead.desiredSpecialty && ` · ${specialtyLabel(lead.desiredSpecialty)}`}
        </SheetDescription>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="outline">{STAGE_LABELS[lead.stage]}</Badge>
          <span className="text-xs text-muted-foreground">
            {timeInStage(lead.stageChangedAt, nowMs)}
          </span>
          {lead.optedOut && <Badge variant="destructive">Pediu para sair</Badge>}
        </div>
      </SheetHeader>

      <div className="flex flex-wrap gap-2">
        <StageMenu
          variant="button"
          stage={lead.stage}
          leadName={title}
          hasProfessional={lead.assignedProfessionalId !== null}
          onMove={(to) => onMove(lead.id, to)}
        />
        {lead.needsAttention && (
          <Button
            variant="outline"
            className="min-h-11"
            disabled={clearAttention.isPending}
            onClick={() => clearAttention.mutate()}
          >
            <Check aria-hidden="true" />
            Marcar como tratado
          </Button>
        )}
      </div>

      {lead.needsAttention && lead.attentionReason && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {ATTENTION_LABELS[lead.attentionReason]}
        </p>
      )}

      <section aria-labelledby="lead-summary" className="space-y-2">
        <h3 id="lead-summary" className="text-sm font-medium">
          Resumo da qualificação
        </h3>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {lead.qualificationSummary ?? "O agente ainda não registrou um resumo."}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Especialidade</dt>
          <dd>{lead.desiredSpecialty ? specialtyLabel(lead.desiredSpecialty) : "Não definida"}</dd>
          <dt className="text-muted-foreground">Profissional</dt>
          <dd>{lead.professionalName ?? "Nenhum atribuído"}</dd>
          {lead.closedReason && (
            <>
              <dt className="text-muted-foreground">Encerramento</dt>
              <dd>{CLOSED_REASON_LABELS[lead.closedReason]}</dd>
            </>
          )}
        </dl>
      </section>

      <section aria-labelledby="lead-history" className="space-y-2">
        <h3 id="lead-history" className="text-sm font-medium">
          Histórico
        </h3>
        <LeadHistory events={lead.events} />
      </section>

      <section aria-labelledby="lead-conversation" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 id="lead-conversation" className="text-sm font-medium">
            Conversa
          </h3>
          {replying && <AgentReplyingIndicator />}
        </div>
        {lead.conversation ? (
          <div className="h-[28rem] overflow-hidden rounded-md border">
            {/* O telefone completo não aparece no painel: o cabeçalho já traz a versão mascarada. */}
            <InboxThread conversation={{ ...lead.conversation, phone: null }} onBack={onClose} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Este contato ainda não tem conversa.</p>
        )}
      </section>
    </>
  );
}
