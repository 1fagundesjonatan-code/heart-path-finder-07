import type { AttentionReason, ClosedReason, LeadStage } from "@/shared/lead-stage";

export const STAGE_LABELS: Record<LeadStage, string> = {
  new: "Novo",
  onboarding: "Onboarding",
  qualifying: "Qualificação",
  handed_off: "Encaminhado",
  in_care: "Em atendimento",
  closed: "Encerrado",
};

export const ATTENTION_LABELS: Record<AttentionReason, string> = {
  no_professional_available: "Sem profissional disponível",
  professional_no_reply: "Profissional sem resposta há 24h",
  crisis: "Possível crise: acompanhar",
  ai_handoff: "Mentor IA não conseguiu responder",
};

export const CLOSED_REASON_LABELS: Record<ClosedReason, string> = {
  served: "Atendido",
  not_interested: "Sem interesse",
  no_response: "Sem resposta",
  out_of_profile: "Fora do perfil",
  no_professional_available: "Sem profissional disponível",
};
