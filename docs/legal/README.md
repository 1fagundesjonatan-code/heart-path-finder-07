# Documentos legais do The Self Map: rascunho para revisão jurídica

**Rascunho, versão 2026-12-22, pendente de revisão jurídica**

| Arquivo | Conteúdo |
|---|---|
| `politica-de-privacidade.md` | Política de Privacidade (LGPD) |
| `termos-de-uso.md` | Termos de Uso |

A versão 2026-12-14 cobria o teste, o chat do site e o Mentor IA no WhatsApp (escrita a partir de `docs/arquitetura/07-plano-lead-guia-onboarding.md` e `docs/adr/0011-chat-publico-anonimo-do-guia.md`). A versão 2026-12-22 acrescenta o app de voz, a verificação de telefone, os Mapas e o princípio do ponto de partida (seção seguinte). **Não estão aprovados.** Marca: apenas "The Self Map".

> [!important] Publicação
> As páginas `/termos` e `/privacidade` do site leem estes dois arquivos. Enquanto `LEGAL_DOCS_APPROVED` (em `src/features/legal/legal-docs.ts`) for `false`, o site mostra o aviso "Versão em revisão" no topo. Depois da aprovação do jurídico: (1) ajustar os textos e preencher os placeholders; (2) resolver todos os marcadores `[PENDENTE: ...]` (descrevem como fato algo que ainda não está em produção: rotina de retenção, verificação por código, sessão de 90 dias, Mapas em PDF e revisão humana); (3) trocar a linha de versão no topo de cada arquivo por `**Versão AAAA-MM-DD**` e `LEGAL_DOC_VERSIONS` em `legal-docs.ts` (um teste confere que são iguais); (4) trocar `LEGAL_DOCS_APPROVED` para `true` (item P0 em `docs/agent/voice-launch-checklist.md`); (5) alinhar as versões de consentimento do cartão do teste (`CONSENT_VERSIONS`) e do app (`TERMS_VERSION`) com a versão que a página mostra.

As notas **"Para o jurídico"** (blocos de citação que começam com esse título) e o aviso de rascunho do topo **não aparecem no site**: são removidos **no build** (plugin do Vite em `src/features/legal/vite-plugin.ts`): não entram em nenhum arquivo publicado, e um teste confere o `.vercel/output`. Elas existem só nestes arquivos de trabalho.

## O que mudou na versão 2026-12-22

| Tema | Termos de Uso | Política de Privacidade |
|---|---|---|
| **App de voz "Guia The Self Map"** (Expo, iOS), ligação de voz com IA | Seções 2, 4 (limite de 30 min), 7 (a ligação de voz: microfone, gravar ou não, memória, quedas, uso seguro), 12 e 13 | Seções 1, 2, 3 (etapas 6 a 8), 4, 5 e nova seção 6 (a ligação de voz inteira) |
| **Gravar ou "Ligar sem gravar"** | Seção 7: só a transcrição em texto é guardada, nunca o áudio; sem gravar, o Guia não se lembra da conversa | Seções 3, 4, 6: o texto da tela do app foi reproduzido; revogar em "Não gravar daqui para frente" |
| **Memória entre ligações** | Seção 7 | Seções 3 (etapa 8), 4 e 6 |
| **Métricas técnicas sem conteúdo** (tempos, quedas, motivo do fim, hash do telefone nas tentativas) | Seção 7 (quedas) | Seções 3, 4 e 6 |
| **Retenção de 180 dias** das transcrições, com anonimização depois | n/a | Seções 2, 6 e 9 |
| **Limite de 30 minutos** por ligação | Seções 4 e 7 | Seções 2 e 6 |
| **Protocolo de crise** (CVV 188, SAMU 192) estendido à voz | Seção 6 | Seções 2, 5 e 6 |
| **Operadores novos:** ElevenLabs (voz e transcrição), Render (servidor de voz), OpenAI agora para embeddings de busca; Anthropic passa a cobrir também a voz e os Mapas | n/a | Seção 8 (tabela e transferência internacional) |
| **Verificação de telefone** por código no WhatsApp e **sessão de login de 90 dias** | Seção 3 e 10 | Seções 2, 3 (etapa 3), 4, 9, 10 e 11 |
| **Mapa de Partida e Mapa da Travessia** (PDF pelo WhatsApp), com dados pessoais e **nomes de terceiros** citados pela pessoa; aprovação do segundo mapa; revisão humana em caso de sinal de risco | Seção 9 (nova) | Seções 3 (etapa 9), 4 e nova seção 7 |
| **Princípio do ponto de partida:** o resultado é uma hipótese, não um diagnóstico; quem confirma o tipo é a pessoa | Seção 5 (nova) e seção 6 | Seções 2 e 5 |
| **Aceite** também no app, com a versão dos Termos aceitos gravada | Seção 1 e 15 | Seção 3 (etapa 6) e 14 |
| **Formato:** linha de versão padronizada ("Rascunho, versão AAAA-MM-DD, pendente de revisão jurídica"), que o site lê para mostrar a versão | Topo | Topo |

