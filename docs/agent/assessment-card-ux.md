# Cartão "Seu Mapa Inicial está pronto": especificação de UX

Data: 2026-12-22. Autor: ux-designer. Status: **proposta para aprovação do dono; nenhum código foi alterado**.
Escopo: o cartão da fase 0a de `assessment-persistence-plan.md` (seções 3 e 4), que aparece **depois da última afirmação e antes do resultado**, no teste do site (`src/features/eneagrama`).
Fontes lidas: `assessment-persistence-plan.md`, `mapas-cliente-spec.md` (princípio central e regras de tom), `mapas-whatsapp-plan.md` (seções 2, 3, 5.3, 8 e decisões 15.x), `waitlist-form.tsx`, `results.tsx`, `content.ts`, `site-chrome.tsx`, `styles.css` e `ui/{input,checkbox,form,button}.tsx`.

## 0. Resumo das decisões

| #   | Decisão                                                                                                                                                        | Motivo                                                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Três saídas, não duas: **receber no WhatsApp** (fase 0b), **guardar sem WhatsApp** (caixa desmarcada) e **ver sem guardar nada** (botão secundário, sem dados) | O resultado é calculado no aparelho. Exigir telefone e e-mail para mostrá-lo seria condicionar o acesso a dado que a exibição não precisa. Detalhe na seção 3.4 |
| 2   | O botão principal muda de rótulo conforme a caixa do WhatsApp ("Receber no meu WhatsApp" ou "Guardar e ver meu resultado")                                     | A pessoa sabe o que acontece depois do toque                                                                                                                    |
| 3   | Sem forma de tratamento no cartão                                                                                                                              | A acolhida já pergunta (passo 2, `treatment_enc`); no cartão seria campo extra, de gênero, antes de a pessoa confiar em nós                                     |
| 4   | Campo "Seu nome" aceita só o primeiro nome                                                                                                                     | Os mapas dizem "[Nome], o seu ponto de partida"; o CRM usa e-mail como chave                                                                                    |
| 5   | Nenhuma caixa pré-marcada e **nenhum "aceitar tudo"**                                                                                                          | ADR 0007: consentimento granular. Um atalho agruparia finalidades                                                                                               |
| 6   | O botão de enviar **não fica desabilitado**: o toque mostra o que falta                                                                                        | Botão desabilitado não explica o motivo (WCAG 3.3.1). O E2E do plano ("botão bloqueado") vira "não envia e mostra o erro"                                       |
| 7   | Foco vai para o título ao abrir o cartão, não para o primeiro campo                                                                                            | Foco no campo abre o teclado no celular e pula a explicação                                                                                                     |
| 8   | Visual claro, igual ao teste (branco, tinta, ouro). O preto e dourado fica reservado para a tela misteriosa                                                    | O escuro da spec significa "lugar ainda fechado"; aqui seria o lugar errado para essa mensagem                                                                  |
| 9   | Compartilhar o perfil com a equipe (`enneagram_profile_share`) **não entra**; `journey_records` também não (é pedido na acolhida)                              | Plano, seção 4 e decisão 11.3                                                                                                                                   |

## 1. Momento e enquadramento

### 1.1 Análise do momento

| Fato                                                                              | Consequência de design                                                                                                 |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A pessoa acabou de responder 162 afirmações (15 a 25 min). Está cansada e curiosa | Cartão curto de ler, sem texto jurídico denso à vista, sem surpresa de custo                                           |
| Pedimos dado **antes** de mostrar o resultado, e dado de contato                  | Reconhecer o esforço, dizer por que pedimos e oferecer uma saída honesta sem dados                                     |
| O resultado é **hipótese**, não tipo (spec, princípio central)                    | O cartão **não revela nem insinua** o tipo ("seu tipo está pronto" é proibido) e já planta a frase de ponto de partida |
| A landing promete "Resultado na hora, sem e-mail"                                 | A saída sem guardar mantém essa promessa verdadeira                                                                    |
| Risco R9: queda de conclusão no último passo                                      | Texto de valor claro, 3 campos, e uma entrada permanente em "Guardar meu resultado" na tela de resultado (3.5)         |

### 1.2 Enquadramento (o que dizemos e o que não dizemos)

Dois benefícios reais, ambos verdadeiros no sistema:

1. **"Receba no WhatsApp"**: o link pessoal do resultado (token de 30 dias, fase 0b) e o convite para a acolhida.
2. **"Seu resultado fica guardado"**: você não refaz as 162 afirmações e o Guia conhece o seu ponto de partida (se você deixar).

Princípio central, dito com palavras simples, **na linha de abertura**: "Ele mostra o padrão que mais apareceu nas suas respostas. É um ponto de partida, não um veredito." A frase longa oficial ("Se você foi 100% honesto...") **não** entra aqui: a spec a reserva à tela misteriosa, ao Mapa de Partida e ao Guia.

Sem pressão e sem FOMO falso (decisão do dono para esta feature):

| Não usar                                                          | Em vez disso                                                               |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Contagem regressiva, "vagas", "só hoje", "você perde o resultado" | Nada. O resultado fica no aparelho de qualquer jeito                       |
| Prova social ("mil pessoas já receberam")                         | Nada. Não há número real publicado                                         |
| "Falta só um passo!" em tom de urgência                           | "Você chegou ao fim das 162 afirmações." (fato)                            |
| Botão de saída culpado ("Não, prefiro não conhecer meu mapa")     | "Ver meu resultado sem guardar", com o mesmo tamanho de toque do principal |
| Revelar o tipo borrado ou em silhueta como isca                   | Nenhuma prévia do resultado                                                |

