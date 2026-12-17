# Jornada do usuário: do Instagram ao WhatsApp e ao app

- Autoria: UX Designer
- Data: 2026-12-16
- Status: proposta para decisão do Jonatan; o arquiteto valida a parte técnica em paralelo; o jurídico valida os textos de consentimento
- Escopo: jornada, telas e copy. Não há código do app aqui.

> [!warning] Conflito com o ADR 0012
> O [ADR 0012](../adr/0012-identidade-do-cliente-otp-e-contato-unico.md) propõe conta por código de 6 dígitos no e-mail (Resend) e descarta link mágico. O pedido do Jonatan inverte isso: sem Resend, o WhatsApp prova o telefone e o link pessoal autentica. Esta jornada assume a decisão nova. O ADR precisa ser substituído pelo arquiteto. Os dois descartes do ADR viram requisitos aqui: a "prova de cookie" cai (o telefone é a chave) e o problema do navegador interno do Instagram só existe no caminho site-primeiro (tratado no fluxo A).

## 1. Princípios aplicados

Referências são de padrão de design, não de resultado de empresas. Nenhum número de terceiros é citado.

| Princípio | Padrão de referência | Como vira decisão aqui |
|---|---|---|
| Tempo até o "aha" | Produtos que definem um momento de ativação e cortam tudo que fica antes dele | Aha = a pessoa se sentir compreendida em voz pelo Guia usando algo do próprio Mapa. Tudo entre o Instagram e a 1ª sessão de voz é medido em minutos e cortado quando não ajuda |
| Valor antes do cadastro | "Experimente antes de criar conta" (apps de idiomas deixam começar a lição antes do perfil) | O Guia dá a 1ª reflexão útil no WhatsApp e o Mapa começa sem formulário. Cadastro só aparece quando há algo a guardar |
| Cadastro progressivo (progressive profiling) | Pedir um dado por vez, no momento em que ele tem utilidade visível | Telefone: já vem. Nome: pré-preenchido. E-mail: opcional e só por último. Microfone: no instante da 1ª sessão. Notificação: depois do 1º compromisso |
| Login sem senha | Link de login por e-mail (Slack, Notion e outros), aqui trocado por link no WhatsApp | O link pessoal de uso único vem do canal que já provou a identidade. Nada de senha nem código |
| Um canal de identidade | Telefone como identidade, como em apps de mensagem | O número do WhatsApp é a chave única de Guia, site e app. Site e Instagram convergem para ele |
| Deferred deep link | Universal Links (iOS), App Links e Play Install Referrer (Android), provedores como Branch e AppsFlyer. O Firebase Dynamic Links foi descontinuado em 2025 | O link funciona como web hoje. Quando o app existir, abre o app ou leva à loja e continua de onde parou. Ver 2.5 e decisão D6 |
| Permissão em contexto | Diretrizes de plataforma recomendam pedir permissão quando o recurso é usado, com um "pré-aviso" antes do diálogo do sistema | Microfone com tela de explicação própria. No iOS o diálogo do sistema só aparece uma vez, então a explicação vem antes |
| Convite contextual | Convidar no momento de pico de valor, não no onboarding | Indicação só depois da 1ª sessão boa |
| Retenção por continuidade, não por culpa | Retomar de onde parou em vez de punir ausência | Sem streak punitivo. O Guia retoma o compromisso ("Na semana passada você ia...") |
| Métrica norte única | Uma métrica que mede valor entregue, não acesso | Ver seção 6 |

### Regras de ouro desta jornada

| Regra | Medida |
|---|---|
| Do toque no link até a 1ª afirmação do Mapa | no máximo 3 toques depois do link |
| Campos digitados no 1º acesso | 1 obrigatório (nome, já preenchido) e 1 opcional (e-mail) |
| Senha, código, captcha | nenhum |
| Instalar o app antes de ter valor | nunca. O app é convite, não porta |
| Pedir ajuda em crise | sempre visível, sem login |

### Contexto da pessoa no app

"O app já tem o contexto da pessoa" é entregue em três pontos: (1) boas-vindas com o nome; (2) tela de abertura do Mapa com "O que eu já sei de você" (1 frase gerada pelo Guia a partir da conversa, editável por ela); (3) abertura da sessão de voz citando o Mapa. A frase de contexto nunca aparece antes de a pessoa confirmar o cadastro, porque o link pode ter sido encaminhado (ver fluxo D).

## 2. Mapa da jornada por estágios

Visão geral dos caminhos de entrada, todos desembocando no mesmo cadastro:

```mermaid
flowchart TD
  IG[Instagram: bio, DM, Reels] -->|wa.me com frase pronta| WA[Conversa no WhatsApp]
  IG -->|link da bio| SITE[Site: Mapa Inicial anônimo]
  SITE -->|Continuar no WhatsApp, mensagem com código TS-| WA
  WA -->|Guia gera link pessoal, uso único, 15 min| LINK[Abrir link]
  LINK --> CAD[Boas-vindas + cadastro mínimo]
  CAD --> MAPA[Mapa Inicial]
  MAPA --> RES[Resultado]
  RES --> VOZ[1ª sessão de voz: aha]
  VOZ --> HAB[Hábito: compromisso, lembrete, retorno]
  HAB --> IND[Indicação]
  HAB -.->|sumiu| REAT[Reativação no WhatsApp]
  REAT -.-> HAB
```

Legenda das fases de entrega:

| Fase | Situação | O link do Guia faz |
|---|---|---|
| A | App ainda fora das lojas | Abre a mesma experiência no navegador do celular (web) |
| B | App nas lojas | Universal/App Link abre o app; sem app, leva à loja e, ao instalar, continua de onde parou |

