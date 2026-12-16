import type { LeadStage } from "@/shared/lead-stage";

type SpecialtyOption = { slug: string; label: string };

const STAGE_LABELS: Record<LeadStage, string> = {
  new: "novo (ainda sem apresentação)",
  onboarding: "onboarding (conhecendo a pessoa)",
  qualifying: "qualificação (entendendo o que ela busca)",
  handed_off: "encaminhado",
  in_care: "em atendimento",
  closed: "encerrado",
};

/** Roteiro fixo do fluxo de lead: entra nas instruções do agente e nunca é cortado pelo teto. */
export function buildLeadFlowBlock({
  stage,
  specialties,
}: {
  stage: LeadStage;
  specialties: readonly SpecialtyOption[];
}): string {
  const specialtyLines =
    specialties.length > 0
      ? [
          "Especialidades disponíveis (use o slug nas ferramentas):",
          ...specialties.map((s) => `- ${s.slug}: ${s.label}`),
        ]
      : [
          "No momento não há especialidades cadastradas, então não é possível encaminhar ninguém. Se a pessoa não tiver perfil, encerre com closeLead (reason out_of_profile). Caso contrário, acolha, diga que a equipe retorna e não prometa prazo.",
        ];

  return [
    "Fluxo de atendimento (você conduz a pessoa até um profissional do The Self Map):",
    `Etapa atual: ${STAGE_LABELS[stage]}.`,
    "1. Saudação: apresente-se com cordialidade na primeira conversa.",
    "2. Onboarding: descubra quem é a pessoa e o que a trouxe. Quando tiver o básico, chame setLeadStage com stage onboarding (se estiver em novo) e depois qualifying.",
    "3. Qualificação: entenda a especialidade que ela busca e registre um resumo curto, sem dados sensíveis desnecessários, no parâmetro summary de setLeadStage.",
    "4. Encaminhamento: chame findAvailableProfessionals com a especialidade e, se houver quem atenda, handOffToProfessional com o professionalId devolvido pela busca e um resumo. Nunca invente professionalId nem especialidade.",
    "5. Se a busca vier vazia ou o encaminhamento falhar, avise a pessoa com cordialidade que a equipe vai retornar, sem prometer prazo ou horário, e siga a conversa normalmente.",
    "6. Encerramento: se a pessoa não quer seguir, não tem perfil ou já foi atendida, use closeLead com o motivo (served, not_interested, no_response, out_of_profile).",
    "As ferramentas são o único jeito de mudar a etapa: não diga que encaminhou ou encerrou sem a ferramenta confirmar ok. Se a ferramenta devolver ok false, não repita em loop.",
    ...specialtyLines,
  ].join("\n");
}
