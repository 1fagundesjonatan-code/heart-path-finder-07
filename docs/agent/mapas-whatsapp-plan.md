# Mapas pelo WhatsApp: Mapa de Partida, Mapa da Travessia e a fase 0

Data: 2026-12-22. Autor: architect. Status: **proposta alinhada à especificação oficial (`mapas-cliente-spec.md`), aguardando as decisões da seção 15**. Nenhum código foi alterado.
Complementa `assessment-persistence-plan.md` (fase 0a: teste salvo) e `voice-otp-plan.md` (OTP da voz e do app). **Parte do plano mestre que já existe**: `docs/arquitetura/10-plano-mapas.md` e os ADRs 0019 a 0022, no worktree `projects/The Self Map/the-self-map-mapas` (branch `feat/mapas-p0-p2`, publicada no `origin`; só **3 commits** à frente do `HEAD` atual: plano e especificação, referência dos 9 tipos e geometria, gerador do Mapa de Partida). Este documento não refaz aquele plano: reconcilia o que mudou e aponta onde os dois divergem.

## 0. Resumo e conflitos

| #   | Fato ou conflito                                                                                                                                                                                                                                                                                                                                                                                                    | Efeito                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **A especificação oficial responde a maior parte das perguntas abertas**: Travessia de **6 meses (182 dias)**; gatilhos nos **dias 0, 175, 180 e 182**; o contrato de dados é a tabela "Dados que a jornada precisa guardar" (campos obrigatórios bloqueiam a geração); entrega do Partida no app **e por WhatsApp** (escolha do dono); aprovação da Travessia pela pessoa; revisão humana se houver sinal de risco | Seções 9 a 13 seguem a especificação. Os marcos extras que o plano 10 propôs (dia 150 e dia 160) **saem**; a carta é um exercício do mês 6 (até o dia 175)                        |
| 2   | **O gerador do Mapa de Partida em PDF já existe** na branch `feat/mapas-p0-p2` (`@react-pdf/renderer@4.9.2`, A3, 2 páginas, Fraunces e Inter embutidas, símbolo, barras, prévia velada, fixtures, teste de termos proibidos e de layout). O repo atual **não tem** gerador (só `unpdf` para ler) e **não tem** Puppeteer nem Playwright                                                                             | Seção 10: recomendo **manter react-pdf**; Chromium é plano B com gatilho (e **não** pode rodar no servidor de voz)                                                                |
| 3   | **ADR 0022 proíbe enviar WhatsApp para número digitado e não verificado.** O pedido novo (receber o Mapa no WhatsApp) esbarra nisso                                                                                                                                                                                                                                                                                 | **Verificar o número antes de enviar** (seção 3). Fecha também spam a terceiros, queda da qualidade do número e tipo envenenado                                                   |
| 4   | **O resultado do teste é uma hipótese** (princípio central da especificação). Hoje a voz diz "O tipo ... é o N ... Use esse tipo" (`voice-reply.server.ts:109`)                                                                                                                                                                                                                                                     | Seção 13: modelo com **padrão do teste** e **tipo reconhecido pela pessoa** separados, prompts novos e fluxo de reconhecimento                                                    |
| 5   | **Tensão na especificação**, resolvida pelo dono: a frase oficial "Se você foi 100% honesto nas respostas, o seu tipo não muda. O que muda é o quanto você se reconhece nele." substitui "nunca sugerir que o tipo pode mudar"                                                                                                                                                                                      | Seção 11.4 (uso na tela, no Partida e no Guia, sem culpar a pessoa). Item retirado das decisões pendentes                                                                         |
| 6   | A **acolhida é pré-requisito** do Partida e a especificação a coloca no **dia 0**, em conversa                                                                                                                                                                                                                                                                                                                      | Fase 0 revisada (seção 2): teste, telefone verificado, **acolhida roteirizada no WhatsApp**, Partida. **Sem mapa provisório** (seção 2.3)                                         |
| 7   | A especificação diz "percentual dos 9 tipos". No PDF da Ana as barras são 78, 61, 57, 44, 40, 36, 31, 29 e 22, que **somam 398**, com mínimo de 22                                                                                                                                                                                                                                                                  | Resolvido pelo próprio exemplo: é a **pontuação 0 a 100 de `computeScores`** (piso 20), que não soma 100. Chamar de "intensidade" internamente; no PDF, o rótulo da especificação |
| 8   | O plano 07 (worktree `letras`, não commitado) tem rascunho da RPC `submit_enneagram_lead` (lead, teste, consentimentos, eventos e sessão do Guia anônimo). O plano 10 (D4) manda cancelar o Guia anônimo                                                                                                                                                                                                            | A RPC da fase 0a **parte desse rascunho sem `guide_sessions`**; evita duas RPCs para o mesmo fim                                                                                  |
| 9   | Só o **Tipo 9** tem ficha de conteúdo completa. A cifra em envelope (ADR 0013) também só existe na branch do Mentor                                                                                                                                                                                                                                                                                                 | Sem ficha, sem PDF daquele tipo; sem cifra, sem guardar frase, objetivo e nomes reais (seção 9.4)                                                                                 |

## 1. O que os PDFs são (lidos nos exemplos da Ana e na especificação oficial)

Texto extraído dos dois PDFs com `pdf-parse`. Layout e cores não foram avaliados por leitura (só texto).

### 1.1 Mapa de Partida (2 páginas)

| Bloco                       | Conteúdo                                                                                    | Origem do dado                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 abertura                 | "Ana, o seu ponto de partida", data, "162 perguntas do Mapa Inicial"                        | nome (cadastro), data e número de respostas (sistema)                                                                                                                             |
| P1 barras                   | Percentual dos 9 tipos, ordenado                                                            | `assessment_results.scores` (no PDF da Ana as barras somam 398: é a pontuação 0 a 100 de `computeScores`, piso 20, que **não soma 100**; a especificação a chama de "percentual") |
| P1 "Como ler"               | "o padrão do Tipo 9 apareceu com mais força; o 2 e o 6 vêm logo atrás"; "não é um veredito" | gabarito fixo + nos dois tipos seguintes                                                                                                                                          |
| P1 ficha                    | "Tipo 9 · O Pacificador", animal "Golfinho", "Inteligência Prática"                         | **ficha do tipo** (`reference/types`)                                                                                                                                             |
| P1 cartões                  | Armadura, desejo, medo, virtude, paixão, fixação, defesa, setas                             | **ficha do tipo**; setas calculadas (`arrows.ts`)                                                                                                                                 |
| P1 três estados             | Comando, automático, consciente, com "você, hoje" marcado                                   | texto da ficha; **a marca vem da escolha da pessoa** (`state_today`)                                                                                                              |
| P2 palavras dela            | "Onde você está hoje, nas suas palavras" (citação)                                          | **pessoa** (`journey_quotes`/`journey_intake`), copiada literal                                                                                                                   |
| P2 objetivo                 | "O seu objetivo para os seis meses"                                                         | **pessoa** (`goal`), só ajuste gramatical                                                                                                                                         |
| P2 onde a névoa aparece     | Casamento, trabalho, dinheiro, "com você", com nomes de pessoas                             | **pessoa** (`journey_areas`, `journey_people`); o modelo só redige 1 a 2 frases por área                                                                                          |
| P2 prática                  | Sinal de alerta e Observador Interno (observar, questionar, desenvolver)                    | ficha do tipo (sinal de alerta pode ser personalizado)                                                                                                                            |
| P2 primeiros passos e ritmo | Três passos, ritmo semanal com o Guia                                                       | passos escolhidos e adaptados de 6 a 8 opções da ficha; ritmo é texto fixo                                                                                                        |
| P2 fecho                    | "Existe um segundo mapa. Abre em 15 de dezembro de 2026"                                    | `started_at + período`; prévia velada                                                                                                                                             |

### 1.2 Mapa da Travessia (2 páginas)

| Bloco                         | Conteúdo                                                                       | Origem do dado                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| P1 curva                      | Linha do tempo mês a mês, vales (desafios) e picos (alegrias) numerados        | `journey_moments` (tipo, dia, intensidade)                                            |
| P1 vales e picos              | Título, data, o que aconteceu, "O que ficou"                                   | `title`, `what_happened` (modelo, 1 a 2 frases) e **`what_stayed` literal da pessoa** |
| P1 "A névoa ficou mais curta" | Tempo para perceber o sinal de alerta em julho, outubro, dezembro              | `journey_reflections.alert_lag` (dias depois, no mesmo dia, no momento)               |
| P1 palavras                   | "Suas palavras, em outubro"                                                    | citação marcante (`journey_quotes`)                                                   |
| P2 tipo, asa, subtipo         | Tipo confirmado por ela, asa e subtipo que mais apareceram, com evidência      | `journey_signals` (só se **confirmados**; senão "em observação")                      |
| P2 antes e depois             | Quatro áreas, junho e dezembro                                                 | `journey_areas.start_fact` e `now_fact` (só mudança que ela relatou)                  |
| P2 estados                    | Tempo nos três estados, junho e dezembro                                       | `journey_reflections.week_state` (registros semanais)                                 |
| P2 crescimento                | Setas do símbolo e texto                                                       | ficha do tipo + `touches_growth` dos momentos                                         |
| P2 carta e pessoas            | Carta para a Ana de junho; "Quem caminhou com você: Paulo, Carla e Dona Lúcia" | `journey_letters` (escolha entre 3 trechos), `journey_people`                         |
| P2 próxima travessia          | A outra asa, a pergunta que agora é dela                                       | ficha do tipo                                                                         |

O plano 10 (seções 5, 6 e 7) já mapeia tabelas, o gabarito determinístico, os 12 verificadores e o PDF para esses mesmos campos; o que muda aqui é só entrega e ordem.

## 2. Ordem e fases

### 2.1 Fluxo da fase 0 (proposta)

```
Teste (162)  ->  Cartão: nome, e-mail, telefone, consentimentos  ->  Código por WhatsApp (verifica o número)
   ->  Resultado na tela  +  WhatsApp #1 (utilidade): "Seu resultado está guardado" [Abrir meu resultado] [Começar minha acolhida]
   ->  Toque em "Começar minha acolhida" = a pessoa fala primeiro: abre a janela de 24 h (mensagens livres, sem template)
   ->  Acolhida roteirizada no WhatsApp (5 a 8 min): estado de hoje, frase, objetivo, 3+ áreas, nomes
   ->  Geração do Mapa de Partida (servidor, 1 a 3 min)  ->  WhatsApp #2: documento PDF  (+ no app e no site)
```

A ideia que torna isto barato e confiável: o botão de resposta rápida do primeiro template **abre a janela de 24 h**; a acolhida e o PDF viajam como mensagens livres (serviço, sem template), e só caem em template (T3) se a janela fechar antes do PDF ficar pronto.