### Estágio 1. Descoberta (Instagram)

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Entender se isso é para ela e dar um primeiro passo sem compromisso |
| O que vê | Reel/carrossel do @theself.map; bio com 2 botões: "Fazer o Mapa Inicial" e "Falar com o Guia" |
| Sistema | Link da bio com 2 destinos. "Falar com o Guia" é `wa.me/5547991258170` com frase pronta. Atribuição por frase distinta por origem (bio, DM, anúncio) |
| Dados | Origem (campanha/frase). Nada pessoal |
| Mensagem pronta (pré-preenchida) | Bio: "Oi, Guia! Vim do Instagram e quero conhecer o Mapa Inicial." Reel específico: "Oi, Guia! Vim do vídeo sobre {tema}." |
| Métrica | Cliques na bio por destino; mensagens iniciadas por origem |
| Abandono | Desconfiança de "IA no WhatsApp". Mitigação: bio e highlight já dizem "O Guia é uma IA. Nos áudios usa a voz do Jonatan, mas não é ele" |

### Estágio 2. Primeira conversa no WhatsApp

Objetivo do estágio: entregar uma reflexão útil sem cadastro. Convite só depois do 1º valor.

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Ser ouvida e ver se o Guia é útil |
| O que vê | Conversa normal de WhatsApp, texto e áudio |
| Sistema | Cria o contato no CRM pelo número. Guarda o nome do perfil do WhatsApp (se houver). Extrai 1 frase de "motivo" da conversa. Piso de segurança sempre ativo |
| Dados | Telefone, nome do perfil, motivo (frase), origem |
| Gatilho do convite | Duas trocas completas com a pessoa, ou ela perguntar "como faço o Mapa". Nunca na 1ª mensagem |
| Abandono | Resposta genérica ou longa demais. Mitigação: máximo 3 frases por resposta, 1 pergunta por vez, sem lista |

Mensagens exatas:

| Momento | Copy |
|---|---|
| 1ª resposta (com nome do perfil) | "Oi, Ana! Eu sou o Guia The Self, a inteligência artificial do The Self Map. Nos áudios eu uso a voz do Jonatan, mas não sou ele. Posso te chamar de Ana? E me conta: o que te trouxe até aqui hoje?" |
| 1ª resposta (sem nome) | "Oi! Eu sou o Guia The Self, a inteligência artificial do The Self Map. Nos áudios eu uso a voz do Jonatan, mas não sou ele. Como você prefere que eu te chame? E o que te trouxe até aqui hoje?" |
| Aviso de privacidade (1ª conversa, uma vez) | "Ao conversar comigo você aceita a Política de Privacidade: {link_curto}. Se quiser pausar as mensagens, é só escrever SAIR." |
| Reflexão de valor (exemplo) | "Pelo que você contou, parece que você se esforça muito para não decepcionar ninguém. Isso costuma ser uma forma de proteção. Faz sentido para você?" |

### Estágio 3. Convite para o Mapa Inicial

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Saber o que vai fazer, quanto custa (tempo/dinheiro) e se é seguro |
| O que vê | Mensagem do Guia com o link pessoal e a prévia do link (título e imagem genéricos, sem nome nem contexto) |
| Sistema | Gera token de uso único, validade de 15 min para abrir, ligado ao contato. Registra `link_enviado`. Se a pessoa não abrir em 24 h, 1 lembrete dentro da janela, nunca mais |
| Dados | Nenhum novo |
| Métrica | Taxa de abertura do link (abertos / enviados) e tempo até o 1º toque |
| Abandono | "Depois eu vejo" e o link vence. Mitigação: o Guia avisa que é só pedir "me manda o link" e o novo chega na hora |

Copy: seção 5.

### Estágio 4. Abrir o link e confirmar o cadastro (mínimo)

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Entrar logo, sem fricção, e ter certeza de que é seguro |
| O que vê | Tela 2 (boas-vindas) e tela 3 (cadastro), seção 4 |
| Sistema | A abertura do link só mostra a página (GET). O token é consumido quando a pessoa toca "Continuar" (evita que a prévia do WhatsApp ou antivírus queimem o link). Cria sessão no aparelho por 90 dias (renovada a cada uso). Telefone vem do token e fica travado. Envia ao WhatsApp o aviso de segurança de novo acesso (seção 5) |
| Dados coletados | Nome (confirmado), e-mail (opcional, não verificado), 3 consentimentos com data, versão do texto e IP, aparelho/navegador |
| Momento de cada dado | Telefone: já vem. Nome: aqui. E-mail: aqui, opcional, com "Pular". Marketing: aqui, desmarcado |
| Métrica | Link aberto, link consumido, cadastro concluído, tempo na tela de cadastro |
| Abandono | Tela de consentimento densa. Mitigação: 3 caixas curtas com "saiba mais" recolhido; só 2 obrigatórias; botão fixo no rodapé |

### Estágio 5. Mapa Inicial

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Terminar o teste sem se cansar e sem se sentir julgada |
| O que vê | Abertura com "O que eu já sei de você" (editável), depois 162 afirmações com escala A a E, narração opcional na voz do Jonatan, barra de progresso |
| Sistema | Salva cada resposta ao tocar. Se sair e voltar, abre na afirmação seguinte. Se parar por 24 h, 1 lembrete no WhatsApp dentro da janela |
| Dados | Respostas do Mapa (dados sensíveis, ver seção 7) ligadas ao contato |
| Métrica | Mapa iniciado, afirmação em que cada pessoa para (histograma), mediana de minutos, concluído |
| Abandono | 162 afirmações é a maior barreira da jornada. Mitigação: progresso salvo e visível ("afirmação 47 de 162, faltam cerca de {min_restantes} min"); pausa explícita; marcos curtos na voz do Guia a cada bloco ("Você está indo bem. Responda como você é, não como gostaria de ser."); nunca mostrar resultado parcial |

