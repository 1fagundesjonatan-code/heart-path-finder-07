import type { TypeContent } from "@/features/mapas/reference/schema";

export const type1: TypeContent = {
  number: 1,
  slug: "tipo-1-reformador",
  officialName: "O Reformador",
  center: "Inteligência Prática",
  animal: "Formiga",
  cards: {
    armor: {
      term: "O fiscal interno",
      line: "O fiscal interno que transforma raiva em correção.",
    },
    desire: {
      term: "Ter integridade",
      line: {
        m: "Ser bom, íntegro, correto",
        f: "Ser boa, íntegra, correta",
      },
    },
    fear: {
      term: {
        m: "Ser mau, corrupto, malvado ou falho",
        f: "Ser má, corrupta, malvada ou falha",
      },
      line: {
        m: "Ser mau, corrupto, defeituoso",
        f: "Ser má, corrupta, defeituosa",
      },
    },
    virtue: {
      term: "Serenidade",
      line: "Aceitar as coisas como são, sem exigir que cumpram o seu padrão; o fiscal descansa e a raiva vira calma",
    },
    passion: {
      term: "Ira / Ressentimento",
      line: "Reprimida, volta como irritabilidade e criticismo",
    },
    fixation: {
      term: "Irritabilidade e Ressentimento",
      line: "Ressentimento, perfeccionismo",
    },
    defense: {
      term: "Repressão da raiva",
      line: "Sente raiva, mostra calma e correção",
    },
  },
  virtueAlsoCalled: null,
  arrowsGain:
    "Ao crescer ganha leveza, alegria, sobriedade; sob estresse aparecem melancolia/inveja.",
  growthText:
    'ganha leveza, espontaneidade e prazer; aceita que "bom o suficiente" é bom. Relaxa a rigidez, acessa a espontaneidade, a alegria e a capacidade de jogar. Desenvolve compaixão em vez de julgamento. A vida pode ser boa mesmo imperfeita.',
  stressText: {
    m: 'sente-se incompreendido, cai em melancolia e autopiedade, "ninguém faz o que eu faço". Afunda na melancolia, a autocobrança se intensifica. A rigidez aumenta e a autocrítica torna-se paralisante.',
    f: 'sente-se incompreendida, cai em melancolia e autopiedade, "ninguém faz o que eu faço". Afunda na melancolia, a autocobrança se intensifica. A rigidez aumenta e a autocrítica torna-se paralisante.',
  },
  alertSignal:
    "A sensação de uma imensa obrigação pessoal: tudo depende de mim e precisa ser feito corretamente agora.",
  redFlag:
    "Medo de que seus ideais sejam, na verdade, errados e contraproducentes: tudo que fez foi em vão.",
  centralQuestion: "Estou buscando perfeição ou integridade? Qual a diferença para mim agora?",
  states: {
    command: {
      m: "intolerante, punitivo, obsessivo com o erro alheio e próprio, pode ser cruel em nome do certo.",
      f: "intolerante, punitiva, obsessiva com o erro alheio e próprio, pode ser cruel em nome do certo.",
    },
    auto: {
      m: 'organizado, crítico, tenso, "deveria" o tempo todo, raiva que vaza em sarcasmo.',
      f: 'organizada, crítica, tensa, "deveria" o tempo todo, raiva que vaza em sarcasmo.',
    },
    conscious: {
      m: "sábio, sereno, ético sem rigidez; aceita a imperfeição e inspira pelo exemplo.",
      f: "sábia, serena, ética sem rigidez; aceita a imperfeição e inspira pelo exemplo.",
    },
  },
  wings: [
    {
      code: "1w9",
      description: {
        m: "Mais contido, idealista.",
        f: "Mais contida, idealista.",
      },
    },
    {
      code: "1w2",
      description: {
        m: "Mais caloroso, militante.",
        f: "Mais calorosa, militante.",
      },
    },
  ],
  subtypes: [
    {
      instinct: "Autopreservação",
      name: "Preocupação / Ansiedade",
      isCountertype: false,
      description:
        "O verdadeiro perfeccionista dos três. Expressa a ira pelo trabalho duro rumo à perfeição de si mesmo. A emoção mais reprimida é a ira. Crítico interno mais forte. Detalhista. Organização como fim em si mesma.",
    },
    {
      instinct: "Social",
      name: "Inadaptabilidade / Não Adaptabilidade",
      isCountertype: false,
      description:
        "Inconsciente, considera-se perfeito; expressa a ira focando um modelo perfeito. Mentalidade de professor com senso inconsciente de superioridade. Aristocrático: superioridade moral.",
    },
    {
      instinct: "Sexual",
      name: "Fervor / Cio",
      isCountertype: true,
      description:
        "Centra-se em aperfeiçoar os outros. É o único Tipo 1 com ira mais explícita. Mais reformador que perfeccionista. O mais ciumento dos 27 subtipos. Moralismo. Neurose corretiva.",
    },
  ],
  practices: [
    "Observe e nomeie o crítico interno sem obedecer cegamente a ele: a percepção neutra já é transformadora.",
    "Aprenda a não ultrapassar os próprios limites: dizer não é um ato de integridade, não de preguiça.",
    "Reserve tempo semanal para diversão sem finalidade produtiva: prazer é tão legítimo quanto responsabilidade.",
    "Deixe os outros ajudarem: compartilhar responsabilidade não é falhar, é confiar.",
    "Reconheça e assimile a raiva sem reprimi-la: pergunte: 'O que essa irritação está me dizendo?'",
    "Práticas corporais regulares (massagem, yoga, alongamento) para aterrar a energia e sair da cabeça.",
  ],
  tone: {
    summary: "preciso",
    do: "seja claro, preciso e coerente; reconheça o esforço e a ética dele; mostre o critério por trás do que você propõe; admita erros sem rodeio.",
    avoid:
      'improviso desleixado, promessas que não cumpre, ironia sobre o perfeccionismo dele, dizer "relaxa" sem validar o porquê da tensão.',
    typicalPhrases: [
      "Não estou bravo.",
      "Se é para fazer, que seja direito.",
      "Deixa que eu faço, é mais rápido.",
      "Isso não está certo.",
      "Eu deveria ter...",
    ],
    message: "Você não precisa ser perfeito para ser bom. Integridade não é ausência de erro.",
  },
};
