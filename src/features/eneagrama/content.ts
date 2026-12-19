/** Textos da capa (Mapa Inicial), do lembrete e dos avisos do teste. Todo conteúdo editorial fica aqui. */
import type { Emphasized } from "@/features/landing/content";

/** Foto que o dono sobe em public/brand/. Enquanto não existe, o círculo mostra as iniciais. */
export const CREATOR_PHOTO_SRC = "/brand/jonatan-fagundes.jpg";

export const hero = {
  eyebrow: "Mapa Inicial · Teste de Eneagrama",
  title: {
    before: "Descubra as ",
    emphasis: "motivações",
    after: " que fazem você reagir do jeito que reage.",
  } satisfies Emphasized,
  /** Versão curta, usada só em telas muito estreitas para o título não passar de 4 linhas. */
  titleShort: {
    before: "Descubra ",
    emphasis: "o que faz",
    after: " você reagir do jeito que reage.",
  } satisfies Emphasized,
  tagline: "Seu Mapa Inicial começa aqui.",
  subtitle:
    "Por trás de cada reação existe uma armadura: uma forma que você construiu para se proteger. Em 162 afirmações, você vai ver qual é a sua.",
  startLabel: "Começar meu mapa",
  continueLabel: "Continuar meu mapa",
  restartLabel: "Recomeçar do zero",
  restartConfirm: "Apagar suas respostas salvas e começar de novo?",
  restartConfirmAction: "Apagar e recomeçar",
  restartCancel: "Cancelar",
  meta: (total: number) =>
    `${total} afirmações · 15–25 min · Gratuito · Você pode pausar e continuar depois`,
  savedMeta: (nextQuestion: number, total: number) =>
    `Você parou na afirmação ${nextQuestion} de ${total}`,
  savedNote: "O progresso fica salvo só neste aparelho.",
} as const;

export const honesty = {
  title: "Antes de começar: seja radicalmente honesto.",
  paragraphs: [
    "Este mapa só funciona se você responder com verdade, inclusive sobre o que não gosta em si. Não existe tipo melhor ou pior, e ninguém além de você vê as suas respostas.",
    "Responda pensando em como você foi na maior parte da sua vida adulta, e não em como está nesta fase ou em como gostaria de ser.",
    "Na dúvida, escolha a primeira resposta que vier. O primeiro impulso costuma ser o mais honesto.",
  ],
} as const;

export const discoveries = {
  eyebrow: "O que você vai descobrir",
  items: [
    {
      number: "01",
      title: "Sua motivação central",
      text: "O que move as suas escolhas, mesmo quando você não percebe.",
    },
    {
      number: "02",
      title: "Sua armadura",
      text: "A forma que você construiu para se proteger, e como ela assume o comando.",
    },
    {
      number: "03",
      title: "Seu caminho de crescimento",
      text: "Para onde você vai quando está bem, para onde cai sob pressão, e a pontuação dos nove tipos.",
    },
  ],
} as const;

export const resultPreview = {
  title: "Seu resultado vai além de um número.",
  badge: "Seu Mapa completo",
  alt: "Exemplo ilustrativo do resultado do Mapa Inicial",
} as const;

export const sampleStatement = {
  title: "Veja como funciona",
  hint: "Exemplo de demonstração: nada é salvo e esta resposta não conta no seu mapa.",
  text: "Prefiro planejar o meu dia antes de começar.",
} as const;

export const highlightQuote = "162 afirmações. Porque você não cabe em 10 perguntas.";

export const creator = {
  title: "Quem Criou o The Self Map",
  initials: "JF",
  paragraphs: [
    "Jonatan Fagundes é o fundador do The Self Map. Estuda Psicanálise e Filosofia, tem formação em Eneagrama Avançado, Hipnoterapia, Análise Comportamental e Programação Neurolinguística (Practitioner em PNL).",
    "Cada uma dessas áreas olha o ser humano de um ângulo diferente. A Psicanálise olha para o que está escondido e a Filosofia, para as grandes perguntas. O Eneagrama mostra as motivações profundas e a Análise Comportamental, o jeito de agir. A Hipnoterapia e a PNL trazem ferramentas para mudar padrões.",
    "O The Self nasceu da convicção de que autoconhecimento não é teoria para guardar na estante. É prática, algo que se faz no dia a dia. A proposta é ajudar você a ver com clareza quem você é, por que reage como reage e o que pode mudar a partir disso. Ative o observador!!!",
  ],
  photoAlt: "Jonatan Fagundes",
} as const;

export type Testimonial = { quote: string; author: string };

/** Depoimentos reais entram aqui. Lista vazia = seção oculta. */
export const testimonials: readonly Testimonial[] = [];

export const finalCta = {
  title: "Pronto para se ver com honestidade?",
} as const;

export const reminder = {
  title: "Um último lembrete.",
  body: "Responda como você é, não como gostaria de ser. Pense na maior parte da sua vida adulta. Não há respostas certas, só você se aproximando de si.",
  action: "Entendi, vamos lá",
} as const;

export const quizNotices = {
  third: "Um terço do seu mapa. Continue sendo honesto.",
  twoThirds: "Dois terços. Seu mapa já está tomando forma.",
  last: "Última afirmação. Seu Mapa Inicial está pronto para ser revelado.",
  firstImpulse: "Lembrete: sua primeira resposta costuma ser a mais verdadeira.",
} as const;
