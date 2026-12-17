import type { TypeContent } from "@/features/mapas/reference/schema";

export const type7: TypeContent = {
  number: 7,
  slug: "tipo-7-entusiasta",
  officialName: "O Entusiasta",
  center: "Inteligência Racional",
  animal: "Macaco",
  cards: {
    armor: {
      term: "A porta de saída",
      line: "A porta de saída sempre aberta, que leva para a próxima ideia, viagem ou plano antes que a dor chegue.",
    },
    desire: {
      term: "Ser feliz",
      line: {
        m: "Ser feliz, satisfeito, livre",
        f: "Ser feliz, satisfeita, livre",
      },
    },
    fear: {
      term: "Sofrer dor ou privação",
      line: {
        m: "Dor, privação, ficar preso ou limitado",
        f: "Dor, privação, ficar presa ou limitada",
      },
    },
    virtue: {
      term: "Sobriedade",
      line: "Ficar inteiro no que é, inclusive no difícil, e levar as coisas até o fim sem correr para o próximo prazer",
    },
    passion: {
      term: "Gula",
      line: "Paixão pelo prazer e pelo mais; indulgência em tudo que gera prazer",
    },
    fixation: {
      term: "Planejamento",
      line: "Antecipa prazer; planejamento, antecipação",
    },
    defense: {
      term: "Racionalização",
      line: 'Transforma o ruim em "no fundo foi bom"',
    },
  },
  virtueAlsoCalled: "Temperança",
  arrowsGain:
    "Ao crescer ganha foco, profundidade, liberdade sem fuga; sob estresse aparecem ira e rigidez.",
  growthText: {
    m: "aprofunda, fica quieto, foca em uma coisa só; encontra prazer em estar, não em fugir. Aprofunda-se em áreas específicas com foco e profundidade. Aprende a assimilar experiências completamente antes de partir para a próxima.",
    f: "aprofunda, fica quieta, foca em uma coisa só; encontra prazer em estar, não em fugir. Aprofunda-se em áreas específicas com foco e profundidade. Aprende a assimilar experiências completamente antes de partir para a próxima.",
  },
  stressText: {
    m: "fica crítico, impaciente, rígido e perfeccionista com os outros; irritação que não combina com a leveza habitual. Vira refém da ansiedade e da impulsividade. A racionalização alimenta a Gula. Torna-se crítico e rígido.",
    f: "fica crítica, impaciente, rígida e perfeccionista com os outros; irritação que não combina com a leveza habitual. Vira refém da ansiedade e da impulsividade. A racionalização alimenta a Gula. Torna-se crítica e rígida.",
  },
  alertSignal:
    "A grama sempre está mais verde adiante: fuga constante para o futuro e para novas possibilidades.",
  redFlag:
    "Medo de que suas atividades lhes estejam trazendo sofrimento e infelicidade em vez de prazer.",
  centralQuestion: "O que estou evitando sentir agora ao manter esse ritmo?",
  states: {
    command: {
      m: "impulsivo, excessivo, irresponsável; vícios e fuga maníaca da dor.",
      f: "impulsiva, excessiva, irresponsável; vícios e fuga maníaca da dor.",
    },
    auto: {
      m: "disperso, acelerado, sempre planejando o próximo; evita o desconforto com racionalizações.",
      f: "dispersa, acelerada, sempre planejando o próximo; evita o desconforto com racionalizações.",
    },
    conscious: {
      m: "alegre e grato, profundo e focado; realiza o que sonha e espalha gratidão.",
      f: "alegre e grata, profunda e focada; realiza o que sonha e espalha gratidão.",
    },
  },
  wings: [
    {
      code: "7w6",
      description: {
        m: "Animador, mais leal e brincalhão.",
        f: "Animadora, mais leal e brincalhona.",
      },
    },
    {
      code: "7w8",
      description: {
        m: "Realista, mais ousado e assertivo.",
        f: "Realista, mais ousada e assertiva.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Família / Defensor do Castelo",
      isCountertype: false,
      description:
        "Pragmático e egoísta. A gula funciona como preocupação excessiva com sobrevivência. Cria oportunidades para ganhar vantagem. Encontra segurança em criar um bom networking. Cria alianças: 'juntemo-nos! Eu te ajudo e tu me ajudas'.",
    },
    {
      instinct: "Social",
      name: "Sacrifício / Mártir",
      isCountertype: true,
      description:
        "Sacrifica a Gula por um ideal, pelo bem do grupo. Tolera sofrimento em prol do prazer coletivo. Sóbrio. Gula por reconhecimento do sacrifício. É o contra-sete. Parecido com o 9 e o 2.",
    },
    {
      instinct: "Sexual",
      name: "Fascinação / Sugestionabilidade",
      isCountertype: false,
      description:
        "Celestial: gula por coisas de um mundo elevado. Sonhador. Fantasia. Embeleza. O nome 'sugestionabilidade' refere-se ao fato de ele ser um pouco inocente e fácil de hipnotizar. Irreverente e entusiasmado.",
    },
  ],
  practices: [
    {
      m: "Quando agitado, pare e pergunte: 'o que está realmente acontecendo agora?': a velocidade mental é fuga.",
      f: "Quando agitada, pare e pergunte: 'o que está realmente acontecendo agora?': a velocidade mental é fuga.",
    },
    "Permita que as experiências: inclusive as difíceis: realmente te afetem em nível profundo antes de seguir adiante.",
    "Observe onde os sentimentos vivem no corpo: onde mora a tristeza? a ansiedade? esse rastreamento te ancora.",
    "Quando a palavra 'chato' aparecer, investigue: o que estou evitando sentir agora?",
    "Pratique a assimilação completa das experiências: profundidade não é negativismo, é presença verdadeira.",
  ],
  tone: {
    summary: "leve",
    do: "seja leve e entusiasmado; mostre possibilidades e opções; apresente limites como caminho para algo melhor; seja breve e dinâmico.",
    avoid:
      "sermão longo, controle rígido, pessimismo constante, tratá-lo como imaturo, fechar todas as portas de uma vez.",
    typicalPhrases: [
      "Bora!",
      "Já pensou se...?",
      "Vamos sair, vai te fazer bem.",
      "Olha pelo lado bom.",
      "Depois eu vejo isso.",
    ],
    message: "A alegria que você procura lá fora já está aqui, quando você para de fugir.",
  },
};