Textos de marco (narração e legenda), 1 por bloco, exemplos:

| Marco | Copy |
|---|---|
| Início | "Não existe resposta certa. Responda pelo que é mais comum em você, mesmo que não seja o que você gostaria." |
| Meio do caminho | "Você já passou da metade. Se quiser parar agora, seu progresso fica salvo." |
| Reta final | "Faltam poucas afirmações. Respire e siga no seu ritmo." |

### Estágio 6. Resultado

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Sentir que o resultado descreve ela e saber o que fazer com isso |
| O que vê | Tela 5: armadura principal em linguagem simples, resultado completo grátis, e CTA único: conversar com o Guia por voz (5 min) |
| Sistema | Calcula e grava o resultado. Dispara no WhatsApp o convite à voz (seção 5). Grava no CRM |
| Dados | Resultado (armadura principal e secundárias) |
| Métrica | Mapa concluído, resultado visualizado até o fim, clique no CTA de voz |
| Abandono | Resultado como "rótulo final" que encerra a conversa. Mitigação: o texto termina em pergunta aberta e o CTA fala em "conversar sobre o seu Mapa", não em "conhecer o app" |

Vocabulário: "Mapa Inicial", "armadura", "padrão de proteção". Nunca "ferida" nem "mito". A palavra "Eneagrama" não aparece em copy pública (ver D8).

### Estágio 7. Primeira sessão de voz (o "aha")

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Ser compreendida e sair com uma clareza nova |
| O que vê | Tela 6 (microfone, pré-aviso) e tela 7 (sessão). A sessão tem 5 minutos sugeridos, sem corte brusco |
| Sistema | Pede o microfone no instante do toque em "Conversar". O Guia abre citando o Mapa e o motivo. No fim, propõe 1 compromisso pequeno e pede a avaliação de 1 toque. Registra sessão válida |
| Dados | Áudio e transcrição conforme política (retenção definida pelo jurídico), memórias que a pessoa deixar guardar, o compromisso |
| Métrica | Microfone concedido, conexão estabelecida, sessão válida, avaliação "fez sentido" |
| Abandono | Recusa do microfone, falha de conexão, constrangimento de falar. Mitigação: "Prefiro escrever" sempre disponível; reconexão automática com texto de apoio; legenda ligada na 1ª sessão; "Interromper" e "Encerrar" sempre visíveis |

Fala de abertura do Guia (sessão 1, exemplo): "Oi, Ana. Eu sou o Guia, uma inteligência artificial. Estou usando a voz do Jonatan, mas não sou ele. Li o seu Mapa e queria começar por uma coisa que você me contou: o cansaço de agradar todo mundo. Posso começar por aí?"

Fim da sessão (tela de fechamento):

| Elemento | Copy |
|---|---|
| Título | "Sessão encerrada. Foram {n} minutos." |
| Compromisso (editável) | "Um passo pequeno para esta semana: {compromisso}. Está bom assim?" |
| Avaliação (1 toque) | "Essa conversa fez sentido para você?" Opções: "Sim", "Mais ou menos", "Não" |
| Lembrete | "Quer que eu te lembre? Pelo WhatsApp / Por notificação do app / Não precisa" |

### Estágio 8. Hábito (retorno e lembretes)

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Transformar uma conversa boa em mudança pequena e contínua |
| O que vê | Home com "Retomar: {compromisso}", próxima sessão sugerida, "O que o Guia lembra" |
| Sistema | Lembrete no canal escolhido. Fora da janela de 24 h do WhatsApp só vai por template aprovado. Na volta, o Guia retoma o compromisso. Notificação do app só pedida depois do 1º compromisso e só no app nativo |
| Dados | Preferência de canal e horário, consentimento de lembretes |
| Métrica | Sessões na 2ª semana, compromissos retomados, retorno em 7 dias |
| Abandono | Esquecimento e culpa. Mitigação: sem streak punitivo, no máximo 2 lembretes por compromisso, tom neutro ("Sem pressa. Quando quiser, a gente retoma.") |

Para quem usa o app web (fase A): o Guia sugere "adicionar à tela inicial" só após a 2ª sessão, pelo aviso do navegador, em 1 toque.

### Estágio 9. Indicação

| Item | Detalhe |
|---|---|
| Objetivo da pessoa | Ajudar alguém querido sem expor a si mesma |
| O que vê | Depois da 1ª sessão avaliada com "Sim" ou "Mais ou menos", um card discreto: "Conhece alguém que gostaria de fazer o Mapa Inicial?" |
| Sistema | Gera link público de indicação (não pessoal) com código de quem indicou. Destino: o mesmo funil de entrada. Compartilha só o convite; nunca o resultado de ninguém |
| Dados | Código de indicação, contagem de indicações |
| Métrica | Indicações enviadas por pessoa ativa; Mapas concluídos vindos de indicação |
| Abandono | Sensação de "pedido para divulgar". Mitigação: 1 única exibição por sessão avaliada; texto pronto editável; sem recompensa no v1 |

Copy do card: "Se esta conversa te fez bem, você pode mandar o Mapa Inicial para alguém. É grátis e só você vê o seu resultado." Mensagem pronta para a pessoa enviar: "Fiz o Mapa Inicial do The Self Map e gostei da experiência. É grátis, dá para pausar e continuar. Se quiser: {link_indicacao}".

## 3. Fluxos alternativos

