import type { TypeContent } from "@/features/mapas/reference/schema";

export const type6: TypeContent = {
  number: 6,
  slug: "tipo-6-leal",
  officialName: "O Leal",
  center: "Inteligência Racional",
  animal: "Lobo",
  cards: {
    armor: {
      term: "O radar",
      line: "O radar que nunca desliga, procurando o perigo antes que ele chegue.",
    },
    desire: {
      term: "Ter segurança",
      line: "Ter segurança, apoio e orientação",
    },
    fear: {
      term: "Não contar com apoio ou orientação",
      line: {
        m: "Ficar sem chão, sem apoio, desamparado",
        f: "Ficar sem chão, sem apoio, desamparada",
      },
    },
    virtue: {
      term: "Coragem",
      line: "Agir como a situação pede, mesmo com dúvida ou medo, confiando na própria orientação",
    },
    passion: {
      term: "Medo",
      line: "Resposta emocional e fisiológica às fontes reconhecidas de perigo",
    },
    fixation: {
      term: "Covardia / Ousadia",
      line: "Covardia, dúvida, suspeita",
    },
    defense: {
      term: "Projeção",
      line: "Atribui aos outros o próprio medo ou hostilidade",
    },
  },
  virtueAlsoCalled: null,
  arrowsGain:
    "Ao crescer ganha paz, confiança, diligência; sob estresse aparecem autoengano e impulsividade.",
  growthText:
    "relaxa, confia, encontra paz interior e estabilidade sem precisar controlar o futuro. Distancia-se dos fantasmas cerebrais. Analisa o medo, que perde a força. Desenvolve paz interior e objetividade sem precisar de garantias externas.",
  stressText: {
    m: "vira hiperativo e competitivo, se preocupa com a imagem, trabalha sem parar para se sentir seguro. Refém dos hábitos mentais que potencializam a insegurança. Na ânsia de se proteger, fica paralisado ou age de forma impulsiva.",
    f: "vira hiperativa e competitiva, se preocupa com a imagem, trabalha sem parar para se sentir segura. Refém dos hábitos mentais que potencializam a insegurança. Na ânsia de se proteger, fica paralisada ou age de forma impulsiva.",
  },
  alertSignal:
    "A busca da certeza (orientação e apoio) no exterior: incapacidade de confiar na própria orientação interior.",
  redFlag: "Medo de que seus próprios atos tenham posto sua segurança em risco.",
  centralQuestion: "Este medo é real e presente, ou estou projetando um cenário futuro?",
  states: {
    command: {
      m: 'paranoico, autodestrutivo ou agressivo contra "inimigos" imaginários; histeria e pânico.',
      f: 'paranoica, autodestrutiva ou agressiva contra "inimigos" imaginários; histeria e pânico.',
    },
    auto: {
      m: "ansioso, ambivalente, busca garantias, oscila entre obedecer e rebelar.",
      f: "ansiosa, ambivalente, busca garantias, oscila entre obedecer e rebelar.",
    },
    conscious: {
      m: "corajoso, confiável, autoconfiante, defensor dos outros e de causas justas.",
      f: "corajosa, confiável, autoconfiante, defensora dos outros e de causas justas.",
    },
  },
  wings: [
    {
      code: "6w5",
      description: {
        m: "Defensor, mais analítico e reservado.",
        f: "Defensora, mais analítica e reservada.",
      },
    },
    {
      code: "6w7",
      description: {
        m: "Companheiro, mais sociável e brincalhão.",
        f: "Companheira, mais sociável e brincalhona.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Meiguice / Afeto",
      isCountertype: false,
      description:
        "Expressa a paixão do medo por meio da necessidade de proteção e amizade. O mais fóbico dos Seis. Ao buscar alianças protetoras, esforça-se em ser afetuoso e amigável. Ursinho de pelúcia. Mostra fragilidade, pede colo.",
    },
    {
      instinct: "Social",
      name: "Dever / Obrigação",
      isCountertype: false,
      description:
        "Expressa medo ao confiar em ideologias como modelo de referência. Eficiência. Responsabilidade absoluta. Cobra o dever. Legalista. Divide o grupo em mocinhos e bandidos.",
    },
    {
      instinct: "Sexual",
      name: "Força / Beleza",
      isCountertype: true,
      description:
        "Anti-seis. Ao se tornar forte e intimidante, expressa medo de ir contra o medo. Intimida. Impulsivo. Late muito, mas não morde. Imprevisível. Por dentro sente-se fraco, mas passa imagem de força. Geralmente contrafóbico.",
    },
  ],
  practices: [
    "Observe quanto tempo passa imaginando problemas futuros que raramente se concretizam como você previu.",
    "Pratique meditação centrada no corpo para silenciar o 'coro de vozes internas': a certeza interior não fala em palavras.",
    "Ao atingir metas, pare para saborear o momento: absorva a evidência da sua própria competência.",
    "Ouça o que o coração e os instintos dizem, em vez de buscar confirmação externa constantemente.",
    "Corra riscos deliberados, especialmente ao abandonar padrões de segurança conhecidos e testados.",
  ],
  tone: {
    summary: "transparente",
    do: 'fale com clareza, consistência e transparência; antecipe riscos e mostre o plano; cumpra o que promete; valide a dúvida e devolva a pergunta ("o que você acha?").',
    avoid:
      "ambiguidade, mudanças de última hora, promessas exageradas, pressão para decidir na hora, ridicularizar o medo.",
    typicalPhrases: [
      "E se der errado?",
      "Você tem certeza?",
      "Deixa eu ver o que os outros acham.",
      "Tem alguma coisa estranha aqui.",
      "Melhor prevenir.",
    ],
    message:
      "A segurança que você procura lá fora começa a ser construída aqui dentro. Coragem é agir com medo.",
  },
};