### 2.2 Fases e prioridades

| Fase              | Entrega                                                                                                                                                                                   | Mensagens de WhatsApp                        | Depende de                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------ |
| **0a** (primeiro) | Teste salvo: cartão antes do resultado (saída "ver agora, sem WhatsApp"), contato, avaliação como **hipótese**, consentimentos. Ver `assessment-persistence-plan.md`                      | nenhuma                                      | migration; textos de consentimento (**bloqueio jurídico**)                     |
| **0b**            | Verificação do número no site (autenticação) e resultado por WhatsApp (utilidade, botão de link e botão "Começar minha acolhida"); tabela de envios, status por webhook, métrica          | 1 de autenticação + 1 de utilidade           | templates T1 e T2 aprovados; núcleo de OTP compartilhado (seção 3.3)           |
| **0c**            | **Acolhida roteirizada** (seção 8) e as tabelas da jornada necessárias (`journeys`, `journey_intake`, `journey_areas`, `journey_people`, `journey_quotes`, consentimentos), com **cifra** | mensagens livres na janela                   | cifra (P3 do plano 10); parser de resposta interativa no webhook (a verificar) |
| **0d**            | **Mapa de Partida**: fichas dos tipos, geração com verificador, PDF, entrega no WhatsApp, no app e no site; prévia velada                                                                 | 1 documento (livre na janela, ou T3)         | fichas do Jonatan; branch do gerador integrada                                 |
| **1**             | OTP da voz e do app (sessão de 90 dias fixa); tela misteriosa no app (seção 11)                                                                                                           | autenticação                                 | `voice-otp-plan.md`                                                            |
| **2**             | **Registros semanais** (vale, pico, estado, sinal), frases marcantes, sinais de asa e subtipo, **reconhecimento do tipo** (seção 13), pausa, risco e revisão humana                       | lembretes semanais (a verificar a categoria) | tabelas `journey_*` restantes; ferramentas do Guia                             |
| **3**             | **Mapa da Travessia**: dia 175 (aviso e escolha da frase), 180 (rascunho e aprovação), 182 (PDF)                                                                                          | 1 documento                                  | dados obrigatórios completos                                                   |

**A jornada só se abre ao público quando o registro semanal (fase 2) existir.** Quem começa a contar os seis meses sem o Guia registrar vales, picos e estados chega ao dia 175 sem dados (R13 do plano 10). A fase 0 pode abrir antes **só como teste salvo + resultado + Partida**, sem prometer a travessia completa.

### 2.3 Vale um mapa "provisório" (sem a página 2) enquanto a acolhida não acontece?

**Recomendação: não.**

| Argumento                                                                   | Detalhe                                                                                                         |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| A especificação põe a acolhida no dia 0 e diz que o Partida sai depois dela | Um PDF de 1 página é um terceiro artefato fora da especificação (composição fixa de 2 páginas)                  |
| A página 1 não é totalmente genérica                                        | "você, hoje" depende do estado que a pessoa escolhe **na acolhida**, e a ficha só existe completa para o Tipo 9 |
| Já existe recompensa imediata                                               | O resultado completo (página do resultado) chega no WhatsApp #1, para os nove tipos, sem esperar                |
| Risco de diluir o produto                                                   | Quem recebe a metade pode não voltar para a acolhida; o Partida inteiro é o gatilho da jornada                  |
| Custo                                                                       | Mais um layout, mais um verificador, mais um estado                                                             |

Para quem **não** faz a acolhida em 24 h: um lembrete (T4, utilidade, "falta pouco para o seu Mapa de Partida", botão "Continuar") no máximo duas vezes (24 h e 72 h), **se a Meta aprovar como utilidade** (a verificar; lembrete recorrente pode ser tratado como marketing). Sem lembrete aprovado, vale o botão "Começar a travessia" da tela misteriosa e do resultado. Decisão 15.21.

## 3. Telefone como entrega, e a verificação

### 3.1 A entrega bem-sucedida verifica o número?

Não. O status `delivered` da Meta garante só isto:

| Garante                                                                   | Não garante                                                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| O número existe como conta de WhatsApp                                    | Que quem digitou é o dono do número (um terceiro recebe do mesmo jeito)         |
| A mensagem chegou ao aparelho com a conta ativa                           | Que alguém leu (`read` depende de a pessoa ter confirmações de leitura ligadas) |
| O telefone não é fixo nem sem WhatsApp (sinal útil: `whatsapp_reachable`) | Que a pessoa que abre o link ou o app depois seja a mesma                       |

**Complementa, não substitui, o OTP.** Serve como sinal de alcançabilidade (evita mandar código para número que nunca recebe) e como métrica, mas não pode liberar acesso a memória, histórico e tipo (o risco que o OTP existe para fechar). Também não existe atalho "OTP embutido na mensagem do Mapa": código de acesso exige template de **autenticação** (a Meta recategoriza conteúdo misto) e continuaria sem provar quem digitou.

### 3.2 Recomendação: verificar antes de enviar

Enviar mensagem iniciada pela empresa a um número digitado e não verificado (ADR 0022) abre três problemas: spam a terceiros, **queda da qualidade do número** (o mesmo número envia o OTP e atende o agente) e **tipo do Eneagrama envenenado** (alguém faz o teste com o telefone de outra pessoa). A opção recomendada resolve os três e, de quebra, marca o número como verificado (`phone_verified_at`) já no site:

1. Cartão (antes do resultado): nome, e-mail, telefone, consentimentos.
2. "Enviamos um código para (48) 9XXXX-8888" (template de autenticação, o mesmo da voz).
3. A pessoa digita o código (6 dígitos). **Confirmou:** grava tudo, `phone_verified_at`, envia o link do resultado e mostra o resultado.
4. **Não recebeu ou não quer:** "Ver agora, sem WhatsApp". Mostra o resultado, grava com o telefone **não verificado** e **não envia nada** por WhatsApp. O login no app vai pedir o OTP de qualquer jeito.

Custo: duas mensagens pagas por cadastro verificado (autenticação + utilidade); o atrito é um código de 6 dígitos no último passo, com saída. **Alternativas:**

| Alternativa                                                                                                                                                                                                                          | Prós                                            | Contras                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Enviar direto ao telefone digitado (literal do pedido)                                                                                                                                                                               | Zero atrito extra                               | Contraria o ADR 0022; spam a terceiros; qualidade do número; tipo envenenável. **Não recomendo**                                    |
| **Iniciada pela pessoa** ("Quero meu Mapa", botão `wa.me` com o código da tentativa): a mensagem recebida do número **prova a posse** (a Meta autentica o remetente) e abre a janela de 24 h, na qual o envio é livre e sem template | Verifica o número sem OTP, custo zero, sem spam | A pessoa precisa mandar uma mensagem (menos conversão); depende do agente tratar o código. Boa **reserva** quando o OTP falhar (P2) |

### 3.3 Reuso: o núcleo do OTP sai de `features/voice`

O OTP agora serve ao site (Vercel) e à voz (Render). Código compartilhado não pode ficar em uma feature (regra: features independentes). Proposta: **`src/integrations/phone-verification/`** (padrão de `integrations/ai`), com domínio puro (código, HMAC, política, bloqueio), porta `OtpChannel`, repositório das RPCs e o adaptador WhatsApp. A imagem do Render já copia `src/integrations`. O que é específico da voz (sessão de 90 dias, `requireVoiceSession`, rotas `/api/voice/otp/*`) continua em `features/voice`. No site, o OTP não emite sessão: devolve um **comprovante de uso único** (`verificationId`, 15 min, ligado ao `phone_hash`) que a RPC de gravação consome para preencher `phone_verified_at`. Este ajuste muda os caminhos de arquivo do `voice-otp-plan.md` (registrado lá).

## 4. Formato da entrega: link, PDF anexado ou texto

O formato final do Mapa é o **PDF** (decisão do dono). A pergunta é o que mandar **em cada momento**.

| Opção                                                   | Prós                                                                                                                                                                                                          | Contras                                                                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Template com botão de link para página protegida** | Reaproveita a tela `Results` (já completa para os 9 tipos, calculada de `answers`), sem PDF nem ficha nova; mensagem curta e barata de aprovar; a página permite imprimir/salvar em PDF e depois exibir o PDF | Link com dado sensível: quem tiver o link vê o resultado. Exige rota protegida e token                                                                    |
| **B. Template com documento PDF**                       | Entrega o artefato final, funciona sem internet depois de baixado                                                                                                                                             | Exige ficha do tipo (só o Tipo 9 existe), dados da acolhida, cifra e o upload do arquivo à Meta. Fica no aparelho e nos servidores da Meta; sem revogação |
| **C. Texto resumido no template**                       | Mais simples                                                                                                                                                                                                  | Dado sensível em texto de template (registro na Meta e no histórico), cabe pouco, não é o Mapa                                                            |

**Recomendação (por fase):**

- **Fase 0b (imediata, todos os tipos): A**, com um segundo botão de resposta rápida "Começar minha acolhida" que abre a janela de 24 h. Mensagem de **utilidade** com botão de URL para `/r/<token>`: o resultado guardado, completo, hoje.
- **Fase 0d (depois da acolhida): B**, como mensagem livre na janela aberta ou com o template T3. Mensagem de utilidade com **documento PDF** (Mapa de Partida), mais botão para abrir no navegador.
- **Travessia (fase 3, dia 182): B** pelo template T3 (a janela estará fechada).
- **C descartada** (sensível demais para o texto).

**Token do link (fase 0b):** 32 bytes aleatórios, só o `sha256` no banco, **validade de 30 dias, reutilizável, revogável**, ligado ao `assessment_id`. Uso único foi descartado porque pré-visualizadores de link e o próprio aparelho podem consumir o token antes da pessoa (o ADR 0018 já evitou isso com fragmento e POST). Cabeçalhos: `noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`; a página **não mostra e-mail nem telefone**. Quem perde o link pede outro pelo app (depois do OTP). Como a Meta pede o prefixo fixo na URL do botão, o domínio definitivo do site tem de estar definido **(a verificar: domínio de produção)**.

## 5. Regras da Meta (templates)

Fontes: documentação oficial da Meta consultada em 2026-12-22 (`templates`, `pricing`, `template-categorization`). O que não foi confirmado está marcado **(a verificar)**.

### 5.1 Os três templates

| #   | Nome sugerido                   | Categoria          | Quando                                                                       |
| --- | ------------------------------- | ------------------ | ---------------------------------------------------------------------------- |
| T1  | `the_self_map_codigo`           | **AUTHENTICATION** | Código de verificação (site e app/voz). **Um só template** para os dois usos |
| T2  | `the_self_map_resultado_pronto` | **UTILITY**        | Fase 0b: link do resultado                                                   |
| T3  | `the_self_map_mapa_documento`   | **UTILITY**        | Fases 1 e 3: PDF do Mapa (cabeçalho DOCUMENT)                                |