| # | Situação | O que acontece | Copy / tela |
|---|---|---|---|
| A | Veio pelo site e fez o Mapa sem WhatsApp | O site mantém o Mapa anônimo (cookie). No resultado, o CTA é "Continuar no WhatsApp". O botão abre `wa.me` com mensagem que traz um código `TS-XXXX` ligado ao teste. A mensagem chegando prova o número e liga o resultado ao contato. O Guia responde já citando o Mapa e envia o link do app | Botão: "Continuar com o Guia no WhatsApp". Mensagem pronta: "Oi, Guia! Acabei de fazer o Mapa Inicial. Meu código: TS-4F9K". Resposta: "Oi, {nome}! Recebi o seu Mapa Inicial. Quer conversar sobre ele por voz? Aqui está o seu link: {link}" |
| B | Já fez o Mapa antes (site ou app) | O Guia reconhece pelo telefone. O link abre direto em "Seu Mapa Inicial" ou na sessão de voz. Refazer o Mapa fica em Configurações (D9) | "Você já tem o seu Mapa Inicial, {nome}. Quer conversar sobre ele em vez de refazer o teste?" |
| C | Link expirado, já usado ou aberto em outro aparelho | Página explica sem culpa e oferece 1 botão que abre o WhatsApp com "Me manda o link". Não pede e-mail nem senha | Título: "Este link já foi usado ou venceu." Texto: "Por segurança, cada link vale uma vez e por pouco tempo. Peça outro ao Guia, leva segundos." Botão: "Pedir novo link no WhatsApp". Rodapé: "Ajuda agora: CVV 188, SAMU 192" |
| D | Link encaminhado a outra pessoa | Quem abrir primeiro consome o link. A tela de boas-vindas mostra só o primeiro nome e o final do telefone para confirmação. O WhatsApp da dona recebe o aviso de novo acesso e pode responder NÃO, o que revoga a sessão e bloqueia o aparelho. Nenhum dado sensível aparece antes de "Sou eu, continuar" | Tela: "Este link é para Ana (WhatsApp final 8170). Você é a Ana?" Botões: "Sou eu, continuar" e "Não sou". "Não sou" leva a "Quer conhecer o Mapa Inicial? Fale com o Guia: {wa.me}" |
| E | Quer usar só no navegador | Permitido sempre. O app nunca é exigido para ter o Mapa e a voz. Convite à instalação aparece só após a 2ª sessão, com "Agora não" | Banner: "Para o Guia te lembrar com notificações, instale o app. Seu progresso continua igual." |
| F | App não instalado (fase B) | O link tenta abrir o app. Sem app, a página oferece "Continuar no navegador" (padrão) e "Instalar o app". Após instalar, o app restaura o contexto: Android pelo Play Install Referrer; iOS por provedor de deferred deep link ou, no v1, pelo atalho "Continuar com o WhatsApp" que pede novo link e abre o app por Universal Link | Tela do app recém-instalado sem contexto: "Quase lá. Toque para o Guia te mandar o seu link." Botão: "Continuar pelo WhatsApp" |
| G | Voltou depois de semanas | Sessão do aparelho ainda válida: abre na Home com "Que bom te ver, {nome}. Faz {n} semanas. Quer retomar de onde parou?". Sessão perdida: botão "Pedir link no WhatsApp". Se a janela de 24 h fechou, a reativação usa template aprovado, no máximo 2 vezes em 14 dias e só para quem aceitou lembretes | Template de reativação na seção 5 |
| H | Pediu SAIR | O Guia confirma e para toda mensagem iniciada por ele (incluindo templates). Dados e app continuam. VOLTAR reativa. Excluir conta e dados é outro caminho, dentro do app | WhatsApp: "Pronto, {nome}. Vou parar de te mandar mensagens. Se quiser voltar, escreva VOLTAR. Seus dados continuam guardados; para apagá-los, use Configurações no app." App: faixa "Você pausou as mensagens no WhatsApp. [Retomar]" |
| I | Sinal de crise em qualquer ponto | WhatsApp: resposta de crise do piso de segurança (CVV 188, SAMU 192) e passagem para humano. App: link "Ajuda agora" em todas as telas; na sessão de voz o card 188/192 é fixo e, se o Guia detectar risco, o card sobe e o Guia fala o aviso. Funciona sem login, inclusive na página de link expirado | Card: ver tela 7 |

Regras de crise:

| Regra | Detalhe |
|---|---|
| Nunca esconder atrás de login | Página de link inválido, tela de boas-vindas e Mapa têm "Ajuda agora" |
| Contato por 1 toque | Botões `tel:188` e `tel:192`, 48 px de altura mínima |
| Convite a humano | "Falar com uma pessoa da equipe" aciona a passagem para humano |
| Sem promessa clínica | O app não promete tratar, diagnosticar nem substituir terapia |

## 4. Wireframes (celular, ~360 px)

Convenções: `[ ]` botão ou caixa, `[x]` caixa marcada, `(trava)` campo travado com ícone de cadeado.

### Tela 1. Mensagem do agente com o link (WhatsApp)

```
+--------------------------------------+
| Guia The Self                  online|
|--------------------------------------|
|                                      |
|  Ana, pelo que você me contou, vale  |
|  olhar o seu padrão de proteção, o   |
|  que eu chamo de armadura. O Mapa    |
|  Inicial mostra isso. É grátis, leva |
|  cerca de {tempo_medio} min e dá     |
|  para pausar.                        |
|                                      |
|  +--------------------------------+  |
|  | [imagem genérica da marca]     |  |
|  | Seu Mapa Inicial               |  |
|  | The Self Map                   |  |
|  | {dominio}/e/Xk3...             |  |
|  +--------------------------------+  |
|  Seu link pessoal. Vale por 15 min.  |
|                                10:42 |
+--------------------------------------+
```

Prévia do link: título e imagem sempre genéricos. Nada de nome, motivo ou resultado.

### Tela 2. Boas-vindas personalizada

