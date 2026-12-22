import type { CONSENT_TYPES, CRM_STAGES, LeadRow } from "../schemas";

export const STAGE_LABELS: Record<(typeof CRM_STAGES)[number], string> = {
  visitor: "Visitante",
  lead_captured: "Lead captado",
  lead_qualified: "Lead qualificado",
  signup_started: "Cadastro iniciado",
  signup_completed: "Cadastro concluído",
  test_started: "Teste iniciado",
  test_completed: "Teste concluído",
  result_viewed: "Resultado visto",
  subscription_started: "Assinatura iniciada",
  active_customer: "Cliente ativo",
  recurring_customer: "Cliente recorrente",
  churned: "Cancelado",
  reactivated: "Reativado",
};

export const CONSENT_LABELS: Record<(typeof CONSENT_TYPES)[number], string> = {
  terms: "Termos de uso",
  privacy: "Política de privacidade",
  marketing: "Comunicações de marketing",
  ai_memory: "Memória da IA",
  enneagram_profile_share: "Compartilhar o tipo do Eneagrama com a equipe",
};

export const WAITLIST_SOURCE = "waitlist";
export const WAITLIST_LABEL = "Lista de espera";

export function leadDisplayName(lead: Pick<LeadRow, "full_name" | "email">): string {
  return lead.full_name?.trim() || lead.email || "Sem nome";
}

/** Origem principal: formulário da lista de espera, senão UTM source, senão canal resolvido. */
export function leadOriginLabel(
  lead: Pick<LeadRow, "capture_source" | "first_touch" | "first_channel">,
): string {
  if (lead.capture_source === WAITLIST_SOURCE) return WAITLIST_LABEL;
  return lead.first_touch.source ?? lead.first_channel ?? "Sem origem";
}

export function leadCampaignLabel(lead: Pick<LeadRow, "first_touch" | "first_campaign">) {
  return lead.first_touch.campaign ?? lead.first_campaign;
}

export const PENDING_VERIFICATION_LABEL = "Pendente de verificação";

/** `pending`: o registro existe mas ainda não foi verificado; não vale para decidir envio. */
export function consentLabel(value: boolean | null, pending = false): string {
  if (pending) return PENDING_VERIFICATION_LABEL;
  if (value === null) return "Sem resposta";
  return value ? "Sim" : "Não";
}

const DATE = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });
const DATE_TIME = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export const formatDate = (iso: string) => DATE.format(new Date(iso));
export const formatDateTime = (iso: string) => DATE_TIME.format(new Date(iso));
