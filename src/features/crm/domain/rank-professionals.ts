export type ProfessionalCandidate = {
  userId: string;
  fullName: string;
  bio: string | null;
  specialtySlugs: string[];
  whatsappPhone: string | null;
  weeklyLeadCapacity: number;
  recentHandoffs: number;
  slotCount: number;
};

export function rankProfessionals(
  candidates: readonly ProfessionalCandidate[],
  specialty: string,
): ProfessionalCandidate[] {
  return candidates
    .filter(
      (c) =>
        c.specialtySlugs.includes(specialty) &&
        c.whatsappPhone !== null &&
        c.weeklyLeadCapacity > c.recentHandoffs &&
        c.slotCount > 0,
    )
    .sort(
      (a, b) =>
        a.recentHandoffs - b.recentHandoffs || a.fullName.localeCompare(b.fullName, "pt-BR"),
    );
}