**T1 (autenticação)**, criado como no restante do plano de OTP: corpo fixo da Meta (código + recomendação de segurança), validade de 10 min no rodapé, botão **Copiar código**, idioma `pt_BR`. Envio com o código **duas vezes** no corpo (corpo e botão URL), até 15 caracteres, para **número de telefone, nunca BSUID** (erro 131062 com `recipient`). O trecho da documentação sobre "handshake" parece valer só para os botões de toque único/zero (Android); **a verificar** que o botão de copiar não o exige.

**T2 (utilidade, resultado)**

| Parte         | Conteúdo proposto                                                                                                                                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nome e idioma | `the_self_map_resultado_pronto`, `pt_BR`                                                                                                                                                                                    |
| Corpo         | "Olá, {{1}}. O seu resultado do Mapa Inicial do The Self Map está guardado. Toque no botão para abrir. O link é pessoal e vale por 30 dias."                                                                                |
| Rodapé        | "Ferramenta de autoconhecimento. Não é diagnóstico."                                                                                                                                                                        |
| Botões        | (1) URL, texto "Abrir meu resultado" (até 25 caracteres), `https://<domínio>/r/{{1}}` (variável **só no final**); (2) resposta rápida "Começar minha acolhida" (ao tocar, a pessoa "fala primeiro" e abre a janela de 24 h) |
| Variáveis     | corpo `{{1}}` = primeiro nome (sem quebra de linha, sem tabulação, sem 4 espaços seguidos, até ~30 caracteres, sanitizado); botão `{{1}}` = token em base64url (43 caracteres)                                              |
| Amostras      | A Meta exige exemplos de cada variável na criação                                                                                                                                                                           |

**T3 (utilidade, documento)**

| Parte            | Conteúdo proposto                                                                                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cabeçalho        | `DOCUMENT` (amostra em PDF obrigatória na criação)                                                                                                                           |
| Corpo            | "{{1}}, o seu {{2}} está pronto e segue em PDF. Ele também fica no botão abaixo." (`{{2}}` = "Mapa de Partida" ou "Mapa da Travessia")                                       |
| Botão            | URL "Abrir no navegador", `https://<domínio>/mapa/{{1}}`                                                                                                                     |
| Envio do arquivo | Subir o PDF pela API de mídia (id de mídia) e referenciá-lo no cabeçalho; **não** expor uma URL pública do arquivo (ADR 0019: o arquivo é cifrado e só a nossa rota decifra) |

### 5.2 Categoria: o convite para baixar o app

Utilidade tem regra estrita: o conteúdo tem de ser **não promocional**; modelo com conteúdo misto (utilidade e marketing) é tratado como **marketing**, e a Meta **recategoriza de UTILITY para MARKETING sem aviso prévio** quando detecta (desde abril de 2025 a mudança é imediata se já houve advertência). Convidar para baixar o app é conteúdo promocional/persuasivo. **Recomendação: não pôr o convite nos templates T2/T3.** O convite fica (a) na página do resultado e do mapa, (b) dentro da conversa quando a janela de 24 h estiver aberta (mensagem livre), (c) opcionalmente num template de **marketing** à parte, só para quem marcou a caixa de marketing. Marketing custa mais e tem limite de frequência por pessoa **(a verificar)**. Decisão 15.7.

### 5.3 Janela de 24 horas, opt-in e opt-out

- **Janela:** mensagem iniciada pela empresa fora da janela só pode ser template aprovado. Se a pessoa responde ou toca num botão de resposta rápida, abre uma janela de 24 h em que o agente pode enviar mensagens livres (no repo: `isWithinServiceWindow`). Fora dela, de novo, só template.
- **Opt-in:** a Meta exige consentimento para receber mensagens da empresa no WhatsApp, informando o nome da empresa e que o canal é o WhatsApp. O cartão ganha uma caixa **obrigatória para receber no WhatsApp** e um registro próprio no ledger: **novo valor `whatsapp_messages` no enum `consent_type`** (versão do texto, data, origem `eneagrama_card`). Sem a caixa, nada é enviado (cai em "ver agora, sem WhatsApp").
- **Opt-out:** o repo já trata "SAIR/PARAR" (`opt-out.ts`) e guarda `whatsapp_contacts.opted_out_at`. Antes de qualquer envio de T2/T3, conferir esse campo. O código de verificação (T1) é segurança e não segue o opt-out de marketing, mas a pessoa pode parar de usar o app.

### 5.4 Custo no Brasil

A Meta cobra **por mensagem entregue**, com tarifa por mercado e por categoria (autenticação, utilidade, marketing; serviço é gratuito). O valor da tabela do Brasil **não foi confirmado nesta análise: a verificar** na tabela vigente (WhatsApp Manager > Faturamento, ou a tabela de preços por mercado). Fórmula: `custo por cadastro verificado = tarifa(autenticação) + tarifa(utilidade)`; Partida e Travessia somam uma utilidade cada. Se uma utilidade for recategorizada para marketing, o custo sobe e entra o limite de frequência. Há também verificação do negócio e teto diário de destinatários novos na WABA **(a verificar)**: pode ser o gargalo do lançamento.

### 5.5 Aprovação: passo a passo e prazo

1. WhatsApp Manager (Business Manager) > **Modelos de mensagem** > Criar.
2. Escolher a categoria (Autenticação para T1; Utilidade para T2 e T3), nome em minúsculas e sublinhado, idioma **Português (BR)**.
3. T1: opções do modelo de autenticação (botão Copiar código, validade 10 min, recomendação de segurança). T2/T3: cabeçalho, corpo com variáveis e **amostras**, rodapé, botões. Para T3, subir um PDF de amostra.
4. Enviar para análise. **Prazo documentado: a análise pode levar até 24 horas**; costuma ser mais rápida (minutos a poucas horas), sem garantia. Status final por e-mail aos administradores e pelo webhook `message_template_status_update`.
5. Se reprovar: editar e reenviar ou recorrer. Depois de aprovado, aparece "Ativo, qualidade pendente"; qualidade ruim pode **pausar** ou **desativar** o modelo (impacto direto nas envios).
6. Registrar nome e idioma aprovados nas variáveis `WHATSAPP_OTP_TEMPLATE`, `WHATSAPP_RESULT_TEMPLATE`, `WHATSAPP_MAP_TEMPLATE`.

Os pontos que mais reprovam: variável solta no corpo sem texto em volta, texto com linguagem promocional em modelo de utilidade, URL curta de terceiros (usar o nosso domínio).

## 6. Reuso da integração WhatsApp do repo

| Necessidade          | O que existe                                                                                                                                                                                                                                           | O que falta                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enviar               | `createGraphClient` (`sendText`, `markReadWithTyping`, timeout, `GraphApiError` com `code`, `fbtraceId`, `isTransient`, `isAuthFailure`); conexão única com token cifrado em `whatsapp_connections` (`decryptToken`)                                   | **`sendTemplate`** genérico (nome, idioma, `components`), que T1, T2 e T3 usam; upload de mídia para o documento (T3). Sempre com `to` (telefone), nunca `recipient`                                                                                        |
| Status de entrega    | O webhook já recebe `status` (`sent`, `delivered`, `read`, `failed` com código) e chama `store.updateMessageStatus(wamid, ...)` com regra de não retroceder (`shouldAdvanceStatus`). Hoje só atualiza `whatsapp_messages`, que exige `conversation_id` | Estender `updateMessageStatus` para **também** atualizar a tabela nova de envios (por `wamid`); ignorar silenciosamente wamid desconhecido continua valendo                                                                                                 |
| Tentativas           | Inngest já roda `whatsapp/reply` com `retries: 2` e chave de concorrência (`reply-job.server.ts`); `GraphApiError.isTransient` separa erro de rede/5xx/429 de erro definitivo                                                                          | Função Inngest `whatsapp/deliver` (T2 e T3) com **3 tentativas** só para erros transitórios, idempotente pela linha de envio. O OTP (T1) do servidor de voz não usa Inngest: tenta uma vez e responde 202 (a pessoa pede reenvio)                           |
| Janela e opt-out     | `isWithinServiceWindow`, `isOptOut`, `whatsapp_contacts.opted_out_at`                                                                                                                                                                                  | Conferir `opted_out_at` antes de T2 e T3                                                                                                                                                                                                                    |
| Número sem WhatsApp  | `GraphApiError.code` já chega nos logs e nos testes (ex.: 131047)                                                                                                                                                                                      | Mapear o código de "mensagem não entregável" (131026, **a verificar** na tabela de erros da Meta) para `no_whatsapp`; ler os códigos de template inexistente, pausado ou desativado (família 132xxx, **a verificar**) como falha de configuração com alerta |
| Respostas à mensagem | Todo contato novo no número oficial vira lead e o agente conduz (ADR 0009)                                                                                                                                                                             | Decisão 15.9: **uma resposta ao Mapa vai para o agente** (recomendado) ou para um humano                                                                                                                                                                    |

**Quando o número não tem WhatsApp:** o envio do código ou do link falha com erro definitivo; o registro vai a `failed` com `no_whatsapp`. No site, a tela do código já oferece "Ver agora, sem WhatsApp" depois de 45 s para **todos**; no app, o login avisa que precisa de WhatsApp ou de outro canal (SMS, reserva opcional do plano do OTP). Telefones fixos (10 dígitos) são recusados já no formulário, que só aceita celular (a regra atual do `waitlist/phone.ts` aceita fixos: **decisão 15.10**).

## 7. Banco e métricas

### 7.1 Tabela de envios (`whatsapp_template_sends`, sem conteúdo)

| Coluna                                                             | Regra                                                                |
| ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `id` bigint identity                                               |                                                                      |
| `purpose`                                                          | `check in ('otp','result_link','map_partida','map_travessia')`       |
| `contact_id` bigint, nulo, FK `on delete set null`                 | OTP pode não ter contato                                             |
| `phone_hash` text                                                  | HMAC (mesma chave dos envios de OTP); **sem telefone em claro**      |
| `ref_id` uuid, nulo                                                | `attempt_ref` do teste, `map_id` ou desafio de OTP                   |
| `template_name` text                                               |                                                                      |
| `status`                                                           | `queued, sent, delivered, read, failed, suppressed`                  |
| `wamid` text unique, nulo                                          |                                                                      |
| `error_code` text, nulo                                            | código da Meta ou `no_whatsapp`, `opted_out`, `template_unavailable` |
| `attempts` smallint                                                |                                                                      |
| `queued_at, sent_at, delivered_at, read_at, failed_at` timestamptz | para latência                                                        |

