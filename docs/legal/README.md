# Documentos legais do The Self Map: rascunho para revisão jurídica

**Versão 2026-12-14 — RASCUNHO para revisão jurídica**

| Arquivo | Conteúdo |
|---|---|
| `politica-de-privacidade.md` | Política de Privacidade (LGPD) |
| `termos-de-uso.md` | Termos de Uso |

Os dois textos foram escritos a partir do que o sistema faz hoje e do que está planejado em `docs/arquitetura/07-plano-lead-guia-onboarding.md` e `docs/adr/0011-chat-publico-anonimo-do-guia.md`. **Não estão aprovados e não devem ser publicados antes desta revisão.** Marca: apenas "The Self Map".

## Fluxo que os textos descrevem

Teste de Eneagrama (sem dado no servidor) -> resultado na tela -> formulário (nome, e-mail, WhatsApp, 3 caixas) -> chat com o Guia The Self (IA, site) -> opção de continuar com o Mentor IA (IA, WhatsApp).

Caixas aprovadas pelo dono: (1) "Li e aceito os Termos de Uso e a Política de Privacidade e tenho 18 anos ou mais" (obrigatória); (2) "Autorizo o Guia de IA a usar meu resultado para conversar comigo" (obrigatória para o chat); (3) "Quero receber conteúdos por e-mail e WhatsApp" (opcional).

## Lacunas a preencher (placeholders)

`[RAZÃO SOCIAL]`, `[CNPJ]`, `[ENDEREÇO]`, `[E-MAIL DO ENCARREGADO/DPO]`, `[NOME DO ENCARREGADO]`, `[CIDADE/UF]`, `[E-MAIL DE SUPORTE]`, prazo de resposta ao titular, prazo de retenção das mensagens do WhatsApp, região do Supabase, país/região de cada operador.

## Pontos para o jurídico decidir

