import type { LeadEvent } from "../types";
import { STAGE_LABELS } from "./stage-labels";

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const ACTOR_LABELS: Record<LeadEvent["actor"], string> = {
  agent: "Agente",
  user: "Equipe",
  system: "Sistema",
};

function describe(event: LeadEvent): string {
  const from = event.fromStage ? STAGE_LABELS[event.fromStage] : null;
  const to = event.toStage ? STAGE_LABELS[event.toStage] : null;
  switch (event.eventType) {
    case "stage_changed":
      return from && to ? `Etapa alterada de ${from} para ${to}` : "Etapa alterada";
    case "reopened":
      return "Lead reaberto após nova mensagem";
    case "handed_off":
      return "Encaminhado a um profissional";
    case "reassigned":
      return "Profissional reatribuído";
    case "attention":
      return "Alerta de atenção atualizado";
    default:
      return "Evento registrado";
  }
}

export function LeadHistory({ events }: { events: readonly LeadEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">Ainda não há eventos neste lead.</p>;
  }
  return (
    <ol className="space-y-3 border-l pl-4">
      {events.map((event) => (
        <li key={event.id} className="relative text-sm">
          <span
            aria-hidden="true"
            className="absolute -left-[1.3125rem] top-1.5 size-2 rounded-full bg-border"
          />
          <p>{describe(event)}</p>
          {event.note && <p className="text-muted-foreground">{event.note}</p>}
          <p className="text-xs tabular-nums text-muted-foreground">
            {ACTOR_LABELS[event.actor]} · {dateTime.format(new Date(event.createdAt))}
          </p>
        </li>
      ))}
    </ol>
  );
}
