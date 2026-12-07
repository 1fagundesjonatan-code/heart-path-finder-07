import { formatDistance } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { LeadCard } from "../types";

export function leadTitle(lead: Pick<LeadCard, "contactName">): string {
  return lead.contactName ?? "Sem nome";
}

export function timeInStage(stageChangedAt: string, nowMs: number): string {
  return formatDistance(new Date(stageChangedAt), nowMs, { locale: ptBR, addSuffix: true });
}

/** O lead guarda só o slug da especialidade; sem tabela no cliente, humaniza o slug. */
export function specialtyLabel(slug: string): string {
  const text = slug.replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
