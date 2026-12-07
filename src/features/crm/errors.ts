export const MOVE_ERROR_MESSAGES = {
  needsProfessional: "Atribua um profissional antes de mover para esta etapa.",
  staleStage: "Este lead mudou de etapa. Atualize o quadro e tente de novo.",
  notFound: "Lead não encontrado.",
  forbidden: "Você não tem permissão para esta ação.",
  generic: "Não foi possível mover o lead. Tente de novo.",
} as const;

export function mapMoveLeadError(error: { code?: string | null }): string {
  switch (error.code) {
    case "22023":
      return MOVE_ERROR_MESSAGES.needsProfessional;
    case "40001":
      return MOVE_ERROR_MESSAGES.staleStage;
    case "P0002":
      return MOVE_ERROR_MESSAGES.notFound;
    case "42501":
      return MOVE_ERROR_MESSAGES.forbidden;
    default:
      return MOVE_ERROR_MESSAGES.generic;
  }
}