Sem texto, variáveis, link, token nem PDF. RLS ligada; leitura só `admin`; escrita só `service_role` (colunas de status). Índices em `(status, queued_at)`, `(purpose, queued_at)` e `wamid`. Retenção de 90 dias (o `phone_hash` é pseudonimizado, mas é dado pessoal). O **link com token** vive em tabela própria (`result_access_tokens`: `token_hash`, `assessment_id`, `expires_at`, `revoked_at`, `first_opened_at`), nunca em `whatsapp_template_sends`.

### 7.2 Métricas (RPC `security definer`, só `is_staff()`, agregados com supressão abaixo de 5)

| Métrica           | Definição                                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Taxa de entrega   | `delivered / (sent + failed)` por finalidade e por dia                                                                                                                       |
| Latência          | p50 e p90 de `delivered_at - sent_at`                                                                                                                                        |
| Falhas por causa  | contagem por `error_code` (inclui `no_whatsapp` e `template_unavailable`)                                                                                                    |
| Leitura           | `read / delivered` (só indicativo)                                                                                                                                           |
| Funil do cadastro | concluídos -> cartão preenchido -> código enviado -> verificado -> resultado entregue -> link aberto (`result_viewed` com contato) -> acolhida concluída -> Partida entregue |
| Verificação       | verificados / códigos enviados; tempo até confirmar                                                                                                                          |
| Alerta            | taxa de entrega < 90% em 1 h; qualquer `template_unavailable`; conexão `needs_reconnect`                                                                                     |

## 8. A acolhida (dia 0): origem dos dados pessoais do Mapa de Partida

A especificação define a **conversa de acolhida** no dia 0 (estado de hoje, frase literal, objetivo) e a **descoberta dos dias 0 a 7** (pelo menos 3 áreas). Revisão da minha recomendação anterior (formulário primeiro): como a especificação pede conversa e o dono quer WhatsApp, a recomendação passa a ser **acolhida roteirizada no WhatsApp**, com o formulário web como alternativa de acessibilidade ("prefiro escrever") numa fase posterior.

### 8.1 Por que roteirizada e não conversa livre com o modelo

| Critério                          | Roteirizada (máquina de estados + botões)                     | Livre (o modelo conduz e extrai)    |
| --------------------------------- | ------------------------------------------------------------- | ----------------------------------- |
| "Frase literal" e "palavras dela" | Cópia **literal** da mensagem + cartão de confirmação         | O modelo pode reescrever sem querer |
| Testabilidade                     | Alta: cada passo tem entrada, validação e saída               | Baixa                               |
| Custo e latência                  | Quase zero de IA                                              | Uma chamada por turno               |
| Tom e calor                       | Mais seco; resolvido com texto escrito pelo Jonatan por passo | Mais natural                        |
| Risco                             | Baixo                                                         | Alucinar áreas, nomes e fatos       |

A IA entra só onde ajuda e é verificável: classificar uma mensagem ambígua, detectar sinal de risco (`detectCrisisSignals`) e, depois, redigir o PDF (seção 10). A conversa livre fica para os registros semanais (fase 2), onde a extração é mais rica e sempre passa por cartão.

### 8.2 Roteiro (texto final do Jonatan; os de baixo são esqueleto)

| #   | O Guia diz                                                                                                                 | A pessoa responde                                             | Gravado                                                                     | Validação                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1   | Apresenta a travessia em 3 frases e pede o aceite de **registrar a jornada** e de **usar o nome de pessoas que ela citar** | Botões "Aceito" / "Agora não"                                 | `consents`: `journey_records` (versão do texto, origem `whatsapp_acolhida`) | Sem aceite, nada de jornada: o Partida não sai                                    |
| 2   | "Como você quer que eu te chame?"                                                                                          | Texto; ou botão "Pode ser {primeiro nome}"                    | `treatment_name` (forma de tratamento)                                      | 1 a 40 caracteres, sem números                                                    |
| 3   | Explica os três estados da armadura **do tipo dela** em poucas linhas e pergunta: "Hoje, onde você se reconhece mais?"     | 3 botões: "No comando", "No automático", "Consciente"         | `state_today`                                                               | Valor da lista                                                                    |
| 4   | "Em uma frase, com as suas palavras: onde você está hoje?"                                                                 | Texto ou áudio (transcrição já existe no repo)                | `quote` (literal)                                                           | 5 a 240 caracteres; **cartão**: "Guardei assim: “...” [Está certo] [Quero mudar]" |
| 5   | "E o que você quer para os próximos seis meses?"                                                                           | Texto ou áudio                                                | `goal` (literal)                                                            | idem; só ajuste gramatical no PDF                                                 |
| 6   | "Em que lugares da sua vida isso aparece? Escolha até 4" (lista: casamento ou relação, trabalho, dinheiro, você mesma(o))  | Lista; para cada uma: "Me conta uma situação em que apareceu" | `area` + `start_fact` (literal)                                             | **Mínimo 3 áreas**; 10 a 300 caracteres por fato                                  |
| 7   | Se citou alguém ("o Paulo"): "Posso escrever o nome dele no seu mapa, ou prefere 'seu marido'?"                            | Botões "Manter o nome" / "Usar o papel"                       | `journey_people.name_use`                                                   | Obrigatório para cada pessoa citada                                               |
| 8   | "Vou montar o seu Mapa de Partida. Em alguns minutos ele chega aqui."                                                      | --                                                            | dispara a geração                                                           | `journey_missing_requirements` sem pendência                                      |

Detecção de nomes: a pessoa informa **nome e papel** num passo guiado ("Quem está nisso? nome e quem é para você"); o sistema não tenta adivinhar nomes em texto livre. Qualquer mensagem passa por `detectCrisisSignals` antes de avançar; sinal de risco interrompe o roteiro, responde com o protocolo (CVV 188, SAMU 192) e grava `journey_risk_events` (seção 9).

### 8.3 Ambiguidade da especificação a decidir

A tabela de dados diz "áreas: dias 0 a 7, mínimo 3", mas o gatilho do Partida cita só estado, frase e objetivo. Se o Partida só saísse com 3 áreas ao fim da semana, **não** seria "logo depois do teste". Proposta: a acolhida coleta **ao menos 3 áreas, uma situação cada**, para o Partida sair no dia 0; os dias 0 a 7 **aprofundam** (mais fatos, pessoas, correções) e cada correção gera uma **nova versão** (a especificação já prevê "pedir correção"). Decisão 15.20.

### 8.4 Abandono e retomada

O estado da acolhida fica no banco (`journey_intake.step`), então a pessoa retoma de onde parou ao voltar. Passados 24 h sem janela aberta, só um template (T4) reabre a conversa (decisão 15.21). A mensagem "Começar minha acolhida" do resultado e o botão "Começar a travessia" da tela misteriosa são os dois pontos de entrada.

### 8.5 Onde vive o código (regra de arquitetura)

Nova feature `src/features/journey/` com o roteiro como **máquina de estados pura** (`acolhida/state-machine.ts`, entrada: mensagem ou resposta interativa; saída: próximo passo, o que gravar, o texto a enviar). O agente do WhatsApp **não importa `journey`**: o webhook consulta uma **porta** `JourneyIntakePort` (mesmo padrão do `LeadToolsFactory` do ADR 0009), injetada na raiz de composição `src/integrations/inngest/functions.ts`. Se existe acolhida ativa para o contato, a mensagem vai ao roteiro; senão, ao agente de sempre. O parser do webhook precisa entender **respostas de botão e lista** (tipos `interactive`/`button`); hoje `payload.ts` **não foi verificado** para isso (a verificar; provável extensão pequena).

## 9. Modelo de dados da jornada, e o que o Guia extrai (voz e WhatsApp)

O **contrato** é a tabela "Dados que a jornada precisa guardar" da especificação. O plano 10 (seção 5) já definiu as tabelas `journey_*`; aqui estão o mapeamento campo a campo, as mudanças que o princípio do "ponto de partida" exige, o RLS e o consentimento.

### 9.1 Campo da especificação -> onde fica -> quem grava

| Campo da especificação                                            | Tabela e coluna                                                                                                                                                                   | Obrigatório (bloqueia)                                     | Quem grava e como                                                      |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| Nome e forma de tratamento                                        | `crm_contacts.full_name`; `journey_intake.treatment_enc`                                                                                                                          | Sim                                                        | Cadastro; acolhida (passo 2)                                           |
| Percentual dos 9 tipos                                            | `assessment_results.scores` (**hipótese**, imutável)                                                                                                                              | Sim                                                        | RPC do teste (fase 0a), recalculado no servidor                        |
| Tipo predominante e os dois seguintes                             | derivado de `scores`; cópia `journeys.test_primary_type` no dia 0                                                                                                                 | Sim                                                        | RPC cria a jornada                                                     |
| Estado de hoje                                                    | `journey_intake.state_today` (`command/auto/conscious`)                                                                                                                           | Sim                                                        | Acolhida (passo 3, botões)                                             |
| Frase literal sobre onde está                                     | `journey_quotes` (`source='intake'`) + `journey_intake.phrase_ref`                                                                                                                | Sim                                                        | Acolhida (passo 4) com cartão de confirmação                           |
| Objetivo para os seis meses                                       | `journey_intake.goal_enc`                                                                                                                                                         | Sim                                                        | Acolhida (passo 5)                                                     |
| Onde a armadura aparece (4 áreas)                                 | `journey_areas` (`area`, `start_fact_enc`, `now_fact_enc`)                                                                                                                        | Sim, **3 ou mais**                                         | Acolhida (passo 6) e descoberta dias 0 a 7                             |
| Pessoas citadas (nome e papel)                                    | `journey_people` (`name_enc`, `role_enc`, `name_use`, `mention_count`)                                                                                                            | Não                                                        | Acolhida (passo 7) e conversas, sempre com a pergunta de manter o nome |
| Registros semanais de vale ou pico (título, mês, o que aconteceu) | `journey_moments` (`kind`, `journey_day`, `intensity`, `title_enc`, `what_happened_enc`)                                                                                          | Sim, **3 vales e 3 picos**                                 | Reflexão semanal (fase 2), por cartão                                  |
| "O que ficou" nas palavras dela                                   | `journey_moments.what_stayed_enc` + `source_ref`                                                                                                                                  | Sim                                                        | Reflexão semanal, literal confirmado                                   |
| Estado da semana                                                  | `journey_reflections.week_state`                                                                                                                                                  | Sim                                                        | Reflexão semanal (botões)                                              |
| Tempo até perceber o sinal de alerta                              | `journey_reflections.alert_lag` (`days_after`, `same_day`, `in_the_moment`, `not_noticed`)                                                                                        | Sim                                                        | Reflexão semanal (botões)                                              |
| Sinais de asa e subtipo                                           | `journey_signals` (`kind`, `value`, `user_confirmation`)                                                                                                                          | Não ("ainda em observação")                                | O Guia **propõe**; só **ela confirma**                                 |
| **Tipo reconhecido por ela** (princípio central)                  | `journey_signals` (`kind='type'`, `value`, `user_confirmation`, `confirmed_at`, `evidence_enc`); `journeys.confirmed_type` e `type_confirmed_at` (derivados do último confirmado) | Não; sem ele a Travessia diz "ainda em observação" (15.18) | Fluxo de reconhecimento (seção 13.3)                                   |
| Frases marcantes com data                                         | `journey_quotes` (`journey_day`, `source`, `text_enc`, `source_ref`)                                                                                                              | Sim, **1 ou mais**                                         | O Guia propõe "posso guardar essa frase?"; ela confirma                |
| Carta para a pessoa do início                                     | `journey_letters` (`body_enc`, `written_day`)                                                                                                                                     | Não                                                        | Exercício do mês 6, até o dia 175                                      |
| Estado da jornada: início, pausa, dias                            | `journeys` (`started_at`, `status`), `journey_pauses` (`paused_at`, `resumed_at`); `journey_day(id)` = dias corridos menos pausas; limite `JOURNEY_DAYS = 182`                    | --                                                         | Sistema; pausar e retomar pelo app/WhatsApp                            |