O desejo vem do valor concreto (guardado, no seu WhatsApp), não de escassez.

## 2. Campos

Padrão técnico: o mesmo do `WaitlistForm` (react-hook-form + zod + `ui/form`). Três diferenças: `mode: "onTouched"` (valida ao sair do campo e depois a cada tecla, para o erro sumir assim que a pessoa corrige), inputs de 48 px e erros com ícone.

Texto "Todos os campos são obrigatórios." aparece uma vez, abaixo do título do bloco "Seus dados". Sem asterisco.

| Campo    | Rótulo e dica                                                                                         | Atributos                                                                                                                                                       | Regra                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Nome     | **Seu nome**. Dica: "Como você gosta de ser chamado. Pode ser só o primeiro nome."                    | `autoComplete="given-name"`, `autoCapitalize="words"`, `enterKeyHint="next"`, placeholder "Ex.: Ana"                                                            | 2 a 120 caracteres (plano). Sem pedir sobrenome                                                                       |
| E-mail   | **E-mail**. Dica: "Identifica o seu cadastro. Não enviamos novidades sem a sua permissão."            | `type="email"`, `inputMode="email"`, `autoComplete="email"`, `autoCapitalize="none"`, `spellCheck={false}`, `enterKeyHint="next"`, placeholder "nome@email.com" | Minúsculo, até 254. `.trim()` antes de validar                                                                        |
| WhatsApp | **WhatsApp com DDD**. Dica: "Só celular. Use um número seu: é com ele que você entra no app do Guia." | `type="tel"`, `inputMode="tel"`, `autoComplete="tel-national"`, `enterKeyHint="done"`, placeholder "(11) 91234-5678"                                            | Máscara `formatBrPhoneInput` (aceita colar `+55`, espaços e traços). **Só celular** (decisão 15.10 do plano WhatsApp) |

Notas:

- **Forma de tratamento fica fora.** A spec a lista como dado de "cadastro e acolhida"; o plano do WhatsApp a pergunta no passo 2 da acolhida, em conversa, com texto neutro como reserva (decisão 15.23). O cartão guarda só o nome.
- **Nome curto.** Como o campo passa a receber só o primeiro nome, a RPC não deve **sobrescrever** um nome mais longo que já exista no contato (vindo da lista de espera). Aviso para o `data-engineer` (seção 8).
- **Celular apenas.** Hoje `isValidBrPhone` aceita fixo (10 dígitos). O cartão precisa de uma regra de celular (11 dígitos, terceiro dígito 9), por exemplo `isValidBrMobile` em `src/lib/phone.ts`. Sem isso, o erro de "fixo" abaixo não existe.
- **Dica sobre número próprio** reduz o risco de tipo envenenado (plano, seção 9) sem texto de ameaça.
- **Pré-preenchimento** só do que o aparelho já guardou (P2 do plano); os `autoComplete` já ajudam.

### 2.1 Mensagens de erro (inline, abaixo do campo)

Tom: dizem o que fazer, sem culpa e sem "inválido" seco. Aparecem ao sair do campo, nunca enquanto a pessoa ainda digita pela primeira vez.

| Campo    | Situação              | Mensagem                                                                           |
| -------- | --------------------- | ---------------------------------------------------------------------------------- |
| Nome     | vazio                 | Diga como podemos chamar você.                                                     |
| Nome     | 1 caractere           | O nome precisa ter pelo menos 2 letras.                                            |
| Nome     | mais de 120           | Use até 120 caracteres.                                                            |
| E-mail   | vazio                 | Informe o seu e-mail.                                                              |
| E-mail   | formato               | Confira o e-mail. Ele precisa ter @ e um endereço completo, como nome@email.com.   |
| WhatsApp | vazio                 | Informe o número do seu WhatsApp.                                                  |
| WhatsApp | menos de 11 dígitos   | Faltam números. Digite o DDD e os 9 dígitos do celular.                            |
| WhatsApp | 10 dígitos ou sem o 9 | Este número não parece ser de celular. Informe o celular que você usa no WhatsApp. |
| WhatsApp | DDD começa com 0      | O DDD parece errado. Confira os dois primeiros números.                            |

Estrutura de cada campo: rótulo visível acima, dica entre o rótulo e o campo, erro abaixo. `aria-describedby` aponta para a dica **e** para o erro; `aria-invalid="true"` no erro. O erro tem ícone `CircleAlert` (`aria-hidden`) e texto `text-sm font-medium text-destructive`, para não depender só de cor.

## 3. Consentimentos

### 3.1 Princípios

- Quatro textos do plano (seção 4) mais o opt-in do WhatsApp (2b). **Nenhuma caixa pré-marcada.** Nenhum botão "marcar todas".
- Cada caixa tem **uma finalidade** e o texto que o ledger vai registrar. O que muda o comportamento fica em uma frase de apoio logo abaixo (fora do `<label>`, ligada por `aria-describedby`), para o rótulo gravado continuar curto e estável.
- A versão de cada texto vai para `consent-versions.ts` (plano, seção 7). Mudou uma palavra do rótulo, sobe a versão. Frase de apoio não vai para o ledger, mas também passa pelo jurídico.
- Prioridade visual: o opt-in do WhatsApp é o primeiro (é a promessa do cartão); depois as obrigatórias para guardar; por último as opcionais, no mesmo tamanho e peso de texto (sem esconder nem apequenar).