```
+--------------------------------------+
|  The Self Map                        |
|                                      |
|            Oi, Ana.                  |
|                                      |
|  O Guia te mandou até aqui para      |
|  continuar a conversa que vocês      |
|  começaram no WhatsApp.              |
|                                      |
|  Este link é para o WhatsApp         |
|  final 8170.                         |
|                                      |
|  [        Sou a Ana, continuar     ] |
|  Não sou a Ana                       |
|                                      |
|  Ajuda agora: CVV 188 | SAMU 192     |
+--------------------------------------+
```

Sem nome de perfil: "Oi! O Guia te mandou até aqui..." e o botão vira "Continuar".

### Tela 3. Confirmação de cadastro (mínima)

```
+--------------------------------------+
|  Confirme seus dados                 |
|                                      |
|  Como você prefere que eu te chame?  |
|  [ Ana                             ] |
|                                      |
|  E-mail (opcional)                   |
|  [ voce@email.com                  ] |
|  Para eu poder te avisar por e-mail  |
|  se algum dia precisar.              |
|                                      |
|  WhatsApp                  (trava)   |
|  [ +55 47 9****-8170               ] |
|  Confirmado pela sua conversa.       |
|                                      |
|  [x] Tenho 18 anos ou mais e li os   |
|      Termos de Uso e a Política de   |
|      Privacidade.                    |
|  [x] Autorizo o Guia a usar meu Mapa |
|      Inicial e minhas conversas para |
|      me acompanhar. Posso ver e      |
|      apagar tudo em "O que o Guia    |
|      lembra".   Saiba mais           |
|  [ ] Quero receber novidades do The  |
|      Self Map. Posso sair quando     |
|      quiser. (opcional)              |
|                                      |
|  [        Criar meu acesso         ] |
|  O Guia é uma inteligência           |
|  artificial. A equipe não lê suas    |
|  conversas.                          |
+--------------------------------------+
```

| Regra | Detalhe |
|---|---|
| Caixas 1 e 2 | Obrigatórias, desmarcadas ao abrir. O botão fica ativo só com as duas marcadas |
| Caixa 3 | Opcional, desmarcada |
| Campo e-mail | `type=email`, `autocomplete=email`, valida o formato, nunca bloqueia |
| Foco | Vai direto ao nome; teclado correto por campo |
| Erro | Mensagem em texto abaixo do campo, ligada por `aria-describedby`, nunca só cor |

### Tela 4. O Mapa (abertura e afirmação)

Abertura:

```
+--------------------------------------+
|  Mapa Inicial                        |
|                                      |
|  O que eu já sei de você             |
|  "Você me contou que se cansa de     |
|  agradar todo mundo."                |
|  [Está certo]  [Corrigir]            |
|                                      |
|  Agora são 162 afirmações. Responda  |
|  pelo que é mais comum em você.      |
|  Pode pausar quando quiser: o        |
|  progresso fica salvo.               |
|                                      |
|  [        Começar o Mapa           ] |
+--------------------------------------+
```

Afirmação:

```
+--------------------------------------+
|  47 de 162          [Pausar]         |
|  [=========-------------------]      |
|                                      |
|  "Costumo dizer sim mesmo quando     |
|   eu queria dizer não."              |
|                                      |
|  [> Ouvir afirmação]                 |
|                                      |
|  [ A  {rótulo A}                   ] |
|  [ B  {rótulo B}                   ] |
|  [ C  {rótulo C}                   ] |
|  [ D  {rótulo D}                   ] |
|  [ E  {rótulo E}                   ] |
|                                      |
|  < Voltar      Ajuda agora           |
+--------------------------------------+
```

Os rótulos A a E usam os mesmos do site atual. Cada opção tem no mínimo 48 px de altura e responde ao toque com marcação imediata (otimista) e avanço em menos de 300 ms.

### Tela 5. Resultado

```
+--------------------------------------+
|  Seu Mapa Inicial está pronto, Ana.  |
|                                      |
|  +--------------------------------+  |
|  | Sua armadura mais provável     |  |
|  | {nome da armadura}             |  |
|  | {2 linhas em linguagem simples}|  |
|  +--------------------------------+  |
|                                      |
|  Como ela te protege                 |
|  Quando ela pesa                     |
|  O que observar esta semana          |
|  [ Ver o resultado completo ]        |
|                                      |
|  [ Conversar com o Guia por voz    ] |
|  [ 5 min, sobre o seu Mapa         ] |
|  Continuar por mensagem no WhatsApp  |
+--------------------------------------+
```

CTA de voz fixo no rodapé. O texto do resultado termina em pergunta aberta, nunca em rótulo fechado.

### Tela 6. Permissão do microfone (pré-aviso)

```
+--------------------------------------+
|                                      |
|            ( microfone )             |
|                                      |
|  Para conversar por voz, o Guia      |
|  precisa ouvir você.                 |
|                                      |
|  - O microfone só fica ligado durante|
|    a sessão, e você vê quando está.  |
|  - Seu áudio serve para a conversa.  |
|    A equipe não ouve.                |
|  - Você pode encerrar quando quiser. |
|  O que acontece com o áudio          |
|                                      |
|  [      Permitir o microfone       ] |
|  [      Prefiro escrever           ] |
+--------------------------------------+
```

Se o sistema negar: tela "Sem acesso ao microfone" com o passo a passo para liberar nas configurações e o botão "Conversar por texto agora". Nunca ficar preso.

### Tela 7. Sessão de voz

