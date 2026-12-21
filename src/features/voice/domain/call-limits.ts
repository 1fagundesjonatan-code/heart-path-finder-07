import type { VoiceCaller } from "./voice-session";

/** Teto de uma ligação: custo por minuto (ElevenLabs e Anthropic) e histórico crescendo não podem ficar sem limite. */
export const MAX_CALL_MS = 30 * 60_000;
/** A partir daqui o Guia avisa, de forma natural, que faltam poucos minutos. */
export const WARN_AT_MS = 27 * 60_000;
/** Depois da despedida, espera o áudio terminar de tocar antes de fechar a sessão. */
export const FAREWELL_CLOSE_DELAY_MS = 12_000;
/** Teto passou e a pessoa não falou mais: o servidor não pode falar sem um turno, então só fecha depois desta folga. */
export const SILENT_CLOSE_GRACE_MS = 90_000;

export type CallTimeStatus = "normal" | "warn" | "over";

export function callTimeStatus(elapsedMs: number): CallTimeStatus {
  if (elapsedMs >= MAX_CALL_MS) return "over";
  return elapsedMs >= WARN_AT_MS ? "warn" : "normal";
}

/** Despedida falada no primeiro turno depois do teto (texto fixo, sem chamar o modelo). */
export function farewellFor(caller: VoiceCaller): string {
  return `${caller.firstName}, nosso tempo de hoje chegou ao fim. Foi muito bom conversar com você. Cuide-se com carinho e, quando quiser, é só me ligar de novo. Um abraço!`;
}

/** O que o modelo sabe do relógio da ligação; `warn_now` só no primeiro turno depois dos 27 min. */
export type TimeNotice = "warn_now" | "already_warned";

/**
 * Trecho do bloco variável do prompt. O Guia só fala em resposta a um turno da pessoa, então o aviso
 * entra na próxima resposta depois dos 27 min, em vez de uma fala proativa.
 */
export function timeNoticeBlock(notice: TimeNotice | null): string {
  if (notice === "warn_now") {
    return "Faltam uns 3 minutos para o tempo máximo desta ligação. Nesta resposta, avise de forma natural e acolhedora que o tempo está acabando, sem pressa nem frieza, e comece a conduzir a conversa para um fechamento: um resumo curto do que a pessoa trouxe e um próximo passo possível.";
  }
  if (notice === "already_warned") {
    return "Você já avisou que o tempo está acabando. Não repita o aviso; siga conduzindo para o fechamento e seja breve.";
  }
  return "";
}
