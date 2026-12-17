import type { TypeContent } from "@/features/mapas/reference/schema";

export const type4: TypeContent = {
  number: 4,
  slug: "tipo-4-individualista",
  officialName: "O Individualista",
  center: "Inteligência Emocional",
  animal: "Cavalo",
  cards: {
    armor: {
      term: "A nuvem de chuva particular",
      line: "A nuvem de chuva particular, a sensação de que falta algo que todos os outros receberam.",
    },
    desire: {
      term: "Ser quem é",
      line: {
        m: "Ser autêntico, ter uma identidade própria e significativa",
        f: "Ser autêntica, ter uma identidade própria e significativa",
      },
    },
    fear: {
      term: "Não ter identidade ou importância",
      line: {
        m: "Não ter identidade, ser comum ou defeituoso",
        f: "Não ter identidade, ser comum ou defeituosa",
      },
    },
    virtue: {
      term: "Equanimidade",
      line: "Sentir sem se afogar e olhar o que tem de bom e o que falta com o mesmo equilíbrio, sem se medir pelos outros",
    },
    passion: {
      term: "Inveja",
      line: "Sensação dolorosa de falta e anseio por aquilo que imagina faltar",
    },
    fixation: {
      term: "Melancolia",
      line: "Alimenta a tristeza e a saudade do que parece faltar",
    },
    defense: {
      term: "Introjeção",
      line: "Viver emoções fortes para sentir-se vivo; puxa para dentro a culpa e a falta",
    },
  },
  virtueAlsoCalled: "Caridade",
  arrowsGain:
    "Ao crescer ganha disciplina, serenidade e ação; sob estresse aparecem orgulho e sufoco.",
  growthText:
    "ganha disciplina e estrutura; transforma emoção em obra concreta e constante. Acessa a ação orientada e a autodisciplina. Submete-se a princípios além das reações subjetivas. Canaliza energia criativa em objetivos concretos.",
  stressText: {
    m: "busca aprovação, fica carente e possessivo, se sacrifica para não ser abandonado. Ansia por vivenciar intensamente as emoções, acaba sufocado e afogado. Privilegia emoções e perde totalmente a objetividade.",
    f: "busca aprovação, fica carente e possessiva, se sacrifica para não ser abandonada. Ansia por vivenciar intensamente as emoções, acaba sufocada e afogada. Privilegia emoções e perde totalmente a objetividade.",
  },
  alertSignal:
    "O uso da imaginação para intensificar os sentimentos: cultivar estados emocionais em vez de vivê-los espontaneamente.",
  redFlag: "Medo de que esteja arruinando a própria vida e desperdiçando oportunidades reais.",
  centralQuestion: "O que eu tenho que é genuinamente valioso agora, neste momento?",
  states: {
    command: {
      m: "autodestrutivo, desesperançado, se afoga na própria dor e afasta quem tenta ajudar.",
      f: "autodestrutiva, desesperançada, se afoga na própria dor e afasta quem tenta ajudar.",
    },
    auto: {
      m: "melancólico, comparativo, dramatiza, se sente à parte e incompreendido.",
      f: "melancólica, comparativa, dramatiza, se sente à parte e incompreendida.",
    },
    conscious: {
      m: "criativo, profundo, equânime; transforma dor em beleza e sentido para os outros.",
      f: "criativa, profunda, equânime; transforma dor em beleza e sentido para os outros.",
    },
  },
  wings: [
    {
      code: "4w3",
      description: {
        m: "Mais expressivo e ambicioso.",
        f: "Mais expressiva e ambiciosa.",
      },
    },
    {
      code: "4w5",
      description: {
        m: "Mais recluso e intelectual.",
        f: "Mais reclusa e intelectual.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Tenacidade / Imprudência",
      isCountertype: true,
      description:
        "O contrário do esperado: masoquista. Coloca a vida em risco, no limite, para se sentir vivo. Mais visivelmente diferente e exótico. Suporta mais o sofrimento. Menos melodramático que os outros dois Quatros. Inveja = autoexigência autodevoradora.",
    },
    {
      instinct: "Social",
      name: "Vergonha Social",
      isCountertype: false,
      description:
        "Depressivo, sofredor, vítima. Autossabotagem. A inveja alimenta o foco na vergonha e no sofrimento. Dificuldade de sentir-se igual. Vergonha de si. Adota o papel de vítima e foca a própria inferioridade.",
    },
    {
      instinct: "Sexual",
      name: "Competição / Rivalidade",
      isCountertype: false,
      description:
        "Compete no grito. Intensidade. Irônico. Odiosidade. Sarcástico. Expressa a inveja em termos de 'competição'. Quando se sente rejeitado ou inferior, vai para cima com ódio. Insistente: 'tem que me engolir'.",
    },
  ],
  practices: [
    "Observe quando usa a imaginação para intensificar sentimentos: note a diferença entre sentir e cultivar.",
    "Submeta-se a princípios e atividades concretas além das reações subjetivas: a ação orienta a identidade.",
    "Pratique autodisciplina em pequenas coisas: constância no cotidiano constrói autoestima real.",
    "Quando o humor pesar, pergunte: isso é o que está acontecendo agora, ou é um estado que estou cultivando?",
    {
      m: "Cultive a aceitação da realidade presente: o passado não define o futuro, e você não precisa ser resgatado.",
      f: "Cultive a aceitação da realidade presente: o passado não define o futuro, e você não precisa ser resgatada.",
    },
  ],
  tone: {
    summary: "profundo",
    do: "valide o sentimento antes de dar solução; seja autêntico e pessoal; reconheça o que há de único na visão dele; dê espaço para a profundidade.",
    avoid:
      '"isso é drama", respostas genéricas e frias, pressa para animá-lo, tratá-lo como "mais um".',
    typicalPhrases: [
      "Ninguém me entende.",
      "Isso não tem nada a ver comigo.",
      "Parece que falta alguma coisa.",
      "Todo mundo recebeu um manual da vida, menos eu.",
      "Eu sinto demais.",
    ],
    message:
      "Nada essencial está faltando em você. Você não precisa ser especial para ser inteiro.",
  },
};