```
+--------------------------------------+
|  [IA] Guia, com a voz do Jonatan     |
|       (não é o Jonatan)     [Legenda]|
|                                      |
|                                      |
|             (    ~~~~    )           |
|             (   orbe     )           |
|             (    ~~~~    )           |
|                                      |
|          Estou ouvindo...            |
|                                      |
|  +--------------------------------+  |
|  | "...e foi aí que eu percebi    |  |
|  |  que não queria ir."           |  |
|  +--------------------------------+  |
|                                      |
|  [Mudo]   [ Interromper ]  [Encerrar]|
|                                      |
|  +--------------------------------+  |
|  | Em perigo ou pensando em se    |  |
|  | machucar? Ligue já:            |  |
|  | [CVV 188]   [SAMU 192]         |  |
|  +--------------------------------+  |
+--------------------------------------+
```

| Estado | O que aparece | Anúncio por leitor de tela |
|---|---|---|
| Conectando | Orbe tênue, "Conectando ao Guia..." e botão "Cancelar" | "Conectando" |
| Ouvindo | Orbe respira devagar, "Estou ouvindo..." | "Guia ouvindo" |
| Falando | Orbe anima, legenda ao vivo, botão "Interromper" em destaque | "Guia falando" |
| Pensando | Orbe pulsa curto, "Pensando..." | "Guia pensando" |
| Sinal fraco | "Sinal fraco. Tentando de novo..."; após 10 s, "Continuar por texto" | "Reconectando" |
| Mudo | Ícone cortado, "Seu microfone está desligado" | "Microfone desligado" |
| Interromper | O Guia para de falar na hora e volta a ouvir; a pessoa também pode falar por cima | "Guia interrompido" |
| Encerrar | 1 toque, sem confirmação; abre o fechamento (compromisso, avaliação) | "Sessão encerrada" |
| Crise | O card 188/192 sobe e o Guia fala o aviso; o card original permanece fixo | "Aviso de ajuda urgente" |

O chip "IA" e a linha "com a voz do Jonatan (não é o Jonatan)" ficam sempre no topo. A legenda vem ligada na 1ª sessão e a preferência é lembrada.

### Tela 8. O que o Guia lembra

```
+--------------------------------------+
|  < O que o Guia lembra               |
|                                      |
|  Só você vê isto. A equipe não lê.   |
|                                      |
|  Guardar novas memórias   [ ligado ] |
|                                      |
|  Sobre você                          |
|  +--------------------------------+  |
|  | Você se cansa de agradar todo  |  |
|  | mundo.                         |  |
|  | WhatsApp, 12 dez               |  |
|  | [Corrigir]      [Esquecer]     |  |
|  +--------------------------------+  |
|  Compromissos                        |
|  +--------------------------------+  |
|  | Dizer um não ao Paulo.         |  |
|  | Voz, 14 dez                    |  |
|  | [Corrigir]      [Esquecer]     |  |
|  +--------------------------------+  |
|  Do seu Mapa                         |
|  {resumo do resultado}  [Ver]        |
|                                      |
|  Baixar meus dados                   |
|  Apagar tudo que o Guia lembra       |
|  Excluir minha conta                 |
+--------------------------------------+
```

Cada item mostra a origem (WhatsApp, voz ou Mapa) e a data. "Esquecer" apaga na hora, com opção de desfazer por 8 s (toast) antes de a remoção ser definitiva.

## 5. Copy das mensagens do agente no WhatsApp

Tom do Guia: acolhedor, direto, sem promessas clínicas, no máximo 3 frases, sem emojis. As variações servem para teste A/B. Variáveis: `{nome}`, `{link}`, `{tempo_medio}` (medir no site: mediana de conclusão do Mapa).

### 5.1 Convite ao Mapa Inicial (3 variações)

| ID | Quando usar | Copy |
|---|---|---|
| M1 | Já há motivo na conversa (preferida) | "{nome}, pelo que você me contou, vale olhar o seu padrão de proteção, o que eu chamo de armadura. O Mapa Inicial mostra isso. É grátis, leva cerca de {tempo_medio} minutos e você pode pausar e continuar depois. Seu link pessoal: {link}" |
| M2 | Conversa curta, pessoa objetiva | "Quer descobrir qual armadura você usa mais? O Mapa Inicial é grátis, dá para ouvir as afirmações em voz e o progresso fica salvo. Seu link: {link}" |
| M3 | Pessoa hesitante (pede permissão primeiro) | "Posso te mandar o Mapa Inicial? É o ponto de partida para eu te acompanhar melhor. Se quiser, responda SIM e eu envio o seu link pessoal." |

### 5.2 Convite ao app e à sessão de voz (3 variações)

| ID | Quando usar | Copy |
|---|---|---|
| A1 | Logo após o resultado do Mapa (preferida) | "Seu Mapa está pronto, {nome}. Agora dá para a gente conversar sobre ele por voz, uns 5 minutos já valem. Abra por aqui, já com o seu Mapa e o que você me contou: {link}. Lembrando: sou o Guia, uma inteligência artificial. Uso a voz do Jonatan, mas não sou ele." |
| A2 | Pessoa que prefere falar a digitar (manda áudio) | "Notei que você gosta de falar. Pelo app a gente conversa por voz, com mais calma do que por aqui. Seu link: {link}" |
| A3 | Pessoa que terminou o Mapa e não abriu a voz em 24 h | "{nome}, que tal 5 minutos de conversa por voz sobre o seu resultado? Toque aqui: {link}. Se preferir seguir por mensagem, também tudo bem." |

Fase B (app nas lojas): a mesma copy, sem mudar, porque o link decide web, app ou loja.

### 5.3 Pedido de novo link

| Situação | Copy |
|---|---|
| Pessoa escreve "me manda o link" (ou equivalente) | "Claro, {nome}. Aqui está um link novo: {link}. Ele vale por 15 minutos e abre uma vez só. Se não abrir, é só me chamar." |
| 2º pedido em menos de 5 min (limite de segurança) | "Acabei de te enviar um link há pouco. Procure acima na conversa. Se ele já venceu, me chama de novo daqui a alguns minutos." |
| Pessoa pausada com SAIR que pede o link | "Aqui está o seu link, {nome}: {link}. Continuo sem te mandar mensagens por conta própria. Para voltar a receber, escreva VOLTAR." |

