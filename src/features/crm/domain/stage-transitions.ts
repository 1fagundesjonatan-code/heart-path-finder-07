import type { LeadStage } from "@/shared/lead-stage";

export function canAgentMove(from: LeadStage, to: LeadStage): boolean {
  if (from === "closed") return false;
  if (to === "closed") return true;
  return (from === "new" && to === "onboarding") || (from === "onboarding" && to === "qualifying");
}

export function staffMoveError(
  from: LeadStage,
  to: LeadStage,
  ctx: { hasProfessional: boolean },
): "same_stage" | "needs_professional" | null {
  if (from === to) return "same_stage";
  if ((to === "handed_off" || to === "in_care") && !ctx.hasProfessional)
    return "needs_professional";
  return null;
}
