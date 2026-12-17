import type { TypeContent } from "@/features/mapas/reference/schema";

export const type2: TypeContent = {
  number: 2,
  slug: "tipo-2-ajudador",
  officialName: "O Ajudador",
  center: "Inteligência Emocional",
  animal: "Gato",
  cards: {
    armor: {
      term: "O caderninho de favores",
      line: {
        m: "O caderninho de favores que ninguém vê, onde ele anota o que deu e o que não voltou.",
        f: "O caderninho de favores que ninguém vê, onde ela anota o que deu e o que não voltou.",
      },
    },
    desire: {
      term: {
        m: "Ser amado",
        f: "Ser amada",
      },
      line: {
        m: "Ser amado, querido, indispensável",
        f: "Ser amada, querida, indispensável",
      },
    },
    fear: {
      term: {
        m: "Não merecer ser amado",
        f: "Não merecer ser amada",
      },
      line: "Não merecer amor, ser descartável",
    },
    virtue: {
      term: "Humildade",
      line: "Ter o tamanho certo, nem mais nem menos que ninguém: reconhecer as próprias necessidades e aceitar receber",
    },
    passion: {
      term: "Orgulho",
      line: "Falsa generosidade, inflar o ego por meio da utilidade ao outro",
    },
    fixation: {
      term: "Adulação",
      line: "Lisonja",
    },
    defense: {
      term: "Repressão das próprias necessidades",
      line: "Esquece o que sente e precisa para cuidar do outro",
    },
  },
  virtueAlsoCalled: null,
  arrowsGain:
    "Ao crescer ganha contato com as próprias emoções e necessidades; sob estresse aparecem luxúria e controle.",
  growthText: {
    m: "entra em contato com os próprios sentimentos e necessidades; cuida sem perder a si mesmo. Prioriza as próprias necessidades com disciplina interna. Percebe e cuida de si mesmo com autenticidade. Do orgulho à humildade genuína.",
    f: "entra em contato com os próprios sentimentos e necessidades; cuida sem perder a si mesma. Prioriza as próprias necessidades com disciplina interna. Percebe e cuida de si mesma com autenticidade. Do orgulho à humildade genuína.",
  },
  stressText: {
    m: 'passa a exigir, controlar e cobrar com agressividade; "agora chega". Esquece as próprias necessidades, afunda na carência. Abandona seus ideais e projetos, tornando-se exigente e manipulador.',
    f: 'passa a exigir, controlar e cobrar com agressividade; "agora chega". Esquece as próprias necessidades, afunda na carência. Abandona seus ideais e projetos, tornando-se exigente e manipuladora.',
  },
  alertSignal: "Agradar as pessoas: agir exclusivamente para aprovação, sem perceber que o faz.",
  redFlag:
    "Medo de que esteja afastando os amigos e entes queridos precisamente por tentar ajudá-los.",
  centralQuestion: "O que eu preciso, quero e sinto agora, sem filtrar pelos outros?",
  states: {
    command: {
      m: 'manipulador, vitimista, controla pela culpa ("depois de tudo que fiz por você").',
      f: 'manipuladora, vitimista, controla pela culpa ("depois de tudo que fiz por você").',
    },
    auto: {
      m: "prestativo demais, lisonjeiro, precisa ser necessário, esgota-se.",
      f: "prestativa demais, lisonjeira, precisa ser necessária, esgota-se.",
    },
    conscious: "amor generoso e livre, sem conta a cobrar; cuida de si também.",
  },
  wings: [
    {
      code: "2w1",
      description: {
        m: "Servidor, mais moralista.",
        f: "Servidora, mais moralista.",
      },
    },
    {
      code: "2w3",
      description: {
        m: "Anfitrião, mais social e charmoso.",
        f: "Anfitriã, mais social e charmosa.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Eu Primeiro / Privilégio",
      isCountertype: true,
      description:
        "Seduz através da infantilidade. Egocentrismo infantil. Menos expressivo do orgulho. Carinhoso, não muito invasivo. 'Vou cuidar, servir, nutrir, e com isso garanto o direito de ter certos privilégios.' Fuga de responsabilidades.",
    },
    {
      instinct: "Social",
      name: "Ambição",
      isCountertype: false,
      description:
        "Sedutor de grupos. Eminência parda, o poder por trás do trono. Poderoso líder cujo orgulho se manifesta na satisfação em conquistar as pessoas. A pessoa indispensável. Conquistador.",
    },
    {
      instinct: "Sexual",
      name: "Sedução / Agressão",
      isCountertype: false,
      description:
        "Fatal, sedutor infalível. Seduz indivíduos específicos como meio de suprir suas necessidades e alimentar o orgulho. Adulação pura para impactar. Hipnotiza. Energeticamente irresistível.",
    },
  ],
  practices: [
    "Antes de ajudar, pergunte: estou fazendo isso por amor genuíno ou por precisar de aprovação?",
    "Aprenda que não é possível agradar a todos: e que isso não diminui seu valor.",
    "Estabeleça limites sensatos: solidarize-se sem se enredar nos problemas alheios.",
    "Reconheça o afeto dos outros mesmo quando expresso de modo diferente do que você esperaria.",
    "Pratique meditação centrada no corpo para perceber quando age em piloto automático de aprovação.",
    "Reserve um tempo só para si: descubra o que você precisa, quer e sente, sem filtrar pelos outros.",
  ],
  tone: {
    summary: "caloroso",
    do: 'seja caloroso e pessoal; agradeça de forma específica; pergunte "e você, o que precisa?"; mostre que ele é valorizado além do que faz.',
    avoid:
      "frieza, tratar a ajuda dele como obrigação, críticas sem afeto antes, ignorar o vínculo em nome da eficiência.",
    typicalPhrases: [
      "Imagina, não foi nada.",
      "Precisa de alguma coisa?",
      "Eu tô bem, e você?",
      "Não se preocupa comigo.",
      "Depois de tudo que eu fiz...",
    ],
    message: "Você não precisa ser indispensável para ser amado. Você também pode receber.",
  },
};