### 5.4 Segurança, lembretes e reativação

| Momento | Dentro da janela de 24 h? | Copy |
|---|---|---|
| Novo acesso por link (aviso) | Sim | "Seu acesso ao The Self Map foi aberto agora. Se não foi você, responda NÃO e eu bloqueio o acesso." |
| Mapa parado há 24 h | Sim (se ainda aberta) | "{nome}, seu Mapa ficou salvo na afirmação {n}. Quando quiser continuar, é só pedir o link." |
| Lembrete de compromisso (template utilitário) | Não, precisa template | "Oi, {{1}}. Você combinou de {{2}}. Como foi? Se quiser conversar, responda aqui." A resposta da pessoa reabre a janela e o Guia envia o link livremente |
| Reativação suave (template, só para quem aceitou lembretes) | Não, precisa template | "Oi, {{1}}. Faz um tempo que a gente não conversa. Sem pressa: se quiser retomar de onde parou, responda aqui." |
| Confirmação de SAIR | Sim | "Pronto, {nome}. Vou parar de te mandar mensagens. Se quiser voltar, escreva VOLTAR. Seus dados continuam guardados; para apagá-los, use Configurações no app." |

Os dois templates acima precisam de aprovação da Meta e da categoria correta (utilitária ou de marketing); ver seção 7.

## 6. Métricas

### 6.1 North star (hipótese)

**Pessoas com sessão significativa por semana.** Definição: número de pessoas distintas que, na semana (segunda a domingo, horário de Brasília), tiveram pelo menos 1 sessão de voz válida com o Guia.

Sessão válida: duração de 3 min ou mais, com pelo menos 3 falas da pessoa, sem encerramento por falha técnica. A sessão válida mede conversa de fato, não abertura de tela.

Métrica de apoio do "aha": **tempo até o aha**, mediana de horas entre a 1ª mensagem no WhatsApp e o fim da 1ª sessão válida. Qualidade do aha: percentual de "Sim" na pergunta "Essa conversa fez sentido para você?".

### 6.2 Funil (para o admin)

Todos os eventos usam o contato (telefone) como chave, são append-only e não guardam conteúdo de conversa. Dimensões em todos: origem (`ig_bio`, `ig_dm`, `ig_reel`, `site`, `indicacao`), fase (`web` ou `app`), dispositivo.

| # | Etapa | Evento | Definição exata |
|---|---|---|---|
| 1 | Clique de entrada | `entrada_clique` | Clique na bio, no botão do site ou no `wa.me`, quando rastreável |
| 2 | Conversa iniciada | `whatsapp_primeira_mensagem` | 1ª mensagem recebida de um número novo |
| 3 | Engajada | `conversa_engajada` | 2 ou mais mensagens da pessoa |
| 4 | Link enviado | `link_enviado` | Token gerado e mensagem entregue (tipo: mapa, app, reenvio) |
| 5 | Link aberto | `link_aberto` | Página carregada (GET), mesmo sem consumir |
| 6 | Link consumido | `link_consumido` | Toque em "Continuar" e sessão criada |
| 7 | Cadastro concluído | `cadastro_concluido` | Nome e 2 consentimentos obrigatórios gravados |
| 8 | Mapa iniciado | `mapa_iniciado` | 1ª afirmação respondida |
| 9 | Mapa concluído | `mapa_concluido` | 162 respostas gravadas |
| 10 | Resultado visto | `resultado_visto` | Resultado exibido e rolado até o fim |
| 11 | Voz iniciada | `voz_iniciada` | Microfone concedido e conexão estabelecida |
| 12 | Sessão válida | `sessao_valida` | Regra da seção 6.1 |
| 13 | Aha confirmado | `aha_confirmado` | Avaliação "Sim" ou "Mais ou menos" |
| 14 | Compromisso criado | `compromisso_criado` | Compromisso aceito no fim da sessão |
| 15 | Retorno 7 dias | `retorno_d7` | Nova sessão válida ou mensagem da pessoa entre os dias 2 e 7 após a 1ª sessão válida |
| 16 | Indicação enviada | `indicacao_enviada` | Toque em compartilhar no card de indicação |

Eventos de apoio: `link_expirado`, `link_reenviado`, `cadastro_email_preenchido`, `mic_negado`, `voz_falha_conexao`, `crise_card_exibido`, `sair_recebido`, `voltar_recebido`, `memoria_apagada`, `reativacao_enviada`.

Conversões a acompanhar: 5 sobre 4 (abertura), 7 sobre 6 (cadastro), 9 sobre 8 (conclusão do Mapa, a mais crítica), 12 sobre 10 (virada para a voz), 15 sobre 12 (hábito). Para a conclusão do Mapa, também o histograma de em qual afirmação cada pessoa para.

### 6.3 Metas iniciais (todas HIPÓTESE, para rever depois das primeiras 100 pessoas)

| Etapa | Meta inicial (hipótese) | Observação |
|---|---|---|
| Abertura do link (5 sobre 4) | 70% | Link pessoal enviado dentro da conversa |
| Cadastro (7 sobre 6) | 85% | Tela mínima |
| Conclusão do Mapa (9 sobre 8) | 40% | 162 afirmações, maior risco |
| Resultado para voz iniciada (11 sobre 10) | 35% | Depende do CTA e do microfone |
| Sessão válida entre quem iniciou a voz (12 sobre 11) | 80% | |
| Aha "Sim" ou "Mais ou menos" | 70% das sessões válidas | |
| Retorno em 7 dias (15 sobre 12) | 30% | |
| Tempo até o aha (mediana) | menor que 48 h | Mapa longo puxa para cima |