Seções renumeradas: nos Termos, a antiga seção 5 (natureza educacional) virou a 6, e assim por diante até a 17; na Política, cookies passou de 8 para 10, direitos de 10 para 12. Os pontos de referência "README, ponto N" dentro dos textos seguem a tabela de pontos abaixo.

## Fluxo que os textos descrevem

Teste de Eneagrama (sem dado no servidor) -> resultado na tela -> formulário (nome, e-mail, WhatsApp, 3 caixas; telefone verificado por código no WhatsApp) -> acolhida e **Mapa de Partida** (PDF no WhatsApp) -> chat com o Guia The Self (IA, site) -> opção de continuar com o Mentor IA (IA, WhatsApp) **ou** ligar para o **Guia The Self Map** (IA de voz, app iOS; tela de privacidade com gravar ou não; código no WhatsApp; sessão de 90 dias) -> ao fim de seis meses, **Mapa da Travessia** (rascunho aprovado pela pessoa).

Caixas aprovadas pelo dono: (1) "Li e aceito os Termos de Uso e a Política de Privacidade e tenho 18 anos ou mais" (obrigatória; é a mesma frase na tela do app); (2) "Autorizo o Guia de IA a usar meu resultado para conversar comigo" (obrigatória para o chat); (3) "Quero receber conteúdos por e-mail e WhatsApp" (opcional). No app, a escolha adicional: "Concordo que minhas conversas com o Guia sejam gravadas para continuar de onde paramos e melhorar o serviço" ou "Ligar sem gravar".

## Dados da empresa já preenchidos (2026-12-22)

JFM3 Participações Ltda., responsável pela marca The Self Map; CNPJ 48.968.942/0001-94; Av. Prefeito Osmar Cunha, 416, Sala 1108, Centro, Florianópolis/SC, CEP 88015-100; foro de Florianópolis/SC; suporte humano pelo WhatsApp (48) 99150-2150 (`https://wa.me/5548991502150`). O e-mail do cadastro do CNPJ é pessoal e **não** foi usado.

**Proposta para o encarregado (DPO):** criar a caixa `privacidade@theselfmap.com.br` (depende do domínio ativo) e usá-la no lugar de `[E-MAIL DO ENCARREGADO/DPO]`; falta ainda nomear a pessoa (`[NOME DO ENCARREGADO]`) e definir o prazo de resposta ao titular.

## Lacunas a preencher (placeholders)

`[E-MAIL DO ENCARREGADO/DPO]`, `[NOME DO ENCARREGADO]`, prazo de resposta ao titular, prazo de retenção das mensagens do WhatsApp, prazo de guarda da prova do consentimento, prazo de guarda dos PDFs dos Mapas, região do Supabase e do Render, país/região de cada operador (incluindo ElevenLabs e OpenAI), decisão sobre a fonte do Google, confirmação de que o app não usa SDK de análise.

## Pontos para o jurídico decidir

