import type { TypeContent } from "@/features/mapas/reference/schema";

export const type3: TypeContent = {
  number: 3,
  slug: "tipo-3-realizador",
  officialName: "O Realizador",
  center: "Inteligência Emocional",
  animal: "Pavão",
  cards: {
    armor: {
      term: "O holofote",
      line: "O holofote que nunca desliga, e com ele a pessoa vira o papel que funciona.",
    },
    desire: {
      term: "Ter valor",
      line: {
        m: "Ser visto; ter valor, ser bem-sucedido e admirado",
        f: "Ser vista; ter valor, ser bem-sucedida e admirada",
      },
    },
    fear: {
      term: "Ser desprezível, não valer nada",
      line: "Não valer nada fora do que conquista",
    },
    virtue: {
      term: "Veracidade",
      line: "Ser quem é, com ou sem plateia, e dizer o que é verdadeiro em você em vez de representar",
    },
    passion: {
      term: "Vaidade",
      line: "Preocupação exacerbada com a própria imagem, viver para ser visto",
    },
    fixation: {
      term: "Desespero",
      line: "Vaidade, imagem",
    },
    defense: {
      term: "Identificação",
      line: {
        m: "Camaleão; vira o personagem que o ambiente premia",
        f: "Camaleoa; vira a personagem que o ambiente premia",
      },
    },
  },
  virtueAlsoCalled: null,
  arrowsGain:
    "Ao crescer ganha coragem, lealdade, compromisso com o grupo; sob estresse aparecem preguiça e dissociação.",
  growthText:
    "coopera, se compromete com algo maior que a própria imagem, confia e é leal ao time. Compromete-se com pessoas e metas que transcendam o próprio interesse. Desenvolve cooperação, lealdade e comunicação direta e sincera.",
  stressText: {
    m: "desliga, procrastina, entra em modo automático e anestesiado (séries, celular). Relações frias, burocráticas, interesseiras. Dificuldade de sentir os próprios sentimentos. Dissociação e apatia.",
    f: "desliga, procrastina, entra em modo automático e anestesiada (séries, celular). Relações frias, burocráticas, interesseiras. Dificuldade de sentir os próprios sentimentos. Dissociação e apatia.",
  },
  alertSignal:
    "Meu valor depende do meu sucesso: identificação total com imagem e realizações externas.",
  redFlag: "Medo de que esteja fracassando e que suas pretensões sejam vazias e infundadas.",
  centralQuestion: "Quem sou eu quando ninguém está olhando?",
  states: {
    command: "engana para não falhar, explora pessoas, pode sabotar quem ameaça seu brilho.",
    auto: {
      m: "workaholic, camaleão, mede o próprio valor por métricas e curtidas.",
      f: "workaholic, camaleoa, mede o próprio valor por métricas e curtidas.",
    },
    conscious: {
      m: "autêntico, inspira de verdade, usa o talento a serviço dos outros, aceita ser comum.",
      f: "autêntica, inspira de verdade, usa o talento a serviço dos outros, aceita ser comum.",
    },
  },
  wings: [
    {
      code: "3w2",
      description: {
        m: "Encantador, voltado a pessoas.",
        f: "Encantadora, voltada a pessoas.",
      },
    },
    {
      code: "3w4",
      description: {
        m: "Profissional, mais reservado e intenso.",
        f: "Profissional, mais reservada e intensa.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Segurança",
      isCountertype: true,
      description:
        "Tem vaidade de não ter vaidade. Diz não precisar de holofotes. Foco total nas tarefas. Apego a posses. Tendência ao vício em trabalho. Mais preocupado com o resultado que com a imagem. Protótipo do empresário.",
    },
    {
      instinct: "Social",
      name: "Prestígio / Brilho",
      isCountertype: false,
      description:
        "A quintessência do Tipo 3: aparecer, holofotes, reconhecimento. Precisa de palco e destaque. O mais competitivo e agressivo dos Três. O aplauso de todos é mais importante que o dinheiro. Protótipo do político.",
    },
    {
      instinct: "Sexual",
      name: "Imagem Atrativa / Masculinidade-Feminilidade",
      isCountertype: false,
      description:
        "Torna-se o protótipo daquilo que o outro espera dele. Objetivo: criar uma imagem atrativa e promover quem é importante. Sede de amor. Dependente. Parece mais com o Tipo 2. Protótipo do ator.",
    },
  ],
  practices: [
    {
      m: "Detecte quando 'aciona' a própria imagem em vez de agir com autenticidade: mesmo quando está sozinho.",
      f: "Detecte quando 'aciona' a própria imagem em vez de agir com autenticidade: mesmo quando está sozinha.",
    },
    "Pause diariamente: respire fundo, pergunte-se 'o que estou sentindo agora?': ansiedade, solidão, pressão?",
    "Converse sobre receios e vulnerabilidades com pessoas de confiança: isso não te diminui, te humaniza.",
    "Pratique criatividade sem platéia: diário, pintura, música, só para você: sem audiência nem avaliação.",
    "Participe de grupos como colaborador, não como líder ou centro das atenções.",
    "Trabalho voluntário: descubra a satisfação que vem da contribuição, não do desempenho individual.",
  ],
  tone: {
    summary: "objetivo",
    do: "seja objetivo e mostre resultado concreto; reconheça conquistas e também o esforço; dê um caminho claro de progresso; pergunte como ele está, não só o que fez.",
    avoid:
      "reuniões sem pauta, humilhação pública, desprezo pelo sucesso dele, exposição de falhas na frente de outros.",
    typicalPhrases: [
      "Qual é a meta?",
      "Deixa comigo, eu resolvo.",
      "Tá tudo ótimo!",
      "Depois a gente conversa, agora não dá.",
      "Como isso vai parecer?",
    ],
    message: "Você vale mesmo quando o holofote apaga.",
  },
};