## 7. Decisões e dependências

### 7.1 Decisões do Jonatan (com recomendação)

| # | Decisão | Recomendação | Motivo |
|---|---|---|---|
| D1 | E-mail no cadastro: obrigatório ou opcional? | Opcional e não verificado. Passa a obrigatório quando houver e-mail transacional | Sem Resend, o e-mail não entrega valor imediato à pessoa. Pedir como obrigatório só reduz conversão. Não prometer "cópia do Mapa por e-mail" enquanto não existir |
| D2 | Validade do link e da sessão | Link: 15 min, uso único. Sessão no aparelho: 90 dias com renovação a cada uso | Equilíbrio entre segurança e fricção. Quem perde a sessão resolve em 1 mensagem |
| D3 | Aviso de novo acesso no WhatsApp | Sim, sempre | Barato e cobre o risco do link encaminhado |
| D4 | 1ª sessão de voz guiada de 5 min | Sim, com 1 compromisso pequeno no fim | Reduz o medo de "falar com uma IA", melhora a chance do aha |
| D5 | Oferecer voz antes do Mapa para quem desiste no teste | Não no v1; medir antes. Se o histograma mostrar queda forte, testar "conversar agora, Mapa depois" | 162 afirmações é a maior barreira, mas o Mapa é o contexto que dá valor à voz |
| D6 | Deferred deep link (fase B) | v1: Android com Play Install Referrer e iOS pelo atalho "Continuar pelo WhatsApp". Provedor externo só se a perda no iOS justificar | Simplicidade; o WhatsApp já é o canal de recuperação |
| D7 | Domínio e formato do link | Subdomínio próprio do app (por exemplo `app.` + domínio da marca) e rota curta `/e/{token}`; token sem dados pessoais | Confiança visual e Universal Link no mesmo domínio |
| D8 | Palavra "Eneagrama" em copy pública | Não usar. Falar "Mapa Inicial" e "armadura" | Decisão de marca já registrada para o Instagram; confirmar que vale para o app e o site |
| D9 | Refazer o Mapa | Permitir depois de 30 dias, guardando o histórico | Evita refazer por ansiedade e mantém a linha do tempo |
| D10 | Reativação fora da janela | Máximo 2 por 14 dias, só para quem aceitou lembretes, depois silêncio | Respeita a pessoa e a política de templates |
| D11 | Streaks e contadores de culpa | Não usar | Contraria o tom acolhedor e o tema da armadura de agradar |
| D12 | Indicação com recompensa | Não no v1 | Primeiro validar se a pessoa quer indicar |
| D13 | Substituir o ADR 0012 | Sim, pelo arquiteto, registrando link pessoal no lugar de OTP por e-mail | Conflito descrito no topo |

### 7.2 Depende do jurídico

| # | Ponto | Por quê |
|---|---|---|
| J1 | Textos finais dos 3 consentimentos e da caixa "saiba mais" | Mapa, voz e memória são dados sensíveis (LGPD, art. 11); pede consentimento específico e destacado |
| J2 | Base legal do que for além do consentimento (lembretes de compromisso, segurança) | Definir o que é funcional e o que é marketing |
| J3 | Frase "a equipe não lê suas conversas" | Precisa conciliar com passagem para humano, revisão de abuso e incidentes. Hoje está no copy como regra dada, sujeita a ajuste |
| J4 | Retenção de áudio e transcrições; "O que acontece com o áudio" | Texto da tela do microfone |
| J5 | Transferência internacional de dados (provedores de IA e voz) | Cláusulas e aviso na política |
| J6 | Idade: autodeclaração de 18 anos basta? | Define se há verificação adicional |
| J7 | Marketing: opt-in e categoria dos templates (utilitário x marketing) | Necessário para reativação; conferir também a política da Meta para agentes de IA no WhatsApp Business |
| J8 | Aviso de que o Mapa e o Guia não são diagnóstico nem terapia | Texto permanente na política e nos termos, resumo na tela do resultado |
| J9 | Exclusão, portabilidade e canal do encarregado | Botões "Baixar meus dados", "Apagar tudo" e "Excluir minha conta" |
| J10 | Uso da voz clonada do Jonatan | Termo de autorização do Jonatan e aviso permanente ao usuário (já previsto: "não é o Jonatan") |

### 7.3 Pontos a alinhar com o arquiteto

| Ponto | Necessidade da jornada |
|---|---|
| Token de link | Consumo só por ação explícita (POST), não por GET, por causa de prévias e antivírus |
| Revogação | Resposta NÃO revoga a sessão criada pelo link |
| Frase de contexto | Gerada pelo Guia, 1 frase, editável, guardada como memória do contato |
| Código `TS-` do site | Reaproveitar a mecânica de código do fluxo A para ligar o Mapa anônimo ao telefone |
| Prévia do link | Título e imagem fixos, sem dados pessoais |
| Limite de reenvio | 1 link a cada 5 min por contato e teto diário |

## 8. Próximos passos de design

| Ordem | Entrega | Dono |
|---|---|---|
| 1 | Validar esta jornada e responder D1 a D13 | Jonatan |
| 2 | Alta fidelidade das telas 2, 3 e 7 (as de maior risco) | UX Designer |
| 3 | Protótipo clicável das telas 2 a 5 para testar com 5 pessoas do Instagram antes de implementar | UX Designer |
| 4 | Texto jurídico final dos consentimentos | Jurídico |
| 5 | Implementação na ordem: link e cadastro, Mapa no app, resultado, voz | Dev, depois de 1 a 3 |
