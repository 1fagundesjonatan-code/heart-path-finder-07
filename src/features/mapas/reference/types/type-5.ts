import type { TypeContent } from "@/features/mapas/reference/schema";

export const type5: TypeContent = {
  number: 5,
  slug: "tipo-5-investigador",
  officialName: "O Investigador",
  center: "Inteligência Racional",
  animal: "Coruja",
  cards: {
    armor: {
      term: "O castelo de livros",
      line: "O castelo de livros com a ponte levadiça erguida, que guarda tempo, energia e intimidade.",
    },
    desire: {
      term: "Ser competente",
      line: "Ser capaz, competente, compreender",
    },
    fear: {
      term: "Ser inútil, incapaz ou incompetente",
      line: {
        m: "Ser inútil, incapaz, invadido ou esgotado",
        f: "Ser inútil, incapaz, invadida ou esgotada",
      },
    },
    virtue: {
      term: "Desapego",
      line: "Participar da vida e compartilhar tempo, energia e saber, confiando que não vão faltar",
    },
    passion: {
      term: "Avareza (Cobiça)",
      line: "Economia de tempo, espaço e recursos por medo da escassez",
    },
    fixation: {
      term: "Mesquinhez",
      line: "Teoria da escassez; mesquinhez, retenção",
    },
    defense: {
      term: "Isolamento da afeição",
      line: "Separa pensamento de sentimento",
    },
  },
  virtueAlsoCalled: "Liberdade, Não Apego",
  arrowsGain:
    "Ao crescer ganha presença, inocência, ação no mundo; sob estresse aparecem gula e dispersão.",
  growthText:
    "sai do castelo e age; usa o conhecimento com confiança e presença física. Traz o conhecimento interior para ação confiante e presença no mundo. Experimenta a generosidade e o contato direto com a vida e as pessoas.",
  stressText: {
    m: "fica disperso, pula de interesse em interesse, impaciente e agitado. Fica no vazio, perdendo a capacidade de deixar fluir sua energia afetiva. Torna-se errático, superficial e disperso.",
    f: "fica dispersa, pula de interesse em interesse, impaciente e agitada. Fica no vazio, perdendo a capacidade de deixar fluir sua energia afetiva. Torna-se errática, superficial e dispersa.",
  },
  alertSignal:
    "A fuga para a própria mente: retirada para o mundo interior quando a vida exige presença e contato.",
  redFlag: "Medo de que jamais chegue a encontrar um lugar no mundo ou entre as pessoas.",
  centralQuestion: "O que acontece se eu compartilhar isso: tempo, energia, conhecimento?",
  states: {
    command:
      "isolamento extremo, cinismo, desprezo pelas pessoas, pensamento que perde contato com a realidade.",
    auto: {
      m: "observador distante, acumula informação, economiza energia social, adia a ação.",
      f: "observadora distante, acumula informação, economiza energia social, adia a ação.",
    },
    conscious: {
      m: "visionário, sábio, generoso com o que sabe, presente no mundo.",
      f: "visionária, sábia, generosa com o que sabe, presente no mundo.",
    },
  },
  wings: [
    {
      code: "5w4",
      description: {
        m: "Iconoclasta, mais criativo.",
        f: "Iconoclasta, mais criativa.",
      },
    },
    {
      code: "5w6",
      description: {
        m: "Solucionador, mais analítico e prático.",
        f: "Solucionadora, mais analítica e prática.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Castelo / Refúgio",
      isCountertype: false,
      description:
        "Autossuficiência. Viver com o mínimo indispensável. Orienta-se pela paixão por se esconder atrás das paredes. Fechado. Murado. Enciclopédia. Casa. Lar. Toca. O menos expressivo dos três Cincos.",
    },
    {
      instinct: "Social",
      name: "Totem",
      isCountertype: false,
      description:
        "Quer ser incluído, mas nunca se sente incluído. A avareza se conecta ao conhecimento. A necessidade por pessoas é canalizada na fome por informação. Ambição, poder, dominar o conhecimento. Busca do sublime e extraordinário.",
    },
    {
      instinct: "Sexual",
      name: "Confidência",
      isCountertype: true,
      description:
        "O Cinco Sexual é o anti-cinco: fala mais, é sedutor. Romântico apaixonado por pessoa idealizada. Liga-se a uma pessoa que compartilhe seu conhecimento. Não escolhe: espera ser escolhido.",
    },
  ],
  practices: [
    "Mantenha a mente tranquila por meio de meditação e retorno regular ao corpo e ao presente.",
    "Use o corpo ativamente: corrida, yoga, dança, artes marciais, caminhada: presença física dissolve o isolamento.",
    "Procure as pessoas mesmo quando há resistência interior: vá além do impulso de se retirar.",
    "Note quando a retirada para a mente é reflexão genuína e quando é fuga: a diferença está no resultado.",
    "Compartilhe: a conexão não te esgota, ela te renova: experimente e observe o que acontece.",
  ],
  tone: {
    summary: "lógico",
    do: "seja lógico, objetivo e bem fundamentado; avise com antecedência; dê tempo para pensar e responder por escrito; respeite o espaço dele.",
    avoid:
      "pressão emocional, invasão de privacidade, exigir resposta imediata, encontros longos sem propósito.",
    typicalPhrases: [
      "Preciso pensar.",
      "Não sei se tenho energia para isso.",
      "Deixa eu pesquisar antes.",
      "Essa semana não vai dar.",
      "Na verdade, tecnicamente...",
    ],
    message: "Você já sabe o suficiente para começar. O mundo não vai te esvaziar.",
  },
};