| # | Ponto | O que está no rascunho | Recomendação do produto |
|---|---|---|---|
| 1 | **Dado sensível (art. 11)**: respostas do teste e conversas com a IA podem revelar saúde mental | Tratadas como sensíveis, com consentimento específico e destacado (caixa 2), separação em tabelas e sem leitura individual pela equipe | Manter o tratamento como sensível por precaução. Confirmar se a caixa 2 basta ou se precisa de caixa própria só para "dados sensíveis de saúde". Elaborar RIPD (relatório de impacto) antes do lançamento |
| 2 | **Bases legais por finalidade** | Consentimento (arts. 7º, I e 11, II "a") para teste salvo, Guia, Mentor e marketing; legítimo interesse para segurança/antiabuso e métricas agregadas; obrigação legal; exercício de direitos | Validar a tabela da seção 4 da Política. Atenção: legítimo interesse não serve para dado sensível |
| 3 | **Crise (CVV/SAMU) e art. 11, II "e"** | Resposta fixa sem IA quando há sinais de crise, ancorada em proteção da vida | Confirmar a base. Decidir se a sessão sinalizada por crise pode ser vista individualmente (o ADR 0011 prevê acesso excepcional, só admin, com motivo e auditoria) e se isso precisa estar explícito na Política (hoje está, de forma genérica) |
| 4 | **Consentimento condicionado e granularidade** | Caixa 1 (termos + idade) e 2 (IA) obrigatórias; 3 opcional e não pré-marcada | O resultado do teste aparece sem exigir dados (decisão D1 do plano 07), o que reduz o risco de consentimento forçado. Validar se agrupar "Termos + Política + 18 anos" numa caixa é aceitável |
| 5 | **Transferência internacional (art. 33)** | Mecanismo descrito: consentimento específico (VIII) e cláusulas/garantias do provedor (II), sem afirmar qual | Escolher o mecanismo e formalizar DPA/cláusulas com Anthropic, Vercel, Render, ElevenLabs, Meta, Inngest, OpenAI e Supabase. A **voz** da pessoa passa a ser dado enviado ao exterior. Confirmar a região real do projeto Supabase (arquitetura prefere `sa-east-1`) |
| 6 | **Treino de modelo pelo provedor** | A Política afirma "não usamos suas conversas para treinar modelos próprios" | Antes de publicar, confirmar por escrito nos termos da Anthropic (API) que dados enviados não são usados para treino e qual a retenção do lado deles. Reescrever a frase conforme o contrato real |
| 7 | **Retenção** | Mensagens do Guia 12 meses; hash do IP 30 dias; sessão expirada sem passagem 12 meses; cookie 14 dias; código 14 dias; **transcrições de ligação e telefone/nome nas ligações 180 dias**; sessão do app 90 dias; mensagens do WhatsApp, prova do consentimento e PDFs dos Mapas sem prazo definido | Validar os prazos propostos, **inclusive os 180 dias da voz** (provisórios, ADR 0007 item 6). Definir prazo para `whatsapp_messages` (sugestão: 12 meses). Definir por quanto tempo guardar a **prova do consentimento** (sugestão: pelo prazo prescricional, mesmo após exclusão do resto) |
| 8 | **Idade mínima 18** | Declarada na caixa 1; sem verificação; exclusão se detectado menor | Manter 18 e a autodeclaração. Avaliar se algo mais forte é exigido para dado sensível. Texto da caixa 1 do formulário aprovado pelo dono já inclui a idade |
| 9 | **Registros de acesso (Marco Civil, art. 15)** | A Política cita só o hash do IP e menciona os logs de hospedagem de forma genérica | Verificar se o The Self Map é provedor sujeito à guarda de 6 meses de registros de acesso, e o que a Vercel/Supabase guardam em logs com IP. Ajustar seção 3 e 7 |
| 10 | **Cookies e terceiros** | Só `ts_guide` (necessário) e cookies de login `sb-*` (equipe). Verificado no código: **não há analytics, pixel nem tag manager**. Fonte via **Google Fonts** (o navegador do visitante conecta ao Google) | Sem banner de cookies, enquanto só houver cookies necessários. Recomendação: hospedar a fonte localmente (tarefa de dev) e remover a menção. Se marketing quiser GA4/Meta Pixel, será preciso banner e atualização da Política |
| 11 | **Limitação de responsabilidade e CDC** | Cláusula com ressalvas ao CDC e à LGPD | Presumir relação de consumo mesmo com serviço gratuito. Validar abusividade (art. 51) e o texto da gratuidade ("no momento") |
| 12 | **Propriedade intelectual das perguntas e textos do teste** | Termos afirmam titularidade da JFM3 Participações Ltda. | Confirmar com o dono se o questionário de 162 itens é instrumento próprio ou adaptado, e se há licença ou direito autoral de terceiros. Ajustar a cláusula |
| 13 | **Foro** | Florianópolis/SC, com ressalva do foro do consumidor | Manter a ressalva (cláusula de foro não pode prejudicar o consumidor) |
| 14 | **Direitos do titular: operação** | Prazo de resposta em colchetes; atendimento por e-mail ao encarregado | O fluxo de exclusão/exportação ainda **não está automatizado** (pendência do ADR 0004). Definir prazo que a operação cumpre (sugestão: 15 dias) e quem executa. Informar que a Meta e o aparelho do usuário guardam cópia das mensagens do WhatsApp |
| 15 | **Encarregado (DPO) e canal** | Placeholders | Nomear o encarregado (pode ser pessoa do time ou terceirizada) e publicar o contato. Publicação exigida antes de coletar o primeiro lead |
| 16 | **Tratamento automatizado (art. 20)** | Menciona direito de revisão | Avaliar se a IA, que só conversa e não decide nada com efeito jurídico, aciona o art. 20; manter o texto por cautela |
| 17 | **Marketing por e-mail e WhatsApp** | Opt-in opcional (caixa 3); descadastro por SAIR e link | Confirmar que o envio de mensagens fora da janela de 24 h do WhatsApp (templates aprovados pela Meta) é coberto pela caixa 3. Escolher e listar o provedor de e-mail quando existir (hoje não há) |
| 18 | **Incidente de segurança** | Compromisso genérico de avisar titular e ANPD | Definir o procedimento e os prazos (a ANPD indica 3 dias úteis para comunicação de incidente relevante) |
| 19 | **Aviso de IA** | Aviso fixo no chat e na primeira mensagem do WhatsApp; texto "não é diagnóstico nem substitui psicoterapia; CVV 188, SAMU 192" | Validar a redação final. Hoje o aviso do WhatsApp (`AI_NOTICE` em `src/features/agent/domain/whatsapp/notices.ts`) ainda cita "The Self Institute" e deve ser alinhado a este texto |
| 20 | **Crise na ligação de voz** | O Guia de voz interrompe a conversa e orienta CVV 188 e SAMU 192; a Política e os Termos dizem que isso vale na voz. A tela do app avisa que o Guia é IA | Validar a redação e a base (art. 7º, VII e art. 11, II, "e"). Conferir que o comportamento real do Guia de voz é o descrito (teste F-08 do `voice-launch-checklist.md`) |
| 21 | **Quem entra no app de voz** | Os Termos dizem que, por enquanto, entra quem fez o teste com o mesmo número e confirma o código no WhatsApp. Código de 6 dígitos, validade de 10 minutos, 5 tentativas, sessão de 90 dias fixa (de `docs/agent/voice-otp-plan.md`, que ainda é **proposta**) | Conferir os números do texto com o que for implementado. Decidir se a regra de elegibilidade deve estar nos Termos (pode mudar) ou só na operação |
| 22 | **Gravação da transcrição: finalidade e base** | A tela do app pede consentimento para gravar "para continuar de onde paramos e melhorar o serviço". Sem gravar, a conversa não fica guardada, mas há métricas sem conteúdo e o áudio passa pelo provedor | Avaliar se "melhorar o serviço" é finalidade específica o bastante; se a equipe pode ler transcrições para isso (hoje a Política diz que não, salvo acesso excepcional); e qual a base da ligação sem gravar (execução do serviço + consentimento de dado sensível?) |
| 23 | **Operadores da voz** | ElevenLabs recebe o áudio ao vivo e gera a voz; Render hospeda o servidor de voz; OpenAI recebe texto para a busca por embeddings. O app usa LiveKit (WebRTC) por baixo do SDK do ElevenLabs | Confirmar por escrito: se o ElevenLabs guarda áudio ou transcrição e por quanto tempo; se há subprocessador (LiveKit); se usa os dados para treino; o que exatamente a OpenAI recebe na busca; região de cada um. A afirmação "não guardamos o áudio" é só sobre os servidores do The Self Map |
| 24 | **Terceiros citados nos Mapas e revisão humana** | Os Mapas trazem nomes e papéis de pessoas citadas pela cliente (pergunta se quer manter o nome; sem o nome, usa o papel). Em caso de sinal de risco o Mapa vai para **revisão humana**, o que exige alguém da equipe ler dado individual | Base legal para tratar dado de terceiro; dever de informação; direitos do terceiro. A revisão humana **contradiz** a promessa de "ninguém lê conversas individuais": o texto agora a trata como acesso excepcional, mas o jurídico deve confirmar a base (art. 11, II, "e"?) e se a pessoa deve ser avisada |
| 25 | **Rotinas de retenção ainda não rodam** | A Política promete 180 dias (voz), 12 meses e 30 dias (chat). `voice_purge_expired` existe no banco mas **não está agendada** (`pg_cron` não instalado); o chat não tem rotina | Não publicar antes de agendar as rotinas, ou ajustar o texto ao que roda. Confirmar também se "Não gravar daqui para frente" apaga transcrições antigas (o banco apaga ao revogar o consentimento de uma ligação; a política da tela do app diz só "daqui para frente") |
| 26 | **PDFs dos Mapas** | Entregues pelo WhatsApp; a especificação também prevê app e e-mail. Sem prazo de guarda definido. O Mapa da Travessia só sai com a aprovação da pessoa | Definir prazo de guarda do PDF e do rascunho. Decidir se citar na Política "app e site" além do WhatsApp |
| 27 | **Princípio "ponto de partida"** | O resultado é uma hipótese; quem confirma o tipo é a pessoa; os textos não usam "diagnóstico" fora de "não é diagnóstico". A frase oficial da tela misteriosa ("Se você foi 100% honesto nas respostas, o seu tipo não muda...") **não foi** copiada para os documentos legais | Confirmar que a redação do princípio no tom jurídico basta e não cria promessa de resultado |
| 28 | **CNAE da empresa** | O CNPJ da JFM3 tem CNAE principal 64.62-0-00 (holding de instituições não financeiras) e secundários de participação e imóveis. Não há CNAE de serviços digitais ou tecnologia (ex.: 63.19-4-00 portais e provedores de conteúdo; 62.02-3-00 desenvolvimento de software; 85.99-6-04 treinamento em desenvolvimento pessoal) | Contador e jurídico verificarem se a empresa pode prestar e cobrar esse serviço com esses CNAEs, ou se deve incluir um CNAE ou usar outra empresa. Afeta a identificação do controlador nos textos |