| # | Ponto | O que está no rascunho | Recomendação do produto |
|---|---|---|---|
| 1 | **Dado sensível (art. 11)**: respostas do teste e conversas com a IA podem revelar saúde mental | Tratadas como sensíveis, com consentimento específico e destacado (caixa 2), separação em tabelas e sem leitura individual pela equipe | Manter o tratamento como sensível por precaução. Confirmar se a caixa 2 basta ou se precisa de caixa própria só para "dados sensíveis de saúde". Elaborar RIPD (relatório de impacto) antes do lançamento |
| 2 | **Bases legais por finalidade** | Consentimento (arts. 7º, I e 11, II "a") para teste salvo, Guia, Mentor e marketing; legítimo interesse para segurança/antiabuso e métricas agregadas; obrigação legal; exercício de direitos | Validar a tabela da seção 4 da Política. Atenção: legítimo interesse não serve para dado sensível |
| 3 | **Crise (CVV/SAMU) e art. 11, II "e"** | Resposta fixa sem IA quando há sinais de crise, ancorada em proteção da vida | Confirmar a base. Decidir se a sessão sinalizada por crise pode ser vista individualmente (o ADR 0011 prevê acesso excepcional, só admin, com motivo e auditoria) e se isso precisa estar explícito na Política (hoje está, de forma genérica) |
| 4 | **Consentimento condicionado e granularidade** | Caixa 1 (termos + idade) e 2 (IA) obrigatórias; 3 opcional e não pré-marcada | O resultado do teste aparece sem exigir dados (decisão D1 do plano 07), o que reduz o risco de consentimento forçado. Validar se agrupar "Termos + Política + 18 anos" numa caixa é aceitável |
| 5 | **Transferência internacional (art. 33)** | Mecanismo descrito: consentimento específico (VIII) e cláusulas/garantias do provedor (II), sem afirmar qual | Escolher o mecanismo e formalizar DPA/cláusulas com Anthropic, Vercel, Meta, Inngest, OpenAI e Supabase. Confirmar a região real do projeto Supabase (arquitetura prefere `sa-east-1`) |
| 6 | **Treino de modelo pelo provedor** | A Política afirma "não usamos suas conversas para treinar modelos próprios" | Antes de publicar, confirmar por escrito nos termos da Anthropic (API) que dados enviados não são usados para treino e qual a retenção do lado deles. Reescrever a frase conforme o contrato real |
| 7 | **Retenção** | Mensagens do Guia 12 meses; hash do IP 30 dias; sessão expirada sem passagem 12 meses; cookie 14 dias; código 14 dias; mensagens do WhatsApp sem prazo definido | Validar os prazos propostos. Definir prazo para `whatsapp_messages` (sugestão: 12 meses). Definir por quanto tempo guardar a **prova do consentimento** (sugestão: pelo prazo prescricional, mesmo após exclusão do resto) |
| 8 | **Idade mínima 18** | Declarada na caixa 1; sem verificação; exclusão se detectado menor | Manter 18 e a autodeclaração. Avaliar se algo mais forte é exigido para dado sensível. Texto da caixa 1 do formulário aprovado pelo dono já inclui a idade |
| 9 | **Registros de acesso (Marco Civil, art. 15)** | A Política cita só o hash do IP e menciona os logs de hospedagem de forma genérica | Verificar se o The Self Map é provedor sujeito à guarda de 6 meses de registros de acesso, e o que a Vercel/Supabase guardam em logs com IP. Ajustar seção 3 e 7 |
| 10 | **Cookies e terceiros** | Só `ts_guide` (necessário) e cookies de login `sb-*` (equipe). Verificado no código: **não há analytics, pixel nem tag manager**. Fonte via **Google Fonts** (o navegador do visitante conecta ao Google) | Sem banner de cookies, enquanto só houver cookies necessários. Recomendação: hospedar a fonte localmente (tarefa de dev) e remover a menção. Se marketing quiser GA4/Meta Pixel, será preciso banner e atualização da Política |
| 11 | **Limitação de responsabilidade e CDC** | Cláusula com ressalvas ao CDC e à LGPD | Presumir relação de consumo mesmo com serviço gratuito. Validar abusividade (art. 51) e o texto da gratuidade ("no momento") |
| 12 | **Propriedade intelectual das perguntas e textos do teste** | Termos afirmam titularidade da [RAZÃO SOCIAL] | Confirmar com o dono se o questionário de 162 itens é instrumento próprio ou adaptado, e se há licença ou direito autoral de terceiros. Ajustar a cláusula |
| 13 | **Foro** | `[CIDADE/UF]`, com ressalva do foro do consumidor | Definir cidade. Manter a ressalva (cláusula de foro não pode prejudicar o consumidor) |
| 14 | **Direitos do titular: operação** | Prazo de resposta em colchetes; atendimento por e-mail ao encarregado | O fluxo de exclusão/exportação ainda **não está automatizado** (pendência do ADR 0004). Definir prazo que a operação cumpre (sugestão: 15 dias) e quem executa. Informar que a Meta e o aparelho do usuário guardam cópia das mensagens do WhatsApp |
| 15 | **Encarregado (DPO) e canal** | Placeholders | Nomear o encarregado (pode ser pessoa do time ou terceirizada) e publicar o contato. Publicação exigida antes de coletar o primeiro lead |
| 16 | **Tratamento automatizado (art. 20)** | Menciona direito de revisão | Avaliar se a IA, que só conversa e não decide nada com efeito jurídico, aciona o art. 20; manter o texto por cautela |
| 17 | **Marketing por e-mail e WhatsApp** | Opt-in opcional (caixa 3); descadastro por SAIR e link | Confirmar que o envio de mensagens fora da janela de 24 h do WhatsApp (templates aprovados pela Meta) é coberto pela caixa 3. Escolher e listar o provedor de e-mail quando existir (hoje não há) |
| 18 | **Incidente de segurança** | Compromisso genérico de avisar titular e ANPD | Definir o procedimento e os prazos (a ANPD indica 3 dias úteis para comunicação de incidente relevante) |
| 19 | **Aviso de IA** | Aviso fixo no chat e na primeira mensagem do WhatsApp; texto "não é diagnóstico nem substitui psicoterapia; CVV 188, SAMU 192" | Validar a redação final. Hoje o aviso do WhatsApp (`AI_NOTICE` em `src/features/agent/domain/whatsapp/notices.ts`) ainda cita "The Self Institute" e deve ser alinhado a este texto |

## Divergências entre o código/docs e os rascunhos (para o time conferir antes de publicar)

| Tema | Situação |
|---|---|
| Provedor de texto | Em `main`, `src/integrations/ai/provider.server.ts` usa OpenAI para gerar texto. O PR #11 (`feat/claude-text`) passa todo o texto para a Anthropic (`claude-opus-5-5`), e a OpenAI fica só com embeddings e transcrição sobre a base de conhecimento da equipe. **A Política assume o PR #11 já em produção.** |
| Marca | Há ocorrências de "The Self Institute" no código (`notices.ts`, rotas, `content.ts`). Os rascunhos usam só "The Self Map". Correção fica para o dev |
| Retenção | Prazos 12 meses e 30 dias ainda não têm job de limpeza (ADR 0011 / plano 07, S11). A Política só pode ser publicada se o job existir ou se o prazo for ajustado ao que o sistema cumpre |
| Fonte do Google | `src/routes/__root.tsx` carrega Geist pelo Google Fonts |
| Consentimento de versão | `WAITLIST_CONSENT_VERSION` ("2026-12-01") é provisório e deve passar a apontar para a versão desta política quando publicada |
| Páginas | `/privacidade` e `/termos` estão previstas no plano 07; precisam existir antes do formulário ir ao ar |

## Fontes lidas

`docs/arquitetura/07-plano-lead-guia-onboarding.md`, `docs/arquitetura/01-arquitetura.md` (seção LGPD), `docs/adr/0007`, `docs/adr/0011`, `supabase/README.md`, `.env.example`, `src/integrations/ai/*`, `src/features/agent/domain/whatsapp/*`, `src/features/agent/domain/crisis.ts`, `src/features/waitlist/*`, `src/routes/__root.tsx`, e o `models.ts` do branch `origin/feat/claude-text`.
