import type { TypeContent } from "@/features/mapas/reference/schema";

export const type9: TypeContent = {
  number: 9,
  slug: "tipo-9-pacificador",
  officialName: "O Pacificador",
  center: "Inteligência Prática",
  animal: "Golfinho",
  cards: {
    armor: {
      term: "A névoa",
      line: "A névoa macia que abafa os conflitos lá fora e os próprios desejos aqui dentro.",
    },
    desire: {
      term: "Estar em paz",
      line: "Ter paz interior e harmonia, estabilidade",
    },
    fear: {
      term: "Fragmentar-se, perder-se para os outros",
      line: "Perda, separação, fragmentação; conflito que rompe a conexão",
    },
    virtue: {
      term: "Ação Certa",
      line: "Agir pelo que importa para você, presente na própria vida, em vez de seguir a corrente",
    },
    passion: {
      term: "Preguiça (Negligência)",
      line: "Inação da psique, resistência em mudar e ver a si mesmo",
    },
    fixation: {
      term: "Comodismo",
      line: "Indolência, autoesquecimento",
    },
    defense: {
      term: "Narcotização",
      line: "Anestesia com rotina, telas, comida, tarefas menores",
    },
  },
  virtueAlsoCalled: "Diligência",
  arrowsGain:
    "Ao crescer ganha veracidade, vitalidade, metas próprias; sob estresse aparecem medo e insegurança.",
  growthText:
    "acorda para si, define metas, age com energia e se coloca no mundo. Reconhece o próprio valor e se empenha ativamente no desenvolvimento. Vai da inércia à ação comprometida com metas que lhe pertencem de fato.",
  stressText: {
    m: "ansioso, preocupado, desconfiado; oscila entre a dúvida e a reatividade. Estagnado no esquecimento de si. Anestesia a raiva, vive 'engolindo sapos' para evitar conflito a qualquer custo.",
    f: "ansiosa, preocupada, desconfiada; oscila entre a dúvida e a reatividade. Estagnada no esquecimento de si. Anestesia a raiva, vive 'engolindo sapos' para evitar conflito a qualquer custo.",
  },
  alertSignal:
    "Dizer 'amém' a tudo: concordar automaticamente para evitar qualquer conflito ou desconforto.",
  redFlag: {
    m: "Medo de que a realidade o force a enfrentar seus problemas diretamente.",
    f: "Medo de que a realidade a force a enfrentar seus problemas diretamente.",
  },
  centralQuestion: "O que EU quero realmente, não o que os outros querem de mim?",
  states: {
    command: {
      m: "totalmente anestesiado, negligente consigo e com os outros, desconectado da realidade.",
      f: "totalmente anestesiada, negligente consigo e com os outros, desconectada da realidade.",
    },
    auto: {
      m: "acomodado, conciliador demais, distraído, diz sim e faz não.",
      f: "acomodada, conciliadora demais, distraída, diz sim e faz não.",
    },
    conscious: {
      m: "presente, firme e sereno; mediador poderoso que também sabe o que quer.",
      f: "presente, firme e serena; mediadora poderosa que também sabe o que quer.",
    },
  },
  wings: [
    {
      code: "9w8",
      description: {
        m: "Árbitro, mais firme e concreto.",
        f: "Árbitra, mais firme e concreta.",
      },
    },
    {
      code: "9w1",
      description: {
        m: "Sonhador, mais idealista e organizado.",
        f: "Sonhadora, mais idealista e organizada.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Apetite",
      isCountertype: false,
      description:
        "Foca a atenção em se unir aos confortos físicos e às atividades rotineiras: comer, dormir, ler ou fazer palavras cruzadas. Prático e de pensamento mais concreto. Uma pessoa prática e simples. Parecido com o 7. Amoroso. Mas não se sente amado.",
    },
    {
      instinct: "Social",
      name: "Participação",
      isCountertype: true,
      description:
        "Age com preguiça quando se conecta com a própria vida interior por meio do esforço intenso em fazer parte de diferentes grupos. Alegre. Coração bom. Bonachão. Quer participar, sem ser o centro dos holofotes.",
    },
    {
      instinct: "Sexual",
      name: "Fusão / União",
      isCountertype: false,
      description:
        "Expressa a paixão da preguiça ao se fundir com pessoas importantes em sua vida. Facilmente hipnotizado-fascinado por pessoas, animais, plantas e coisas. Perda de identidade. Segue o outro. Simbiótico. Carinhoso. Suave.",
    },
  ],
  practices: [
    "Distinga verdadeira humildade de diminuir-se e suas capacidades: você tem mais a oferecer do que imagina.",
    "Aprenda o valor do 'não' dito com clareza e desde o início: concordância silenciosa gera mais conflito depois.",
    "Reconheça o próprio valor: sua presença e participação no mundo fazem diferença real.",
    "Aja ativamente em prol de si mesmo: não espere que outros tomem iniciativa por você.",
    "Pratique autoexpressão direta: note quando o silêncio é sabedoria genuína e quando é evitação disfarçada.",
  ],
  tone: {
    summary: "calmo e paciente",
    do: "seja calmo e acolhedor; pergunte diretamente a opinião dele e espere a resposta; dê prazos e passos pequenos; valorize a presença dele.",
    avoid: "pressão agressiva, gritos, decidir por ele, interpretar silêncio como concordância.",
    typicalPhrases: [
      "Tanto faz.",
      "Pra mim, tanto faz, onde vocês quiserem.",
      "Depois eu vejo isso.",
      "Não quero briga.",
      "Tá tudo bem.",
    ],
    message: "Sua presença importa. A paz verdadeira inclui a sua voz.",
  },
};