### 9.2 O que o princípio do ponto de partida muda no modelo

| Mudança                                                                                                                                                                                                    | Motivo                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `assessments` e `assessment_results` são a **hipótese**: nunca recebem "tipo confirmado"                                                                                                                   | Mantém o resultado do teste como foi calculado e permite comparar "padrão do teste" e "tipo reconhecido"          |
| `journeys.test_primary_type` (cópia no dia 0) e **`journeys.confirmed_type`** separados (o plano 10 tinha só `type` e `type_confirmed_at`)                                                                 | O reconhecido pode ser outro tipo; a Travessia usa a ficha do **reconhecido**, o Partida usa a do padrão do teste |
| Confirmação é um **ledger** em `journey_signals` (append-only por pessoa): cada passo "reconheci", "ainda não sei" ou "descartei" é uma linha com data e frase dela; `rejected` guarda o que ela descartou | Pode confirmar, mudar de ideia e voltar; o Guia sabe o que já foi descartado                                      |
| Refazer o teste depois do dia 0 grava **nova hipótese** (nova linha em `assessments`) e **não altera** a jornada                                                                                           | O "antes" do Mapa da Travessia continua sendo o dia 0                                                             |
| A ficha do tipo e as asas e subtipos do **reconhecido** precisam existir (não só as do tipo mais forte)                                                                                                    | Se ela reconhecer o 6 e só houver ficha do 9, a Travessia espera (R2)                                             |

### 9.3 Tabelas (resumo; colunas completas no plano 10, seção 5.2)

`journeys`, `journey_pauses`, `journey_intake`, `journey_areas`, `journey_people`, `journey_reflections`, `journey_moments`, `journey_quotes`, `journey_signals`, `journey_letters`, `journey_maps`, `journey_map_files`, `journey_risk_events`, `journey_risk_reviews`, `journey_notifications`. Alterações pedidas pela especificação:

- `journey_intake`: acrescenta `step` (passo atual do roteiro), `treatment_enc`, `phrase_ref` (quote do passo 4), `channel` (`whatsapp`, `voice`, `form`).
- `journey_signals`: `kind` inclui `type`; `value` guarda o tipo (`'6'`) ou a chave de asa/subtipo.
- `journeys`: acrescenta `test_primary_type`, `confirmed_type`, `type_confirmed_at` e `period_days smallint not null default 182` (a constante do código aparece também aqui para o mapa congelado saber a regra com que foi gerado).
- Gatilhos como **funções**, não colunas: `journey_day`, `journey_stage(id)` (`acolhida`, `descoberta` 0-7, `semanal`, `aviso_175`, `rascunho_180`, `entrega_182`) e `journey_missing_requirements(id, kind)`, que lê o contrato acima.

### 9.4 RLS, cifra e consentimento

- **Cifra:** texto da pessoa (frase, objetivo, fatos, nomes, títulos, o que ficou, carta, evidências) em `*_enc` com a DEK por pessoa (ADR 0013, AAD `tabela:id:contact_id`); estados, intensidades, dias, tipos e flags em claro, para a curva e as barras sem decifrar. **Dependência:** a cifra só existe na branch do Mentor; sem ela, a fase 0c não guarda dado real (só fixtures).
- **RLS:** ligada em todas, `revoke all` de `anon`, `authenticated` e `service_role` com grants por coluna; o dono lê as próprias linhas (`contact_id = current_contact_id()`) e **nenhuma policy para a equipe**; escrita só por server function ou RPC `security definer`. Equipe vê **agregados** por RPC com supressão de grupos menores que 5 e, na revisão de risco, só o **rascunho do mapa** com `audit_log`.
- **Consentimento (ADR 0007):** `journey_records` (obrigatório para ter jornada, inclui o uso de nomes de terceiros), `journey_risk_review` (ciência da revisão humana) e `ai_memory` (memória do Guia), todos separados e datados; pausar a memória não pausa a jornada; "apagar tudo" apaga linhas, arquivos e zera a DEK.

### 9.5 O que o Guia extrai das conversas, e como (sempre com confirmação dela)

Regra única: **o modelo nunca grava**. Ele chama uma ferramenta que devolve um **cartão**; a gravação é uma função de servidor disparada pela confirmação da pessoa. Valores categóricos vêm de botão; texto livre é **copiado literal** da mensagem dela.

| Campo                                         | Como o Guia extrai                                                                                                                              | Confirmação no WhatsApp                                                      | Confirmação na voz                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Frase marcante                                | Propõe um trecho **que existe literalmente** em uma mensagem dela (verificação de substring normalizada antes de mostrar)                       | Cartão: "Posso guardar esta frase? “...” [Guardar] [Não]"                    | Lê de volta e pergunta "posso guardar?"; só grava com "sim" |
| Vale ou pico                                  | Ao fim da semana pergunta "foi vale ou foi pico?" (botões); ela dá o título (até 5 palavras), o que aconteceu e a intensidade de 1 a 5 (botões) | Cartão com título, resumo dela e intensidade [Registrar] [Corrigir]          | Lê de volta; grava depois do "sim"                          |
| O que ficou                                   | Pergunta "o que ficou disso?" e **copia a resposta**                                                                                            | Cartão literal                                                               | Lê de volta                                                 |
| Estado da semana e tempo até perceber o sinal | Perguntas fixas com botões                                                                                                                      | Botões                                                                       | Pergunta fechada, resposta em uma palavra                   |
| Pessoas e papéis                              | Só quando ela cita; pergunta "posso escrever o nome ou prefere o papel?"                                                                        | Botões                                                                       | Pergunta falada                                             |
| Asa e subtipo                                 | **Propõe como hipótese** com base em situações que ela contou ("isso soa como a firmeza do 8; faz sentido?")                                    | Botões "Faz sentido" / "Ainda não sei" / "Não"; só `confirmed` entra no mapa | Idem, falado                                                |
| Tipo reconhecido                              | Fluxo da seção 13.3                                                                                                                             | Cartão em dois passos                                                        | Idem                                                        |
| Fatos das áreas                               | Acolhida (roteiro) e, depois, quando ela volta ao tema                                                                                          | Cartão literal                                                               | Lê de volta                                                 |

**Voz:** a voz hoje só tem a ferramenta de busca na base. Para a jornada ela ganha as mesmas ferramentas com **confirmação falada** e usa a identidade da **sessão do OTP**, nunca o telefone do corpo. O áudio/transcrição de voz pode errar: por isso a gravação só ocorre depois de ler de volta e ouvir "sim", e o texto gravado é o **confirmado**, não a transcrição bruta.

**Conferência das aspas contra as transcrições:** (1) no **momento da captura**, antes de mostrar o cartão, o servidor confirma que o trecho proposto é substring normalizada de uma mensagem dela (WhatsApp) ou do turno do usuário (voz); (2) na **geração do PDF**, toda aspa é comparada com o texto **confirmado e guardado** (`text_enc`), não com a transcrição. Assim a transcrição não precisa ser mantida por seis meses (minimização, ADR 0007), e a regra "frases entre aspas são literais dela" vale nas duas pontas.

## 10. Geração do PDF

### 10.1 O que existe, e HTML/CSS com Chromium versus react-pdf

| Pergunta                             | Resposta (verificada em 2026-12-22)                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O repo atual gera PDF?               | **Não.** `unpdf` só lê PDF. Não há `puppeteer`, `playwright`, `@react-pdf/renderer`, `pdfkit` nem `pdf-lib` no `package.json`. O gerador existe só na branch `feat/mapas-p0-p2` (react-pdf, A3, 2 páginas, fontes embutidas, fixtures e testes)                                                                                                                                                                                                                                                             |
| O Docker do Render suporta Chromium? | **Suporta tecnicamente**: o serviço é Docker (`node:24-slim`, Debian), onde se instala `chromium` por `apt` ou usa a imagem do Playwright. **Mas não no `guia-voz`**: o plano é `starter`, que tem RAM de ordem de **512 MB (a verificar no painel)**, e um Chromium por renderização consome centenas de MB além do tempo de CPU. Um PDF ao lado de ligações ao vivo pode derrubar a ligação (a premissa do dono é zero falha com o público), e a imagem de voz só copia `voice`, `agent` e `integrations` |
| Alternativas de infra para Chromium  | (a) **serviço separado** no Render (`guia-mapas`, Docker, plano com 2 GB ou mais, acionado por job); (b) `@sparticuz/chromium` na Vercel (binário de mais de 50 MB comprimido, risco no empacotamento do Nitro, cold start)                                                                                                                                                                                                                                                                                 |
| O que a especificação pede           | Fidelidade ao desenho (A3, paleta, Fraunces e Inter, símbolo com setas, preto e branco legível). Os PDFs da Ana foram feitos por **impressão de navegador** de artboards HTML do quadro "Mapas The Self"                                                                                                                                                                                                                                                                                                    |

| Critério                     | **react-pdf no servidor do site (Vercel + Inngest)**, como no ADR 0019                               | HTML/CSS + Chromium                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Fidelidade ao HTML do quadro | Boa mas **recriada** em primitivas (sem grid, sombra, `marker`, `textPath`); já feita para o Partida | Total, direto do artboard                                                          |
| Infra nova                   | Nenhuma                                                                                              | Serviço de Chromium separado, imagem, memória, cold start                          |
| Risco às ligações            | Nenhum (roda na Vercel)                                                                              | Alto se no `guia-voz`; zero se em serviço separado                                 |
| Testabilidade                | Alta (Vitest: renderiza, conta páginas, extrai texto com `unpdf`)                                    | Média (precisa de navegador na CI)                                                 |
| Segurança do texto da pessoa | Texto vai para o PDF sem passar por HTML (sem XSS)                                                   | HTML com texto dela dentro de um navegador: exige escape rigoroso e rede desligada |
| Tamanho e velocidade         | ~0,5 MB, segundos                                                                                    | Parecido, mais lento no frio                                                       |
| Acessibilidade do arquivo    | Sem PDF etiquetado                                                                                   | Chromium gera PDF etiquetado em parte (não verificado)                             |

