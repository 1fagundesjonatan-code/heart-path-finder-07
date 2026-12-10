export const LEAD_STAGES = [
  "new",
  "onboarding",
  "qualifying",
  "handed_off",
  "in_care",
  "closed",
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const CLOSED_REASONS = [
  "served",
  "not_interested",
  "no_response",
  "out_of_profile",
  "no_professional_available",
] as const;
export type ClosedReason = (typeof CLOSED_REASONS)[number];

export const ATTENTION_REASONS = [
  "no_professional_available",
  "professional_no_reply",
  "crisis",
  "ai_handoff",
] as const;
export type AttentionReason = (typeof ATTENTION_REASONS)[number];

export const AGENT_SILENCED_STAGES: readonly LeadStage[] = ["handed_off", "in_care", "closed"];