### 3.2 Tabela das caixas

Rótulos redigidos a partir do plano; ajustes de redação estão marcados e vão ao jurídico.

| #   | Grupo                        | Tipo                 | Rótulo (vai ao ledger)                                                                                                            | Apoio (não vai ao ledger)                                                                                                                                                                                                                            | Obrigatória?                             |
| --- | ---------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 2b  | Receber no WhatsApp          | `whatsapp_messages`  | Quero receber no WhatsApp, neste número, o meu resultado e os códigos de acesso, enviados pelo The Self Map.                      | Para parar, responda SAIR a qualquer mensagem.                                                                                                                                                                                                       | Só para receber. Sem ela, nada é enviado |
| 1   | Para guardar o seu resultado | `terms` + `privacy`  | Li e aceito os Termos de Uso e a Política de Privacidade. (links abrem em nova aba)                                               | Para apagar ou corrigir seus dados, fale com {SUPORTE}.                                                                                                                                                                                              | Sim, para guardar                        |
| 2   | Para guardar o seu resultado | `assessment_storage` | Autorizo o The Self Map a guardar minhas respostas e meu resultado do Eneagrama. São dados sensíveis sobre a minha personalidade. | Não compartilhamos as suas respostas com a equipe sem a sua permissão.                                                                                                                                                                               | Sim, para guardar                        |
| 3   | Opcional                     | `ai_memory`          | Quero que o Guia lembre das nossas conversas e use o resultado do meu Mapa Inicial.                                               | O Guia é a inteligência artificial do The Self Map, com quem você conversa por voz e por WhatsApp. Sem esta caixa, ele conversa com você, mas não guarda memória nem conhece o seu resultado. A gravação de cada ligação é um aviso à parte, no app. | Não                                      |
| 4   | Opcional                     | `marketing`          | Quero receber novidades e conteúdos do The Self Map por e-mail.                                                                   | Você cancela quando quiser.                                                                                                                                                                                                                          | Não                                      |

Ajustes de redação em relação ao plano (todos para validação jurídica):

- 2b: acrescentei o nome da empresa e o canal, como a Meta exige.
- 3: troquei "meu tipo do Eneagrama" por "o resultado do meu Mapa Inicial", para não tratar o resultado como tipo (spec, regra 1 e princípio central).
- 4: acrescentei o canal "por e-mail". Se o dono quiser marketing por WhatsApp, é outro opt-in da Meta.
- `{SUPORTE}`: contato de suporte ainda não definido (plano, seção 4).

### 3.3 O que acontece quando a pessoa recusa (ou não marca)

| Caixa                       | Efeito                                                                                                                            | O que a tela diz                                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 2b WhatsApp desmarcada      | Guarda o resultado, **não envia nada**, não pede código. O telefone fica gravado como não verificado. O resultado aparece na hora | Dica acima do botão: "Nada será enviado ao seu WhatsApp. Você vê o resultado agora." O botão vira "Guardar e ver meu resultado"   |
| 1 Termos e Privacidade      | Sem ela não guarda nada. O toque no botão mostra o erro                                                                           | "Aceite os Termos e a Política de Privacidade para guardar o resultado." A pessoa ainda pode usar "Ver meu resultado sem guardar" |
| 2 Guarda de dados sensíveis | Idem à 1                                                                                                                          | "Autorize a guarda das suas respostas para guardar o resultado."                                                                  |
| 3 Memória do Guia           | Guarda e continua. O login no Guia funciona, mas sem memória e sem o resultado (plano, seção 4)                                   | Frase de apoio já explica; não há aviso extra                                                                                     |
| 4 Novidades                 | Nada muda                                                                                                                         | Nada                                                                                                                              |

Pessoa que desmarca **tudo** e toca "Ver meu resultado sem guardar": nada é gravado nem enviado, só o evento anônimo de conclusão do plano (seção 10), sem dado pessoal.

### 3.4 Recomendação: ver o resultado sem dar o WhatsApp

**Resposta curta: sim, e em dois níveis.** O plano já prevê "Ver agora, sem WhatsApp" (guarda com telefone não verificado, não envia). Recomendo manter isso **e** acrescentar uma saída sem nenhum dado.

| Nível                   | Como a pessoa chega                              | O que acontece                                                                   | Para quem serve                                               |
| ----------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| A. Receber no WhatsApp  | Preenche tudo e marca 2b                         | Código por WhatsApp (0b), resultado na tela e link no WhatsApp                   | Quem quer o Mapa e a acolhida                                 |
| B. Guardar sem WhatsApp | Preenche tudo e deixa 2b desmarcada              | Resultado guardado, na tela, nada enviado                                        | Quem não tem WhatsApp, não confia no canal ou quer só guardar |
| C. Ver sem guardar      | Botão secundário "Ver meu resultado sem guardar" | Resultado na tela; fica só neste aparelho (plano, seção 6); nada vai ao servidor | Quem não quer dar dado nenhum                                 |

Por que incluir o nível C:

1. **Coerência com o que já prometemos**: a landing diz "Resultado na hora, sem e-mail".
2. **Consentimento livre (LGPD art. 8 §3 e art. 9 §3, **a confirmar com o jurídico**)**: se o único jeito de ver o resultado, que o aparelho já calculou, é entregar telefone e e-mail, o aceite deixa de ser livre. A caixa 2 ("guardar dado sensível") só faz sentido se existir a opção de não guardar.
3. **Custo baixo e controlável**: nada muda na RPC; o nível C não chama o servidor. A perda de contatos é medida pela conta que o plano já traz (`concluídos - gravados`, seção 10).
4. **Vira ponte, não porta fechada**: na tela de resultado entra uma faixa discreta "Guardar meu resultado" (3.5), que reabre o cartão e recupera parte de quem saiu.

Custo assumido: menos contatos no curto prazo do que um cartão sem saída. O plano já aceita isso no nível B; o C amplia o risco, e a decisão é do dono. Se o dono preferir manter só A e B, o resto desta especificação continua valendo (remove-se o botão secundário e a faixa).

O nível C usa o mesmo tamanho de toque do botão principal e **sem** texto de culpa. Texto de apoio: "Não guardamos as suas respostas nem os seus dados. O resultado fica só neste aparelho."

### 3.5 Entrada permanente na tela de resultado (recomendada, pequena)

Faixa no topo de `Results` para quem escolheu o nível C: "Quer guardar este resultado? Você não precisa refazer o teste." com botão "Guardar meu resultado". Reabre o cartão com o mesmo `attemptId`. Some depois de guardar. Cumpre a alternativa que o plano cita para o risco R9 (cartão depois do resultado) sem trocar a decisão do dono de manter o cartão antes.

## 4. Estados

| Estado                                | Gatilho                                                     | Comportamento visual e de acessibilidade                                                                                                                                                                                                              | Texto                                                                                                                                      |
| ------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Inicial                               | Entrada no cartão                                           | Foco no `<h1>` (`tabIndex={-1}`); rolagem ao topo (o efeito atual já faz); nenhum erro; sem caixa marcada                                                                                                                                             | Seção 5                                                                                                                                    |
| Validação                             | Sair do campo (primeira vez) ou toque em enviar             | Erro inline; no envio, o foco vai ao **primeiro campo inválido** (`shouldFocusError`), caixas incluídas                                                                                                                                               | Seção 2.1 e 3.3                                                                                                                            |
| Enviando                              | Envio válido                                                | Botão com spinner, `aria-busy="true"` e `aria-disabled="true"` (não `disabled`, para o foco não se perder); toques extras ignorados; campos somente leitura; região `role="status"` anuncia. Se passar de 8 s, a mesma região troca o texto           | "Guardando o seu resultado" e depois "Ainda guardando. Pode levar alguns segundos."                                                        |
| Erro de rede                          | Falha ou tempo esgotado                                     | `role="alert"` acima do botão; **todos os campos e caixas mantidos** (WCAG 3.3.7); o rótulo do botão vira "Tentar de novo"; o foco fica no botão; a saída sem guardar continua disponível; reenvio é seguro (idempotência por `attemptId`, plano 5.3) | "Não foi possível guardar agora. A sua conexão parece ter caído. O seu resultado não se perdeu: está salvo neste aparelho. Tente de novo." |
| Limite (código 54000)                 | Muitas tentativas                                           | Mesmo bloco de alerta                                                                                                                                                                                                                                 | "Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo. Se preferir, veja o resultado sem guardar."                      |
| Dados recusados pelo servidor (22023) | Validação do servidor falha                                 | Alerta; foco no primeiro campo com problema se o servidor indicar, senão no alerta                                                                                                                                                                    | "Confira os seus dados e tente de novo."                                                                                                   |
| Erro genérico                         | Qualquer outro                                              | Alerta; campos mantidos                                                                                                                                                                                                                               | "Algo deu errado do nosso lado. Tente de novo em instantes. O seu resultado não se perdeu."                                                |
| Número inválido, no cartão            | Máscara aceita, regra não                                   | Erro inline do campo (2.1)                                                                                                                                                                                                                            | Seção 2.1                                                                                                                                  |
| Número sem WhatsApp (só 0b)           | O envio do código falha com `no_whatsapp` depois de guardar | Alerta com dois botões de mesmo peso. "Corrigir o número" volta ao cartão, foco no campo WhatsApp, erro preenchido; reenviar com outro número é seguro. "Ver meu resultado agora" segue para o resultado                                              | "Não conseguimos falar com este número pelo WhatsApp. Confira se está certo e se ele tem WhatsApp."                                        |
| Sucesso                               | Resposta `ok`                                               | Vai **direto ao resultado**, sem tela de "obrigado" (uma tela a mais entre a pessoa e o que ela veio ver). Região de status persistente no shell anuncia; o foco vai ao `<h1>` do resultado; faixa visível no topo do resultado                       | Região: "Resultado guardado." Faixa: "Resultado guardado. Para conversar com o Guia, abra o app e entre com este WhatsApp."                |
| Sucesso com WhatsApp (0b)             | Código confirmado                                           | Mesmo caminho; a faixa diz o que foi enviado                                                                                                                                                                                                          | "Resultado guardado. Enviamos o link para o seu WhatsApp."                                                                                 |

Observações:

- A região de status vive no shell (`EnneagramTest`), sempre montada e vazia. Inserir uma região **já com texto** costuma não ser anunciado.
- A tela do código (0b) tem especificação própria. Requisitos que já herdo: campo com `autoComplete="one-time-code"`, colar liberado, e a saída "Ver agora, sem WhatsApp" depois de 45 s (plano WhatsApp, seção 3.2).
- A frase "abra o app e entre com este WhatsApp" só pode ir ao ar quando o login por código existir (seção 8).
- Recarregar durante o cartão: a capa oferece "Ver seu resultado" (plano, seção 6) e leva de volta ao cartão se ainda não foi guardado.