**Recomendação: manter react-pdf** (decisão já tomada no ADR 0019 e **já implementada** para o Partida), integrar a branch e fazer o **spike P0** que o ADR exige: comparar cada página renderizada com a da Ana e aprovar com o `ux-designer`. O HTML do quadro "Mapas The Self" continua como **referência visual**, não como motor. **Gatilho para o plano B** (Chromium em serviço separado, nunca no `guia-voz`): o spike falhar em seta e rótulo legíveis em preto e branco, fonte embutida, diferença que o design rejeite ou tempo acima de 15 s; a camada `pdf/` troca sem mexer em domínio, schema nem geometria. Se o dono preferir HTML/CSS por fidelidade, o caminho é um serviço `guia-mapas` separado, com custo fixo adicional (decisão 15.19).

### 10.2 Onde roda, onde guarda, como entrega

| Etapa                    | Decisão                                                                                                                                                                                                                                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Onde roda                | Função Inngest `maps/generate` no servidor do **site (Vercel, `maxDuration` 300)**. O PDF é montado e devolvido como caminho; nunca no servidor de voz                                                                                                                                                                                   |
| Onde guarda              | `journey_maps.content_enc` (JSON validado e congelado, cifrado). O PDF **pode ser regenerado** desse JSON; se for guardado, vai cifrado com a DEK em bucket privado do Supabase **sem nenhuma policy** (só `service_role`), nunca com URL assinada (entregaria o texto cifrado). Fase 0: **regenerar sob demanda** (menos dado guardado) |
| Entrega no WhatsApp      | A função decifra em memória, **sobe o PDF à API de mídia da Meta** e envia como documento: mensagem livre se a janela de 24 h está aberta (caso normal, pois a acolhida acabou de acontecer), senão o template T3. Nunca uma URL pública do arquivo                                                                                      |
| Entrega no app e no site | Rota `GET /api/journey/maps/:id/file` com sessão do dono, que decifra e devolve com `Content-Disposition` (`mapa-de-partida-[nome]-[aaaa-mm-dd].pdf`)                                                                                                                                                                                    |
| Correção                 | A pessoa pede pelo chat; gera **nova versão** (`supersedes_id`), a anterior perde o arquivo (ficam as 2 últimas)                                                                                                                                                                                                                         |

### 10.3 Pipeline de texto com regras de tom e verificação

O mapa **não é um texto escrito pelo modelo**: é um gabarito determinístico (ficha do tipo + dados dela) com poucos espaços de prosa.

```
dados da jornada -> journey_missing_requirements (bloqueia se faltar) -> risco aberto? -> revisão humana
   -> gabarito (ficha do tipo, setas calculadas, barras)  ->  espaços de prosa (1 chamada Claude, saída Zod)
   -> VERIFICADOR determinístico (checklist)  ->  falhou: até 2 reparos por bloco, depois revisão humana
   -> juiz curto de genericidade e tom  ->  conteúdo congelado  ->  render  ->  unpdf confere o PDF final
```

| Espaço de prosa (Partida)                 | O modelo escreve                                          | Nunca escreve                                                             |
| ----------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------- |
| `goal`                                    | só gramática                                              | o conteúdo do objetivo                                                    |
| fato de cada área (1 a 2 frases)          | redige a partir do fato literal dela, com `{{pessoa:id}}` | o nome de alguém (o renderizador troca o placeholder conforme `name_use`) |
| escolha e adaptação de 3 primeiros passos | escolhe 3 das 6 a 8 opções da ficha e adapta              | passos novos fora da ficha                                                |

Frases entre aspas (frase dela, "O que ficou", "Suas palavras", carta) e nomes **não passam pelo modelo**: ele devolve `ref` e o renderizador copia o literal confirmado.

**Checklist automático (função pura `map-verifier`), espelhando o checklist da especificação:**

| Regra da especificação                                                                     | Verificação                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nenhuma frase diz "você é o Tipo X"; aparece "não é um veredito, é um ponto de partida"    | Regex no texto do Partida; presença obrigatória da frase fixa                                                                                                                         |
| Palavras proibidas: "ferida", "mito", "diagnóstico" (exceto "não é um diagnóstico")        | Léxico com exceção literal; também "tradição antiga" para origens                                                                                                                     |
| Todo bloco com fato da vida da pessoa                                                      | **Âncora obrigatória**: cada bloco de prosa cita ao menos um termo do fato dela; teste de troca (gerar com outro fato e exigir texto diferente) + juiz                                |
| Frases entre aspas são literais dela                                                       | Toda aspa tem `ref` e é igual ao texto confirmado guardado; a captura já conferiu contra a transcrição                                                                                |
| Setas com ponta, cor e rótulo certos                                                       | Teste de geometria dos 9 tipos contra a tabela da especificação                                                                                                                       |
| Nada sensível na parede                                                                    | Léxico de risco e flag `sensitive`: saúde, crise, luto recente, jurídico, valores de dinheiro, terceiros em tom negativo; trecho sensível sai ou vira texto genérico aprovado por ela |
| Dinheiro sem conselho                                                                      | Bloqueia verbos e termos de recomendação (investir, comprar, valor, produto)                                                                                                          |
| Asa e subtipo nunca na prévia; na Travessia só se confirmados, senão "ainda em observação" | Tipo da união `confirmed                                                                                                                                                              | in_observation`; sem texto livre no segundo caso |
| Texto cabe na página, sem cortar                                                           | Teto de caracteres por slot calibrado no pior caso; `pageCount === 2` via `unpdf`                                                                                                     |
| Rodapé com assinatura e data                                                               | Presença verificada no texto extraído                                                                                                                                                 |
| Formato: frases curtas, sem emoji, sem travessão longo, pt-BR                              | Regex de emoji e travessão; comprimento médio de frase                                                                                                                                |
| Travessia aprovada antes de gerar                                                          | Estado `approved` obrigatório para `generating`                                                                                                                                       |
| Segurança acima de tudo                                                                    | `journey_risk_events` sem `cleared_at` impede `generating`; abre `journey_risk_reviews`                                                                                               |

O prompt do redator é versionado (`writer_prompt_version`), traz as 12 regras de tom, a seção "Como falar" do tipo e o `SAFETY_FLOOR` intacto como primeiro bloco; o modelo é o da família Claude permitida em `models.ts`; custo registrado em `ai_usage` com `feature = 'map'` sem `user_id` (estimativa do plano 10: Partida cerca de US$ 0,05 a 0,10, Travessia US$ 0,25 a 0,50; a medir).

## 11. A tela misteriosa (app e web)

### 11.1 O que a especificação define

Tela 390 x 844, fundo `#141414`, dourado `#D4B26A`, aparece **logo depois da revelação do tipo e antes do PDF**, fica fixa na área do cliente com contador até o dia 182, e o contador **pausa** quando a jornada é pausada. Ordem do conteúdo: (1) "[Nome], o seu Mapa de Partida está pronto."; (2) "Mas existe um segundo mapa."; (3) curva de seis meses em silhueta com seis marcos "?"; (4) selo com cadeado "Abre em [N] dias"; (5) até seis linhas do que ele revela; (6) "Ele só existe se você caminhar."; (7) botão "Começar a travessia" e link "Ver meu Mapa de Partida". Sem urgência falsa, sem contagem em segundos, sem vermelho.

### 11.2 Onde cada superfície nasce

| Superfície                                                 | Fase | Observação                                                                                                                 |
| ---------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------- |
| Bloco escuro no pé da página 2 do PDF do Partida           | 0d   | "Abre em [data]" = `started_at + 182 dias` no momento da geração; nota "a data muda se você pausar" (sugestão do plano 10) |
| Bloco na página do resultado e do mapa (web, `/r/<token>`) | 0d   | Mesmo texto, sem contador de pausa (não há sessão de app)                                                                  |
| **Tela no app (Expo)**                                     | 1    | Depende do login por OTP (seção 3 do plano do OTP); o app hoje é só ligação por voz                                        |

### 11.3 Tela no app: contrato e implementação

- **Endpoint:** `GET /api/journey/status` com `Authorization: Bearer <sessão do OTP>`. As rotas da jornada ficam no **site (Vercel)**, que valida o mesmo token pela RPC de sessão compartilhada (o servidor de voz não copia `features/journey`). O app já tem `WEB_APP_URL`; passa a ter uma segunda base para as rotas da jornada. A sessão e as tabelas de OTP, por serem usadas pelos dois servidores, ganham nome neutro (`phone_otp_challenges`, `app_auth_sessions`) e o código vive em `src/integrations/phone-verification/` (nota no plano do OTP).
- **Resposta:** `{ firstName, day, status: 'active' | 'paused' | 'completed', opensInDays, opensOn, hasPartida, partidaMapId, teaser: { wingOptions: [2], subtypeNames: [3], curveSilhouette: svgPath } }`. O número vem do **servidor** (`182 - journey_day`), nunca do relógio do aparelho; atualiza à meia-noite de America/Sao_Paulo. As opções de asa e os três nomes de subtipo vêm da **ficha do tipo** (do padrão do teste, sem indicar qual é dela). A silhueta da curva vem pronta do servidor como caminho SVG, para o app não carregar conteúdo de referência.
- **Estados:** carregando, `active` ("Abre em N dias", "Abre em 1 dia", "Abre hoje"), `paused` ("Pausado. Volte quando quiser: o mapa espera por você"), dados faltando no dia 182 ("Estamos reunindo o que falta para o seu mapa"), sem rede (reutiliza o `NetInfo` do app), erro.
- **Componentes:** `react-native-svg` para o cadeado e a curva (instalar com `npx expo install react-native-svg`; **não está nas dependências hoje**); sem animação com `prefers-reduced-motion` ativo; o cadeado animado é opcional.
- **Botões:** "Começar a travessia" abre a acolhida (WhatsApp, `https://wa.me/<número>?text=...`, via `Linking`, que já faz parte do React Native; **na voz**, quando existir, abre a chamada de acolhida); "Ver meu Mapa de Partida" baixa o PDF da rota autenticada e o abre com o visualizador do sistema (a lib de compartilhamento/abertura, `expo-sharing` ou `expo-web-browser`, **a escolher e confirmar na documentação do SDK 58**).
- **Acessibilidade (WCAG 2.2 AA):** alvos de pelo menos 44 pt; contraste do dourado `#D4B26A` sobre `#141414` calculado e testado; ordem de leitura igual à ordem visual; cadeado decorativo com `accessibilityElementsHidden`, e o selo lê "Abre em N dias"; curva com `accessibilityLabel` descrevendo "seis marcos fechados, ainda sem dados"; texto escalável.
- **Expo Go:** o `ExpoGoShell` mostra a web, então lá a tela é a página HTML equivalente (mesmo texto, mesma rota de status).

