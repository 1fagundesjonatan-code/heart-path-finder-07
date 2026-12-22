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
  restartConfirm: "Apagar o seu progresso e o seu resultado só deste aparelho e começar de novo?",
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
  /** Parte fixa do 1º parágrafo; o final depende de o cartão que guarda o resultado estar ligado. */
  lead: "Este mapa só funciona se você responder com verdade, inclusive sobre o que não gosta em si. Não existe tipo melhor ou pior",
  // Texto provisório, a validar com o jurídico junto com o cartão (spec de UX, 8.1 e J6).
  endings: {
    cardOff: ", e ninguém além de você vê as suas respostas.",
    cardOn: ". No final, você decide se quer guardar as suas respostas.",
  },
  paragraphs: [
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

/** Cartão "Seu Mapa Inicial está pronto" (fase 0a, antes do resultado). Spec: docs/agent/assessment-card-ux.md. */
export const saveCard = {
  eyebrow: "Mapa Inicial · Seu resultado",
  title: "Seu Mapa Inicial está pronto.",
  lead: "Guarde o seu resultado. Ele mostra o padrão que mais apareceu nas suas respostas. É um ponto de partida, não um veredito.",
  effort: "Você chegou ao fim das 162 afirmações.",
  values: [
    {
      title: "Guardado para você",
      text: "O resultado fica salvo. Você não precisa refazer as 162 afirmações.",
    },
    {
      title: "Um ponto de partida",
      text: "O teste mostra o padrão que mais apareceu. Quem descobre o seu tipo é você, com o tempo.",
    },
  ],
  fieldsLegend: "Seus dados",
  fieldsNote: "Todos os campos são obrigatórios.",
  fields: {
    fullName: {
      label: "Seu nome",
      hint: "Como você gosta de ser chamado. Pode ser só o primeiro nome.",
      placeholder: "Ex.: Ana",
    },
    email: {
      label: "E-mail",
      hint: "Identifica o seu cadastro. Não enviamos novidades sem a sua permissão.",
      placeholder: "nome@email.com",
    },
    phone: {
      label: "WhatsApp com DDD",
      hint: "Só celular. Use um número seu: é com ele que você entra no app do Guia.",
      placeholder: "(11) 91234-5678",
    },
  },
  errors: {
    fullNameEmpty: "Diga como podemos chamar você.",
    fullNameShort: "O nome precisa ter pelo menos 2 letras.",
    fullNameLong: "Use até 120 caracteres.",
    emailEmpty: "Informe o seu e-mail.",
    emailFormat: "Confira o e-mail. Ele precisa ter @ e um endereço completo, como nome@email.com.",
    phoneEmpty: "Informe o número do seu WhatsApp.",
    phoneShort: "Faltam números. Digite o DDD e os 9 dígitos do celular.",
    phoneNotMobile:
      "Este número não parece ser de celular. Informe o celular que você usa no WhatsApp.",
    phoneDdd: "O DDD parece errado. Confira os dois primeiros números.",
    termsRequired: "Aceite os Termos e a Política de Privacidade para guardar o resultado.",
    storageRequired: "Autorize a guarda das suas respostas para guardar o resultado.",
  },
  consent: {
    storageLegend: "Para guardar o seu resultado",
    storageLegendTag: "Obrigatório",
    terms: {
      before: "Li e aceito os ",
      termsLink: "Termos de Uso",
      between: " e a ",
      privacyLink: "Política de Privacidade",
      after: ".",
      newTab: "(abre em nova aba)",
      help: (support: string) => `Para apagar ou corrigir seus dados, fale com ${support}.`,
    },
    storage: {
      label:
        "Autorizo o The Self Map a guardar minhas respostas e meu resultado do Eneagrama. São dados sensíveis sobre a minha personalidade.",
      help: "Não compartilhamos as suas respostas com a equipe sem a sua permissão.",
    },
    optionalLegend: "Opcional",
    aiMemory: {
      label: "Quero que o Guia lembre das nossas conversas e use o resultado do meu Mapa Inicial.",
      help: "O Guia é a inteligência artificial do The Self Map, com quem você conversa por voz e por WhatsApp. Sem esta caixa, ele conversa com você, mas não guarda memória nem conhece o seu resultado. A gravação de cada ligação é um aviso à parte, no app.",
    },
    marketing: {
      label: "Quero receber novidades e conteúdos do The Self Map por e-mail.",
      help: "Você cancela quando quiser.",
    },
  },
  actions: {
    submitSave: "Guardar e ver meu resultado",
    retry: "Tentar de novo",
    submitting: "Guardando o seu resultado",
    skip: "Ver meu resultado sem guardar",
    skipHelp:
      "Não guardamos as suas respostas nem os seus dados. O resultado fica só neste aparelho.",
    skipHelpPreviousSaved:
      "Não guardamos estas respostas. O resultado que você guardou antes continua valendo para o Guia.",
  },
  summaryHint: "Você vê o resultado agora.",
  status: {
    slow: "Ainda guardando. Pode levar alguns segundos.",
    saved: "Resultado guardado.",
  },
  alerts: {
    network:
      "Não foi possível guardar agora. A sua conexão parece ter caído. O seu resultado não se perdeu: está salvo neste aparelho. Tente de novo.",
    rateLimit:
      "Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo. Se preferir, veja o resultado sem guardar.",
    invalid: "Confira os seus dados e tente de novo.",
    generic:
      "Algo deu errado do nosso lado. Tente de novo em instantes. O seu resultado não se perdeu.",
  },
  resultBanner: {
    saved: "Resultado guardado.",
    offer: "Quer guardar este resultado? Você não precisa refazer o teste.",
    offerAction: "Guardar meu resultado",
  },
} as const;

export const resultAccess = {
  continueLabel: "Ver meu resultado",
  meta: "Seu resultado está pronto e fica só neste aparelho.",
  metaSaved: "Seu resultado está guardado neste aparelho.",
} as const;

export const restartDialog = {
  unsaved:
    "Refazer apaga este resultado só neste aparelho. Como ele não foi guardado, você perde essa leitura.",
  saved:
    "Refazer apaga este resultado só neste aparelho. O que você já guardou continua valendo para o Guia, até você guardar um novo resultado.",
  legacy: "Seu resultado atual não fica salvo. Ao refazer, ele será perdido.",
} as const;

export const eraseDevice = {
  action: "Apagar deste aparelho",
  title: "Apagar o resultado deste aparelho?",
  unsaved:
    "Isso apaga o resultado só neste aparelho. Como ele não foi guardado, você perde essa leitura.",
  saved:
    "Isso apaga o resultado só neste aparelho. O que você guardou no The Self Map continua guardado.",
  cancel: "Manter",
  confirm: "Apagar",
  announcement: "Resultado apagado deste aparelho.",
} as const;