## 5. Textos finais (PT-BR)

Regras da spec aplicadas: frases curtas, sem emoji, sem travessão longo, sem jargão ("dados sensíveis" é termo da ADR e fica explicado), sem "você é o Tipo X", sem "diagnóstico", sem "ferida" e sem "mito". "Mapa Inicial" refere-se só ao teste. Cole em `src/features/eneagrama/content.ts` (ou arquivo do cartão).

```ts
export const saveCard = {
  eyebrow: "Mapa Inicial · Seu resultado",
  title: "Seu Mapa Inicial está pronto.",
  lead: "Guarde o seu resultado e, se quiser, receba no WhatsApp. Ele mostra o padrão que mais apareceu nas suas respostas. É um ponto de partida, não um veredito.",
  effort: "Você chegou ao fim das 162 afirmações.",
  values: [
    {
      title: "No seu WhatsApp",
      text: "Você recebe um link pessoal para abrir o resultado quando quiser.",
    },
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
    whatsapp: {
      label:
        "Quero receber no WhatsApp, neste número, o meu resultado e os códigos de acesso, enviados pelo The Self Map.",
      help: "Para parar, responda SAIR a qualquer mensagem.",
    },
    storageLegend: "Para guardar o seu resultado",
    storageLegendTag: "Obrigatório",
    terms: {
      before: "Li e aceito os ",
      termsLink: "Termos de Uso",
      between: " e a ",
      privacyLink: "Política de Privacidade",
      after: ".",
      newTab: "(abre em nova aba)",
      help: "Para apagar ou corrigir seus dados, fale com {SUPORTE}.",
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
    submitWhatsapp: "Receber no meu WhatsApp",
    submitSave: "Guardar e ver meu resultado",
    retry: "Tentar de novo",
    submitting: "Guardando o seu resultado",
    skip: "Ver meu resultado sem guardar",
    skipHelp:
      "Não guardamos as suas respostas nem os seus dados. O resultado fica só neste aparelho.",
  },
  summaryHint: {
    whatsapp:
      "Vamos enviar um código por WhatsApp para confirmar que o número é seu. Depois, você vê o resultado.",
    save: "Nada será enviado ao seu WhatsApp. Você vê o resultado agora.",
  },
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
    noWhatsapp:
      "Não conseguimos falar com este número pelo WhatsApp. Confira se está certo e se ele tem WhatsApp.",
    fixNumber: "Corrigir o número",
    seeNow: "Ver meu resultado agora",
  },
  resultBanner: {
    saved: "Resultado guardado. Para conversar com o Guia, abra o app e entre com este WhatsApp.",
    savedWhatsapp: "Resultado guardado. Enviamos o link para o seu WhatsApp.",
    offer: "Quer guardar este resultado? Você não precisa refazer o teste.",
    offerAction: "Guardar meu resultado",
  },
} as const;
```

### 5.1 Variante da fase 0a (antes da 0b existir)

Na 0a nada é enviado por WhatsApp. Prometer envio seria falsa promessa, então o cartão da 0a **não mostra** a caixa 2b, o primeiro item de `values`, nem a dica de envio. Substituição, feita no PR da 0b (sem flag em tempo de execução):

| Chave                | Texto na 0a                                                                                                                 | Texto na 0b                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `lead`               | "Guarde o seu resultado. Ele mostra o padrão que mais apareceu nas suas respostas. É um ponto de partida, não um veredito." | texto da seção 5                |
| `values`             | só "Guardado para você" e "Um ponto de partida"                                                                             | os três                         |
| `consent.whatsapp`   | ausente                                                                                                                     | presente                        |
| `actions`            | só `submitSave`                                                                                                             | `submitWhatsapp` e `submitSave` |
| `summaryHint`        | só `save`, com texto "Você vê o resultado agora."                                                                           | os dois                         |
| `resultBanner.saved` | "Resultado guardado." (a frase do app só depois do login por código)                                                        | texto da seção 5                |

Quem guardou na 0a **não** tem opt-in `whatsapp_messages`; a 0b o pedirá de novo na tela de resultado ou no app.

## 6. Layout

### 6.1 Hierarquia visual

| Ordem | O que chama a atenção                   | Como                                                                                               |
| ----- | --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1     | Título "Seu Mapa Inicial está pronto."  | `font-serif`, maior corpo da tela, balanceado                                                      |
| 2     | O que a pessoa ganha (lead e 3 valores) | Texto de corpo e linhas curtas; os valores só aparecem inteiros no desktop (no celular, só o lead) |
| 3     | Os três campos                          | Contêiner branco com borda, rótulos escuros                                                        |
| 4     | O botão principal                       | Único elemento com preenchimento dourado, largura total no celular                                 |
| 5     | A saída sem guardar                     | Botão secundário em contorno, mesmo `min-h-11`, depois do principal                                |
| 6     | Consentimentos e apoios                 | Texto 15 px, grupos com legenda; peso baixo mas legível                                            |

O ouro aparece uma vez (botão) e em detalhes (barra do eyebrow), para o olho ir ao ato principal.

### 6.2 Mobile (390 x 844), uma coluna