### 11.4 O princípio do ponto de partida na tela misteriosa (decidido)

A regra antiga da especificação ("nem sugerir que o tipo pode mudar") foi **substituída pelo dono** pela frase oficial:

> "Se você foi 100% honesto nas respostas, o seu tipo não muda. O que muda é o quanto você se reconhece nele."

Uso no plano:

| Onde                        | Como                                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tela misteriosa (app e web) | Abre o bloco "o que ele vai revelar", antes da lista; o item do tipo passa a dizer "o tipo que você reconheceu como seu" (não "confirmado")                                                               |
| Mapa de Partida (PDF)       | Em "Como ler este resultado" (página 1), logo depois de "Não é um veredito, é um ponto de partida". O espaço é pequeno: o `ux-designer` ajusta o orçamento do bloco e o teste de layout cobre o pior caso |
| Guia (voz e WhatsApp)       | Nas instruções (seção 13.2): usar a frase **quando o tema surgir** (por exemplo, "o tipo pode mudar?"), nunca como resposta pronta                                                                        |
| Checklist do verificador    | Em vez de "nunca sugerir que o tipo pode mudar", entra "nenhuma frase afirma o tipo da pessoa" e "a frase oficial aparece sem alteração no Partida e na tela"                                             |

Três cuidados de redação, que **não** são decisões pendentes:

1. **Nunca culpa.** Reconhecer um tipo diferente do padrão mais forte do teste é **parte da descoberta**, não erro da pessoa nem do teste. A frase não pode ser usada para sugerir que ela respondeu sem honestidade: o Guia a usa para explicar o princípio e, se a pessoa reconhecer outro tipo, responde "isso faz parte da descoberta", sem repetir a condição.
2. **Concordância.** "honesto" varia com a forma de tratamento (a branch já tem `reference/gender.ts`); sem gênero definido, usar a forma que o Jonatan aprovar para o neutro. É texto do dono.
3. **A frase é fixa**: é copiada de uma constante, nunca reescrita pelo modelo (mesma regra das frases entre aspas).

## 12. Registros semanais, gatilhos e o Mapa da Travessia

### 12.1 Gatilhos (especificação) e o que acontece em cada um

| Dia         | O que acontece                                                                                                                                                                                                                           | Bloqueio                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **0**       | Teste salvo (hipótese), telefone verificado, acolhida, Mapa de Partida entregue, tela misteriosa. Começa o contador (`started_at` = data do cadastro)                                                                                    | Sem acolhida completa (estado, frase, objetivo, 3 áreas) o Partida espera |
| 1 a 7       | Descoberta: mais fatos e pessoas; correções do Partida geram nova versão                                                                                                                                                                 | --                                                                        |
| Toda semana | Reflexão com o Guia (texto ou áudio): vale ou pico, o que ficou, estado da semana, tempo até perceber o sinal; frases marcantes; propostas de asa e subtipo                                                                              | --                                                                        |
| **175**     | O Guia avisa que o mapa está sendo desenhado e pede para ela **escolher a frase de "Suas palavras" entre três dela**; última chance do exercício da carta e da pergunta de reconhecimento do tipo (13.3); checagem de dados obrigatórios | Faltando dados, o Guia conduz as reflexões que faltam e a entrega espera  |
| **180**     | Rascunho em tela (app/web) com cada bloco **editável ou removível**; "Aprovar meu mapa"; pergunta "manter o nome?" para cada pessoa citada                                                                                               | Sem aprovação, nada é gerado ou impresso                                  |
| **182**     | PDF final gerado e entregue (app, e no WhatsApp pelo template T3 com documento, pois a janela provavelmente está fechada)                                                                                                                | Risco aberto sem revisão bloqueia a geração                               |

O contador **para** quando a jornada é pausada (`journey_pauses`); os dias 175, 180 e 182 são dias **da jornada**, não do calendário. O plano 10 propunha marcos em 150 e 160: **removidos** por decisão da especificação. A carta é um exercício do mês 6, feito antes do 175; é opcional.

### 12.2 O que precisa ser coletado desde já para o mapa existir no fim

Um registro não feito **não se recupera**: o modelo não pode reconstruí-lo sem inventar.

| Dado                                                              | Quando começar                                         | Já pode hoje?                                |
| ----------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------- |
| Resultado do teste e hipótese (scores, padrão, versão)            | Fase 0a                                                | Não (o site não grava); é a primeira entrega |
| Dia 0 (`started_at`), consentimentos datados, telefone verificado | 0a e 0b                                                | Não                                          |
| Estado de hoje, frase, objetivo, áreas e pessoas                  | Acolhida (0c)                                          | Não: faltam as tabelas e a cifra             |
| Registros semanais (vale/pico, estado, sinal, "o que ficou")      | Fase 2, a partir da **primeira semana de cada pessoa** | Não                                          |
| Frases marcantes, sinais de asa e subtipo, reconhecimento do tipo | Fase 2, contínuo                                       | Não                                          |
| Pausas                                                            | Desde o dia 0 (tabela existe com `journeys`)           | Não                                          |

Consequência de ordem: **as tabelas `journey_*` e a cifra (P3 do plano 10) devem avançar em paralelo à fase 0**, e a reflexão semanal (fase 2) precisa estar pronta **antes de qualquer divulgação da jornada de seis meses**. As conversas atuais da voz e do WhatsApp (equipe e grupo piloto) **não** são extraídas retroativamente: o que não foi confirmado em cartão não vira dado.

### 12.3 Fluxos do Guia que coletam (voz e WhatsApp)

| Canal                                          | O que entra                                                                                                                                                                                   |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WhatsApp (agente existente + porta da jornada) | Lembrete semanal (template de utilidade, **categoria a verificar**), reflexão com botões, cartões de confirmação, propostas de frase e de sinal. Mensagens livres só dentro da janela de 24 h |
| Voz (servidor de voz)                          | Ferramentas `registrarVale`, `registrarPico`, `registrarFrase`, `registrarReconhecimento` com **confirmação falada** e identidade da sessão do OTP; a voz grava só o texto confirmado         |
| App/web                                        | Cartões na tela, rascunho do dia 180, aprovação                                                                                                                                               |

### 12.4 Mínimos para gerar a Travessia (contrato da especificação)

Estado da semana, tempo até perceber o sinal e "o que ficou" nas semanas de início, meio e fim; **3 vales e 3 picos** com `what_stayed`; **1 frase marcante ou mais** e a frase escolhida no dia 175; **3 áreas ou mais**; aprovação. Se ela remover vales ou picos no rascunho e ficar abaixo de 3, o sistema oferece outros momentos guardados; se não houver, permite com aviso e a curva sai com menos pontos (decisão D9 do plano 10, mantida).

## 13. O resultado como hipótese: modelo, prompts do Guia e reconhecimento do tipo

### 13.1 Modelo (resumo; detalhes em 9.2)

- Guardado como **hipótese**: `assessment_results.scores` e o padrão mais forte, imutáveis, com a versão do instrumento.
- **Tipo reconhecido pela pessoa** em campo separado (`journey_signals`, `kind='type'`, e `journeys.confirmed_type`), com **data e frase dela**; pode ser diferente do padrão mais forte do teste.
- Quando difere, a Travessia usa a ficha do **tipo reconhecido** e conta a diferença como parte da descoberta, sem culpar a pessoa nem o teste.

### 13.2 Instruções do Guia (hoje contradizem o princípio)

Hoje a voz diz, em `callerBlock` (`voice-reply.server.ts:109`): "O tipo do Eneagrama de X é o N, segundo o resultado do teste ... Use esse tipo e o guia dele." Isso afirma o tipo como fato. Proposta de texto novo (revisão do Jonatan; o texto final é dele):

**Sem tipo reconhecido (padrão do teste conhecido):**

> Resultado do Mapa Inicial de {nome}: o padrão que mais apareceu foi o do tipo {N}, seguido do {A} e do {B}. Isso é um ponto de partida, uma hipótese para explorar, não o tipo da pessoa. Nunca afirme o tipo ("você é do tipo N"); diga "o padrão do {N} apareceu com mais força". Ajude {nome} a verificar pela motivação por trás do que faz, não só pelo comportamento. Se ela perguntar se o tipo pode mudar, use a frase oficial: "Se você foi 100% honesto nas respostas, o seu tipo não muda. O que muda é o quanto você se reconhece nele." Se ela se reconhecer em outro tipo, acolha como parte da descoberta, nunca como erro dela nem do teste, e não use a frase para sugerir que ela foi desonesta. Quando ela mesma disser que se reconhece em um tipo, confirme com ela e registre com a ferramenta `registrarReconhecimento`.

**Com tipo reconhecido:**

> {nome} reconheceu o tipo {C} como o dela em {data}. O padrão do teste foi o {N}. Use o guia do tipo {C} e fale dele como o tipo que ela reconhece, sem tom de diagnóstico. Continue convidando a observar a motivação; se ela voltar a duvidar, acompanhe com curiosidade.

**Sem resultado de teste (já existe, com ajuste):** manter, trocando "qual foi o tipo" por "se já fez o teste e qual padrão apareceu para ela", tratado como o que a pessoa disse e não como fato.

A mesma regra vai para o agente do WhatsApp (`buildInstructions`: o bloco `UNKNOWN_TYPE_BLOCK` e o novo bloco de padrão) e para o bloco "A Travessia" da persona V4 (`travessia-persona-block.md`, que já diz que o tipo é confirmado por ela): acrescentar o parágrafo "o resultado é hipótese" e a frase oficial.

### 13.3 Como o guia do tipo entra no prompt

Hoje `buildInstructions` recebe **um** `enneagramType` e inclui o guia completo daquele tipo (truncado se faltar espaço). Isso ancora a conversa no padrão do teste. Opções:

| Opção                                                                                                    | Prós                                                                            | Contras                                                                              |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1. Só o guia do padrão mais forte (como hoje)                                                            | Simples                                                                         | Ancora; o Guia não tem material para explorar se ela não se reconhece                |
| 2. Os guias completos dos 3 primeiros                                                                    | Máxima cobertura                                                                | Estoura `maxChars` e a latência da voz (a ligação precisa responder em cerca de 1 s) |
| **3. Guia completo do padrão mais forte + resumos curtos do 2º e do 3º** (recomendada)                   | Mantém a persona afinada e dá ao Guia alternativas para verificar por motivação | Exige um campo novo                                                                  |
| 4. Se houver tipo reconhecido: guia completo do reconhecido + resumo do padrão do teste se for diferente | Segue o que ela descobriu                                                       | Depende do fluxo 13.4                                                                |