## Divergências entre o código/docs e os rascunhos (para o time conferir antes de publicar)

| Tema | Situação |
|---|---|
| Provedor de texto | Em `main`, `src/integrations/ai/provider.server.ts` usa OpenAI para gerar texto. O PR #11 (`feat/claude-text`) passa todo o texto para a Anthropic (`claude-opus-5-5`), e a OpenAI fica só com embeddings e transcrição sobre a base de conhecimento da equipe. **A Política assume o PR #11 já em produção.** |
| Marca | Há ocorrências de "The Self Institute" no código (`notices.ts`, rotas, `content.ts`). Os rascunhos usam só "The Self Map". Correção fica para o dev |
| Retenção | Prazos 12 meses e 30 dias ainda não têm job de limpeza (ADR 0011 / plano 07, S11). A Política só pode ser publicada se o job existir ou se o prazo for ajustado ao que o sistema cumpre |
| Fonte do Google | `src/routes/__root.tsx` carrega Geist pelo Google Fonts |
| Consentimento de versão | `WAITLIST_CONSENT_VERSION` ("2026-12-01") é provisório e deve passar a apontar para a versão desta política quando publicada |
| Páginas | `/termos` e `/privacidade` agora existem no site (`src/routes/termos.tsx`, `src/routes/privacidade.tsx`) e leem estes arquivos. Os links do cartão do teste e do app apontam para elas |
| Versão do consentimento | O cartão do teste usa `CONSENT_VERSIONS` (`provisorio-2026-12-22.v1`, PR #21) e o app usa `TERMS_VERSION` (`2026-12-22-rascunho`). A página mostra a versão do próprio documento (`2026-12-22`). Quando o jurídico aprovar, as três têm de apontar para a mesma versão |
| OTP e sessão de 90 dias | Descritos a partir do plano `docs/agent/voice-otp-plan.md` (PR #21), que é proposta; conferir quando for implementado |
| App | A Política cita o app lido em 2026-12-22 (`The-Self-MAP-APP`, `consent.ts`, `consent-screen.tsx`). Se o texto das telas mudar, atualizar a Política |

## Fontes lidas

`docs/arquitetura/07-plano-lead-guia-onboarding.md`, `docs/arquitetura/01-arquitetura.md` (seção LGPD), `docs/adr/0007`, `docs/adr/0011`, `supabase/README.md`, `.env.example`, `src/integrations/ai/*`, `src/features/agent/domain/whatsapp/*`, `src/features/agent/domain/crisis.ts`, `src/features/waitlist/*`, `src/routes/__root.tsx`, e o `models.ts` do branch `origin/feat/claude-text`. Na versão 2026-12-22, também: `docs/agent/voice-analytics.md` (consentimento, retenção e hash do telefone), `docs/agent/voice-launch-checklist.md`, `docs/agent/voice-otp-plan.md` e `docs/agent/mapas-cliente-spec.md` (PR #21), e `consent.ts` e `consent-screen.tsx` do app.
