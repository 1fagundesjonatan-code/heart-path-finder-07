import type { PartidaData } from "@/features/mapas/pdf/partida-data";

/**
 * Persona FICTÍCIA Ana (Tipo 9), reproduzindo os textos de exemplo do PDF da especificação.
 * Nenhum dado de pessoa real.
 */
export const ANA_FIXTURE: PartidaData = {
  name: "Ana",
  deliveredAt: "2026-06-15",
  opensAt: "2026-12-15",
  questionsAnswered: 162,
  gender: "f",
  type: 9,
  intensities: { "1": 44, "2": 61, "3": 31, "4": 40, "5": 36, "6": 57, "7": 29, "8": 22, "9": 78 },
  state: "auto",
  quote: "Eu resolvo tudo para todo mundo, mas não sei dizer o que eu quero",
  goal: "Voltar a ter voz nas decisões da minha casa e da minha vida.",
  areas: {
    relationship: "Com o Paulo, “tanto faz” nas decisões da reforma. Depois, resiste em silêncio.",
    work: "Na escola, aceita tarefas a mais para não criar atrito e adia o que é essencial.",
    money: "Evita olhar o extrato e deixa as decisões grandes para o Paulo.",
    self: "A aquarela parada há dez anos. “Um dia eu volto.”",
  },
  alertPersonal: "Quando ouvir o seu “tanto faz”, a prática começa.",
  firstSteps: [
    "Anotar cada “tanto faz”",
    "Uma escolha pequena por dia, em voz alta",
    "Um “não” claro, dito desde o início",
  ],
};
