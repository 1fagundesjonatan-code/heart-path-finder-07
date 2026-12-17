import type { TypeContent } from "@/features/mapas/reference/schema";

export const type8: TypeContent = {
  number: 8,
  slug: "tipo-8-desafiador",
  officialName: "O Desafiador",
  center: "Inteligência Prática",
  animal: "Tigre",
  cards: {
    armor: {
      term: "A guarda alta",
      line: "A guarda que nunca desce, a força que esconde a vulnerabilidade.",
    },
    desire: {
      term: "Proteger-se",
      line: "Proteger-se, ter controle do próprio destino",
    },
    fear: {
      term: {
        m: "Ser machucado ou controlado pelos outros",
        f: "Ser machucada ou controlada pelos outros",
      },
      line: {
        m: "Ser machucado, controlado, traído ou ficar vulnerável nas mãos dos outros",
        f: "Ser machucada, controlada, traída ou ficar vulnerável nas mãos dos outros",
      },
    },
    virtue: {
      term: "Inocência",
      line: "Abrir-se sem armas: encontrar cada momento de peito aberto e se permitir ternura e vulnerabilidade",
    },
    passion: {
      term: "Luxúria",
      line: "Paixão por excesso e intensidade em toda forma de estimulação",
    },
    fixation: {
      term: "Vingança",
      line: "Repor ou recompensar; vingança, dominação",
    },
    defense: {
      term: "Negação da fraqueza",
      line: "Da própria fragilidade, do cansaço, da dor",
    },
  },
  virtueAlsoCalled: null,
  arrowsGain:
    "Ao crescer ganha cuidado, ternura, humildade; sob estresse aparecem cobiça e isolamento.",
  growthText:
    "abre o coração, cuida com ternura, usa a força para servir. Abre o coração, reconhece a própria vulnerabilidade e cuida genuinamente dos outros. Experimenta a calma e a serenidade como fonte de verdadeiro poder.",
  stressText: {
    m: "se recolhe, se isola, fica calado e desconfiado; planeja em segredo. Vive na lógica da força, agressivo, nega a fraqueza. Fecha-se no isolamento intelectual, recusando qualquer vulnerabilidade.",
    f: "se recolhe, se isola, fica calada e desconfiada; planeja em segredo. Vive na lógica da força, agressiva, nega a fraqueza. Fecha-se no isolamento intelectual, recusando qualquer vulnerabilidade.",
  },
  alertSignal:
    "A luta pela auto-suficiência: necessidade de provar que não precisa de ninguém e de manter o controle.",
  redFlag: {
    m: "Medo de que os outros estejam se voltando contra ele e queiram vingar-se.",
    f: "Medo de que os outros estejam se voltando contra ela e queiram vingar-se.",
  },
  centralQuestion: "O que eu precisaria sentir se baixasse a guarda agora?",
  states: {
    command: {
      m: "tirânico, vingativo, destrutivo; acredita que o mundo é uma guerra.",
      f: "tirânica, vingativa, destrutiva; acredita que o mundo é uma guerra.",
    },
    auto: {
      m: "dominador, confrontador, testa limites, nega o cansaço e a dor.",
      f: "dominadora, confrontadora, testa limites, nega o cansaço e a dor.",
    },
    conscious: {
      m: "magnânimo, protetor, corajoso; força com ternura, líder que empodera.",
      f: "magnânima, protetora, corajosa; força com ternura, líder que empodera.",
    },
  },
  wings: [
    {
      code: "8w7",
      description: {
        m: "Independente, expansivo, impulsivo.",
        f: "Independente, expansiva, impulsiva.",
      },
    },
    {
      code: "8w9",
      description: {
        m: "Urso, mais calmo e protetor.",
        f: "Ursa, mais calma e protetora.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Satisfação / Sobrevivência",
      isCountertype: false,
      description:
        "Expressa a paixão da luxúria focando conseguir os elementos de que precisa para sobreviver. Deseja com intensidade satisfazer as necessidades materiais. O menos expressivo e o mais armado dos três subtipos. O Oito mais introvertido.",
    },
    {
      instinct: "Social",
      name: "Solidariedade",
      isCountertype: true,
      description:
        "Expressa a luxúria e a agressão ao servir aos outros. Mais útil e aparentemente menos agressivo e mais leal que os outros dois subtipos. Pode ser considerado alguém social antissocial. Necessidade de ter o controle do grupo.",
    },
    {
      instinct: "Sexual",
      name: "Posse",
      isCountertype: false,
      description:
        "O mais impulsivo dos 27 Tipos. Intenso e carismático. Quer ter a posse da cena para se sentir central. Tenta obter poder sobre coisas e pessoas. Ciúmes. Atrai todo mundo. Monopoliza, seduz, fascina.",
    },
  ],
  practices: [
    "Entre em contato com sentimentos mais sutis: a vulnerabilidade comunica às pessoas que elas importam para você.",
    "Pratique a elaboração do luto de forma construtiva: sem se afundar nem ignorar as perdas e mágoas.",
    "Encontre pessoas de confiança genuína e abra-se sobre o que te preocupa: você não precisa carregar tudo sozinho.",
    "Dê tempo e espaço à alma para se restabelecer em quietude: não preencha cada momento com ação ou estímulo.",
    "Práticas de meditação e silêncio ativo para reduzir stress e reconectar com a ternura interior.",
  ],
  tone: {
    summary: "direto",
    do: "seja direto, honesto e firme; sustente sua posição sem agressividade; respeite a autonomia dele; mostre lealdade com atos.",
    avoid:
      "rodeios, manipulação, fraqueza aparente na negociação, tentar controlá-lo, expor a vulnerabilidade dele em público.",
    typicalPhrases: [
      "Fala logo.",
      "Deixa que eu resolvo.",
      "Não preciso de ajuda.",
      "Comigo é assim.",
      "Quem manda aqui?",
    ],
    message: "Sua força maior aparece quando você pode baixar a guarda e continuar inteiro.",
  },
};
