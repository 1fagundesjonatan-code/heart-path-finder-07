import type { PartidaData } from "@/features/mapas/pdf/partida-data";

/** Persona FICTÍCIA Bruno (Tipo 9, masculino), para testar as formas masculinas. Nenhum dado de pessoa real. */
export const BRUNO_FIXTURE: PartidaData = {
  name: "Bruno",
  deliveredAt: "2026-06-22",
  opensAt: "2026-12-22",
  questionsAnswered: 162,
  gender: "m",
  type: 9,
  intensities: { "1": 38, "2": 52, "3": 33, "4": 27, "5": 45, "6": 49, "7": 41, "8": 30, "9": 74 },
  state: "auto",
  quote: "Eu concordo com tudo para evitar briga, mas depois fico remoendo sozinho",
  goal: "Dizer o que eu penso nas reuniões e em casa sem pedir desculpa.",
  areas: {
    relationship: "Com a Carla, “tanto faz” para onde viajar. Depois, fica calado e emburrado.",
    work: "Na agência, aceita todo pedido de última hora e adia o relatório que importa.",
    money: "Deixa a Carla pagar as contas e evita abrir o aplicativo do banco.",
    self: "O violão encostado há oito anos. “Quando sobrar tempo eu toco.”",
  },
  alertPersonal: "Quando ouvir o seu “tanto faz”, a prática começa.",
  firstSteps: [
    "Anotar cada “tanto faz”",
    "Uma escolha pequena por dia, em voz alta",
    "Um “não” claro, dito desde o início",
  ],
};
