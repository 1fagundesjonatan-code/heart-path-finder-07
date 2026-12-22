/**
 * Interruptor da fase 0a (cartão que grava o resultado). Variável de build da Vercel
 * (`VITE_ASSESSMENT_CARD_ENABLED=true`): trocar o valor exige um novo deploy, porque o Vite grava
 * o valor no bundle. Desligada (padrão), o teste se comporta como antes: nada vai ao servidor.
 * Os textos de consentimento e a página /privacidade dependem do jurídico antes de ligar.
 */
export function isAssessmentCardEnabled(): boolean {
  return import.meta.env.VITE_ASSESSMENT_CARD_ENABLED === "true";
}

/**
 * Nível C da especificação de UX: "Ver meu resultado sem guardar". Nenhum dado vai ao servidor
 * (só o evento anônimo de conclusão). `false` remove o botão e a faixa "Guardar meu resultado":
 * o cartão passa a ser obrigatório para ver o resultado. Decisão do dono; o jurídico precisa
 * confirmar que, sem esta saída, o consentimento continua livre (LGPD art. 8, par. 3).
 */
export const ALLOW_VIEW_WITHOUT_SAVING = true;