```
+------------------------------------------+
| (logo)                      MAPA INICIAL |  SiteHeader existente
+------------------------------------------+
| ==  MAPA INICIAL · SEU RESULTADO         |  eyebrow, barra dourada
|                                          |
| Seu Mapa Inicial                         |  h1, text-4xl
| esta pronto.                             |
|                                          |
| Guarde o seu resultado e, se quiser,     |  lead, text-lg, muted
| receba no WhatsApp. Ele mostra o padrao  |
| que mais apareceu nas suas respostas.    |
| E um ponto de partida, nao um veredito.  |
|                                          |
| +--------------------------------------+ |
| | SEUS DADOS                           | |  card rounded-3xl p-6
| | Todos os campos sao obrigatorios.    | |
| |                                      | |
| | Seu nome                             | |
| | Como voce gosta de ser chamado...    | |
| | [ Ex.: Ana                         ] | |  h-12
| |                                      | |
| | E-mail                               | |
| | Identifica o seu cadastro...         | |
| | [ nome@email.com                   ] | |
| |                                      | |
| | WhatsApp com DDD                     | |
| | So celular. Use um numero seu...     | |
| | [ (11) 91234-5678                  ] | |
| |                                      | |
| | ------------------------------------ | |
| | [ ] Quero receber no WhatsApp,       | |  2b
| |     neste numero, o meu resultado... | |
| |     Para parar, responda SAIR...     | |
| |                                      | |
| | PARA GUARDAR O SEU RESULTADO  (obrig)| |
| | [ ] Li e aceito os Termos de Uso...  | |  1
| | [ ] Autorizo o The Self Map a...     | |  2
| |                                      | |
| | OPCIONAL                             | |
| | [ ] Quero que o Guia lembre...       | |  3
| | [ ] Quero receber novidades...       | |  4
| |                                      | |
| | Vamos enviar um codigo por WhatsApp  | |  dica viva, aria-live
| | para confirmar que o numero e seu... | |
| | [  RECEBER NO MEU WHATSAPP         ] | |  min-h-12, ouro
| | [  Ver meu resultado sem guardar   ] | |  min-h-11, contorno
| | Nao guardamos as suas respostas...   | |
| +--------------------------------------+ |
|                                          |
| Ferramenta de autoconhecimento. Nao e    |  aviso nao diagnostico
| diagnostico clinico.                     |
+------------------------------------------+
```

Altura aproximada: 1.200 a 1.400 px, cerca de duas telas. O botão **não é fixo no rodapé**: com o teclado aberto ele cobriria campos e erros (WCAG 2.4.11) e viria antes de a pessoa ler os consentimentos.

### 6.3 Desktop (1280), duas colunas a partir de `lg`

```
+--------------------------------------------------------------------------+
| (logo)                                                       MAPA INICIAL |
+--------------------------------------------------------------------------+
|                                                                          |
|  == MAPA INICIAL · SEU RESULTADO     +--------------------------------+  |
|                                      | SEUS DADOS                     |  |
|  Seu Mapa Inicial                    | Todos os campos obrigatorios.  |  |
|  esta pronto.                        |                                |  |
|                                      | Seu nome                       |  |
|  Guarde o seu resultado e, se        | [                            ] |  |
|  quiser, receba no WhatsApp...       |                                |  |
|                                      | E-mail                         |  |
|  Voce chegou ao fim das 162          | [                            ] |  |
|  afirmacoes.                         |                                |  |
|                                      | WhatsApp com DDD               |  |
|  No seu WhatsApp                     | [                            ] |  |
|  Voce recebe um link pessoal...      |                                |  |
|                                      | [ ] Quero receber no WhatsApp  |  |
|  Guardado para voce                  |                                |  |
|  O resultado fica salvo...           | PARA GUARDAR O SEU RESULTADO   |  |
|                                      | [ ] Li e aceito...             |  |
|  Um ponto de partida                 | [ ] Autorizo...                |  |
|  O teste mostra o padrao...          |                                |  |
|                                      | OPCIONAL                       |  |
|  (sticky, top-12)                    | [ ] Guia lembre...             |  |
|                                      | [ ] Novidades...               |  |
|                                      |                                |  |
|                                      | [ RECEBER NO MEU WHATSAPP ]    |  |
|                                      | [ Ver meu resultado sem guardar]| |
|                                      +--------------------------------+  |
+--------------------------------------------------------------------------+
```

### 6.4 Responsividade (mobile-first: sm 640, md 768, lg 1024, xl 1280)

| Faixa       | Comportamento                                                                                                                                                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| até 639     | Uma coluna, `px-6`; só título e lead (sem a lista de valores); botões em largura total e empilhados                                                                                                                                  |
| `md` (768)  | Uma coluna centralizada, `max-w-xl`; lista de valores passa a aparecer acima do cartão, em linha única cada                                                                                                                          |
| `lg` (1024) | Duas colunas `lg:grid-cols-[5fr_7fr] lg:gap-16`, contêiner `max-w-5xl` (igual ao `SiteHeader`); coluna esquerda `lg:sticky lg:top-12 lg:self-start`; botões lado a lado só se couberem sem quebrar o rótulo, senão seguem empilhados |
| 320 px      | Sem rolagem horizontal (WCAG 1.4.10); rótulos longos quebram linha; botão com `whitespace-normal`                                                                                                                                    |

### 6.5 Tokens e componentes (design system do projeto)