**Recomendação: opções 3 e 4 combinadas.** Implementação: a versão do agente ganha um campo opcional `typeSummaries` (cada resumo até 500 caracteres: armadura, desejo, medo, pergunta central, editado no admin como `typeGuides`); `buildInstructions` troca `enneagramType` por `{ pattern: { primary, second, third }, recognized: C | null }`; a ordem de corte quando falta espaço é exemplos, depois resumos, depois guia truncado, nunca o aviso de hipótese. Os resumos **não** vêm de `features/mapas` (agente não importa mapas): vêm do admin da versão. A RPC `voice_caller_assessment` já devolve `scores`; o `confirmed_type` entra com um RPC de perfil quando existirem as tabelas da jornada. A coluna `voice_calls.enneagram_type` continua guardando o **padrão** usado, para as métricas.

### 13.4 O momento de reconhecimento

Nunca na acolhida. A observação começa na semana 1 (perguntas de motivação nas reflexões: "o que estava por trás disso?"), mas a pergunta explícita só aparece nestas condições:

| Gatilho        | Quando                                                                                                                                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Espontâneo** | A pessoa diz algo como "acho que eu sou 6": o Guia confirma na hora (card abaixo)                                                                                      |
| **Convite**    | Depois de **4 reflexões semanais** (cerca de um mês), no máximo **1 vez a cada 4 semanas**, por exemplo nos meses 2 e 4, e só se a última resposta foi "ainda não sei" |
| **Fechamento** | No **dia 175**, junto da escolha da frase: "No seu mapa só escrevo 'tipo que você reconheceu' se você registrou. Quer registrar agora ou deixo 'ainda em observação'?" |
| **Nunca**      | Em semana marcada como vale sensível, com sinal de risco aberto, ou com a jornada pausada                                                                              |

**Fluxo em dois passos, com confirmação dela (WhatsApp e voz):**

1. Pergunta com 3 botões: "Me reconheço no {padrão do teste}", "Me reconheço em outro tipo" (abre uma lista dos nove tipos) ou "Ainda não sei". "Ainda não sei" grava a data para espaçar o próximo convite.
2. "Em uma frase sua: o que faz você se reconhecer?" (literal). Cartão: "Registrar: tipo {C} reconhecido em {data}: “...” [Registrar] [Voltar]". Só depois disso entra em `journey_signals` e em `journeys.confirmed_type`.

Ela pode mudar de ideia depois (nova linha no ledger; vale a mais recente confirmada) e pode descartar um tipo (`rejected`). O Guia nunca confirma por ela, nunca corrige ("na verdade é o 9") e nunca usa a frase "100% honesto" como contra-argumento. O Mapa da Travessia mostra "o tipo que você reconheceu" com a frase dela e, se diferente do padrão do teste, a linha "No teste, o padrão mais forte foi o {N}. Você reconheceu o {C}. Isso faz parte da descoberta." Sem registro até o dia 175, o bloco diz "O padrão que mais apareceu foi o {N}; o seu tipo continua em observação" (decisão 15.18).

## 14. Privacidade (ADR 0007 e 0021)

| Tema                      | Regra                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Natureza                  | Mapa de Partida e Travessia são **dado sensível** (traços, relações, trabalho e dinheiro) e trazem **nomes de terceiros** (Paulo, Carla, Dona Lúcia)                                                                                                                                                                                                                |
| Consentimento             | Granular e não pré-marcado: `assessment_storage` (guardar resultado), `whatsapp_messages` (receber no WhatsApp), `ai_memory` (memória do Guia), `journey_records` (registrar a jornada, incluindo nomes), `journey_risk_review` (revisão humana do rascunho se houver sinal de risco). Textos e versões: **Necessita validação jurídica**; bloqueiam clientes reais |
| Terceiros                 | Nome só com `name_use` escolhido pela pessoa (`ask`, `keep_name`, `use_role`); o padrão é o papel ("sua esposa"); só o que **ela** contou; nunca dado do terceiro além do nome e do papel; pedido de exclusão do terceiro atendido apagando a menção                                                                                                                |
| Armazenamento             | Texto da pessoa e PDF cifrados (DEK por pessoa, ADR 0013); bucket sem policy; a equipe só vê agregados                                                                                                                                                                                                                                                              |
| Acesso                    | Só o dono (sessão), exceto a **revisão de risco** (ADR 0021): admin lê apenas o **rascunho** do mapa pendente, com `audit_log` de cada leitura                                                                                                                                                                                                                      |
| Cópia no WhatsApp         | O PDF enviado fica no aparelho da pessoa e **nos servidores da Meta por um período** (a verificar: a Meta retém mídia enviada pela API por prazo limitado) e passa a ser regido pela política da Meta. Dizer isso no consentimento e **oferecer o download pelo app/web como alternativa**; mapa com sinal de risco só sai depois da revisão                        |
| Retenção                  | Últimas 2 versões de PDF por tipo; versão antiga com arquivo apagado; envios de WhatsApp 90 dias; jornada e mapas até a pessoa apagar ou 24 meses sem atividade (**validar com jurídico**); "apagar tudo" apaga linhas, arquivos e zera a DEK                                                                                                                       |
| Direitos                  | Ver, corrigir (cria versão nova), exportar, excluir, revogar (ADR 0007 item 5); para o lançamento, procedimento de suporte documentado, autoatendimento depois                                                                                                                                                                                                      |
| Hipótese, não diagnóstico | O resultado é guardado como hipótese; "tipo reconhecido" é um campo à parte, registrado pela pessoa. A frase oficial e o aviso "ferramenta de autoconhecimento" ficam em todos os materiais                                                                                                                                                                         |
| Sem diagnóstico           | O aviso não diagnóstico ("Ferramenta de autoconhecimento") fica em todos os PDFs, na página do resultado e nos templates                                                                                                                                                                                                                                            |

## 15. Decisões do dono (este tema)

Já decididas pelo dono ou pela especificação (não são mais perguntas): Travessia de **6 meses**; gatilhos **0, 175, 180 e 182**; Partida **também por WhatsApp**; aprovação da Travessia pela pessoa; pergunta sobre manter o nome de terceiros; revisão humana se houver sinal de risco; **frase oficial** sobre o tipo (substitui a regra "nunca sugerir que o tipo pode mudar", item retirado da lista).

| #     | Decisão                                                                          | Recomendação                                                                                                                                                                                                     |
| ----- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 15.1  | **Formato da entrega no WhatsApp**                                               | Fase 0b: **link do resultado** (utilidade). Partida e Travessia: **PDF como documento**. Texto no template: descartado                                                                                           |
| 15.2  | Período da Travessia                                                             | **6 meses**, confirmado pela especificação (constante única `JOURNEY_DAYS`)                                                                                                                                      |
| 15.3  | Verificar o número antes de enviar                                               | **Sim**, com saída "ver agora, sem WhatsApp"                                                                                                                                                                     |
| 15.4  | Mapa "provisório" sem a página 2                                                 | **Não** (seção 2.3)                                                                                                                                                                                              |
| 15.5  | Origem dos dados pessoais do Partida                                             | **Acolhida roteirizada no WhatsApp** (texto ou áudio, botões e cartões); a voz entra depois; o formulário web fica como alternativa de acessibilidade                                                            |
| 15.6  | Texto dos templates T1, T2, T3 (e T4)                                            | Aprovar as propostas da seção 5 com revisão do Jonatan e jurídico; **submeter T1 e T2 já**                                                                                                                       |
| 15.7  | A mensagem leva convite para baixar o app?                                       | **Não** nos templates de utilidade (risco de virar marketing, mais caro, com limite de frequência); convite na página do resultado e dentro da conversa                                                          |
| 15.8  | Domínio definitivo dos links dos botões                                          | Definir antes de criar T2 e T3                                                                                                                                                                                   |
| 15.9  | Respostas ao Mapa vão para o agente ou para um humano                            | **Agente** (quando `agent_enabled`), com o handoff existente; durante a acolhida, a máquina de estados                                                                                                           |
| 15.10 | Aceitar telefone fixo                                                            | **Não**: só celular                                                                                                                                                                                              |
| 15.11 | Fichas dos 9 tipos e como liberar                                                | Jonatan entrega (Tipo 9 já está pronto); **liberar o Partida por tipo à medida que a ficha ficar completa**, com mensagem honesta ("seu mapa está em preparo") para os demais, em vez de gerar com ficha parcial |
| 15.12 | Abrir a jornada só com o registro semanal pronto                                 | **Sim** (gate)                                                                                                                                                                                                   |
| 15.13 | Guardar o PDF cifrado ou regenerar sob demanda                                   | **Regenerar sob demanda** na fase 0                                                                                                                                                                              |
| 15.14 | Reconciliar com o plano 07 (cancelar o Guia anônimo e manter só a RPC)           | **Sim** (D4 do plano 10)                                                                                                                                                                                         |
| 15.16 | Instruções do Guia (padrão, hipótese, frase oficial) e como entra o guia do tipo | Texto da seção 13.2; **guia completo do padrão mais forte + resumos do 2º e do 3º**, ou o do tipo reconhecido quando existir                                                                                     |
| 15.17 | Cadência da pergunta de reconhecimento                                           | Espontâneo a qualquer hora; convite depois de 4 reflexões e no máximo a cada 4 semanas; fechamento no dia 175                                                                                                    |
| 15.18 | O que a Travessia diz se a pessoa **não** reconheceu um tipo                     | "O padrão que mais apareceu foi o {N}; o seu tipo continua em observação"                                                                                                                                        |
| 15.19 | Motor do PDF                                                                     | **react-pdf** (já existe); Chromium em serviço separado só se o spike falhar ou se o dono priorizar fidelidade total (custo fixo extra)                                                                          |
| 15.20 | Quantas áreas na acolhida do dia 0                                               | **3 ou mais, uma situação cada**; dias 0 a 7 aprofundam, correções geram nova versão                                                                                                                             |
| 15.21 | Lembrete (T4) para quem não terminou a acolhida                                  | **Até 2 lembretes (24 h e 72 h)** se a Meta aprovar como utilidade; senão, só os botões "Começar a travessia"                                                                                                    |
| 15.22 | Carta do mês 6                                                                   | Opcional, oferecida no mês 6 até o dia 175                                                                                                                                                                       |
| 15.23 | Concordância de gênero na frase oficial ("honesto/honesta")                      | Seguir a forma de tratamento escolhida; texto neutro aprovado pelo Jonatan quando não houver                                                                                                                     |