Reusar `Form`, `FormField`, `FormItem`, `FormLabel`, `FormControl`, `FormDescription`, `FormMessage`, `Input`, `Checkbox` e os blocos de `Results` (`rounded-3xl border bg-card p-6 md:p-10`, eyebrow com barra dourada, `NonDiagnosticNotice`). **Nenhuma dependência nova.**

| Item                   | Classes sugeridas                                                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contêiner              | `mx-auto max-w-5xl px-6 py-12 md:py-20`                                                                                                                                                                    |
| Título                 | `font-serif text-4xl leading-[1.05] text-balance md:text-6xl`                                                                                                                                              |
| Lead                   | `text-lg leading-relaxed text-muted-foreground text-pretty`                                                                                                                                                |
| Input                  | `h-12 text-base border-foreground/60 focus-visible:ring-2 focus-visible:ring-foreground` (+ `aria-[invalid=true]:border-destructive`)                                                                      |
| Checkbox               | `size-6 border-2 border-foreground/70 data-[state=checked]:bg-foreground data-[state=checked]:text-background focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2`              |
| Linha de consentimento | `flex min-h-11 items-start gap-3 py-2`; rótulo `text-[15px] leading-snug cursor-pointer`; apoio `text-sm text-muted-foreground`                                                                            |
| Botão principal        | Igual ao de `Results`: `min-h-12 w-full rounded-full bg-primary px-6 py-3 text-sm uppercase tracking-[0.16em] text-primary-foreground` + `FOCUS_RING` + `active:scale-[0.98] motion-reduce:transform-none` |
| Botão secundário       | `min-h-11 w-full rounded-full border border-foreground/30 px-6 py-3 text-sm` + `FOCUS_RING`                                                                                                                |
| Erro                   | `text-sm font-medium text-destructive`, ícone `CircleAlert` `size-4`                                                                                                                                       |

Por que sobrescrever `Input` e `Checkbox` aqui: no tema atual, `border-input` (tinta a 12%) e `border-primary` (ouro) ficam abaixo de 3:1 contra o branco (WCAG 1.4.11) e `ring-1 ring-ring` dourado não serve como indicador de foco. Recomendo corrigir isso nos componentes compartilhados em uma tarefa à parte (afeta também a lista de espera). Até lá, o cartão aplica as classes acima.

Texto de apoio e dicas ficam sempre sobre `bg-card` (branco). `text-muted-foreground` não passa de 4,5:1 sobre `bg-secondary` ou `bg-muted`; por isso o painel do WhatsApp usa **borda**, não fundo cinza.

Movimento: entrada do cartão com `hero-in` (já respeita `prefers-reduced-motion`); erros aparecem sem animação; nada de `transition: all`.

## 7. Checklist de acessibilidade (WCAG 2.2 AA)

Estrutura e rótulos

- [ ] Um `<h1>` por tela ("Seu Mapa Inicial está pronto."); sem salto de nível.
- [ ] O cartão é `<form noValidate>` dentro de `<main id="conteudo">`; "Ir para o conteúdo" continua funcionando.
- [ ] Cada campo tem `<label htmlFor>`; placeholder **não** é rótulo.
- [ ] Dica e erro ligados por `aria-describedby`; `aria-invalid="true"` e `aria-required="true"` nos três campos e nas caixas 1 e 2.
- [ ] `autocomplete` correto (`given-name`, `email`, `tel-national`) e `type`/`inputMode` adequados (1.3.5).
- [ ] Caixas agrupadas em `<fieldset><legend>`: "Para guardar o seu resultado" e "Opcional". A caixa do WhatsApp fica fora de grupo, com rótulo próprio.
- [ ] Link de Termos e Política abre em nova aba e avisa isso em texto (`sr-only`), sem tirar o clique do rótulo.
- [ ] Honeypot `website` fora da árvore de acessibilidade (`aria-hidden`, `tabIndex={-1}`, `autoComplete="off"`).

Foco e teclado

- [ ] Ao abrir o cartão, o foco vai ao `<h1>`; ao concluir, ao `<h1>` do resultado.
- [ ] Ordem de tabulação igual à visual; sem `tabIndex` positivo.
- [ ] Enter em campo de texto envia o formulário; Espaço marca a caixa.
- [ ] Foco visível em todos os controles, 2 px, contraste 3:1 ou mais, não coberto por nada fixo (2.4.7, 2.4.11).
- [ ] No envio inválido, o foco vai ao primeiro campo ou caixa com erro.
- [ ] Em "Enviando", o foco permanece no botão (`aria-disabled`, não `disabled`).

Contraste e cor

- [ ] Texto 4,5:1 ou mais: título, lead, rótulos, dicas (`muted-foreground` só sobre branco), erro (`destructive` sobre branco).
- [ ] Bordas de campo e de caixa 3:1 ou mais (sobrescritas da seção 6.5); estado marcado distinguido por preenchimento e ícone, não só cor.
- [ ] Erro com ícone e texto, nunca só vermelho (1.4.1).
- [ ] Legível em 200% de zoom e a 320 px, sem rolagem horizontal (1.4.4, 1.4.10); espaçamento de texto ajustável (1.4.12).

Alvos e toque

- [ ] Campos 48 px; botões 48 e 44 px; linha de caixa com `min-h-11` e rótulo clicável; caixa visual de 24 px (2.5.8).
- [ ] Espaço entre alvos vizinhos de pelo menos 8 px.

Erros e status

- [ ] Erros inline dizem o que corrigir (3.3.1, 3.3.3); mensagens da seção 2.1.
- [ ] Alerta de falha com `role="alert"`; status de envio e de sucesso em região `role="status"` / `aria-live="polite"` já montada (4.1.3).
- [ ] Dica viva acima do botão em `aria-live="polite"`, só quando a caixa do WhatsApp muda, sem repetir a cada tecla.
- [ ] Nada envia sozinho ao marcar caixa (3.2.2); o rótulo do botão muda, o formulário não.
- [ ] Reenvio não pede de novo o que já foi digitado (3.3.7).
- [ ] O nome acessível do botão contém o texto visível (2.5.3).

Movimento e leitura

- [ ] Animações respeitam `prefers-reduced-motion`.
- [ ] Texto do idioma `pt-BR` no `<html lang>`; links com texto próprio ("Termos de Uso", nunca "clique aqui").
- [ ] Testar com leitor de tela (VoiceOver iOS e NVDA) o fluxo completo: abrir, errar, corrigir, enviar, falha de rede, sucesso.

## 8. Dependências e pontos de atenção

### 8.1 Inconsistências encontradas no plano

| Onde                                         | Problema                                                                                                                     | Sugestão                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `assessment-persistence-plan.md`, seção 11.1 | Diz "pedir depois do resultado, cartão opcional", mas o cabeçalho e a seção 3 dizem **antes**                                | Atualizar 11.1 para "antes, com saída" e, se aprovado, acrescentar o nível C |
| Mesmo plano, seção 3 (dica do telefone)      | Fala em código "quando você entrar no app"; o plano do WhatsApp (3.2) pede o código **no site**, no passo seguinte ao cartão | Resolver na 0b; na 0a a dica da seção 5 vale                                 |
| Plano, seção 8 (E2E)                         | "Botão bloqueado sem a caixa 2"                                                                                              | Trocar por "não envia e mostra o erro"                                       |
| `isValidBrPhone` aceita fixo                 | Contraria a decisão 15.10 (só celular)                                                                                       | Regra de celular em `src/lib/phone.ts`                                       |
| `content.ts` (`honesty`)                     | "ninguém além de você vê as suas respostas" fica arriscado agora que o dado é guardado                                       | Rever com o jurídico junto com a frase do cartão                             |

### 8.2 Para o `data-engineer` e o `dev-fullstack`

- A RPC não deve trocar um nome longo do CRM por um primeiro nome vindo do cartão.
- O reenvio com a mesma tentativa e **telefone corrigido** precisa atualizar o telefone (o plano já ordena o contato antes da idempotência; conferir no teste SQL).
- Reducer: o cartão é uma fase própria entre `quiz` e `results` (ou subestado), com recarga voltando a ele.
- Criar `isValidBrMobile`, `consent-versions.ts` com as cinco versões e os textos de `saveCard` acima.

### 8.3 Pontos que dependem do jurídico

| #   | Ponto                                                                   | Pergunta                                                                                                                                                                                                 |
| --- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| J1  | Textos das cinco caixas e suas versões                                  | Aprovar redação (incluindo os ajustes da seção 3.2) e publicar `/termos` e `/privacidade` antes de ligar o cartão (plano, 11.7: bloqueio de produção)                                                    |
| J2  | Dado de personalidade como "sensível" e base legal                      | Confirmar consentimento específico e que a saída **sem guardar** (nível C) garante consentimento livre (LGPD art. 8 §3, 9 §3)                                                                            |
| J3  | Opt-in do WhatsApp (Meta)                                               | O texto da 2b basta para: resultado, código de acesso, lembretes T4 e convites da acolhida, ou lembretes pedem consentimento próprio? O código de login (T1) exige opt-in para quem **não** marcou a 2b? |
| J4  | Marketing                                                               | Só e-mail agora; marketing por WhatsApp pede outro opt-in e outro texto                                                                                                                                  |
| J5  | Apresentação do Guia como inteligência artificial e `ai_memory`         | Redação da frase de apoio e da diferença para o aviso de gravação de ligação no app                                                                                                                      |
| J6  | "Não compartilhamos as suas respostas com a equipe sem a sua permissão" | Verdadeira para o desenho de RLS; confirmar que cobre acesso técnico de administradores                                                                                                                  |
| J7  | Menores de 18 anos                                                      | O plano não prevê trava de idade. Precisa de aviso, caixa ou política? (LGPD art. 14)                                                                                                                    |
| J8  | Direitos do titular                                                     | Texto de como revogar, corrigir e excluir antes de existir autoatendimento; contato `{SUPORTE}` ainda indefinido                                                                                         |
| J9  | Retenção (24 meses propostos)                                           | Informar o prazo no cartão ou só na política?                                                                                                                                                            |
| J10 | Evento anônimo de conclusão (plano, seção 10)                           | Deve constar na política, pois ocorre mesmo no nível C                                                                                                                                                   |

### 8.4 Decisões que são do dono

| Decisão                                                               | Recomendação                                                             |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Incluir o nível C (ver sem guardar) e a faixa "Guardar meu resultado" | Sim                                                                      |
| Telefone obrigatório mesmo quando não há WhatsApp                     | Manter (chave do Guia); testar torná-lo opcional só se a conversão pedir |
| Corrigir `Input` e `Checkbox` compartilhados (contraste e foco)       | Sim, em tarefa à parte                                                   |
| Pedir e-mail com dica de erro de digitação (gmial.com)                | Não agora; avaliar com os dados reais                                    |
