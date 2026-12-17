# 10 - Plano: jornada de seis meses e os Mapas de Partida e da Travessia

Data: 2026-12-17 | Base: worktree `feat/mentor-ia-plano` (planos 08 e 09), `origin/main` (`1c13304`) para o Mapa Inicial, e o worktree `the-self-map-letras` para o plano 07 | Autor: architect | Status: proposto, aguardando as decisões da seção 14. Registra decisões nos ADRs `0019` a `0022`.

Este documento é um plano. Não implementa código nem SQL; nomes de tabela e colunas são contrato para a `data-engineer`.

> **Escopo da primeira etapa (decisão do dono, 17/12):** o anúncio leva direto para a capa atual do Mapa Inicial em `/eneagrama` (já em produção). A landing com VSL fica para depois, como entrega independente (PX, seção 12), e não bloqueia nem é pré-requisito de nada aqui.

## 0. Resumo para decidir em 2 minutos

| Tema | Conclusão |
|---|---|
| Ideia central | O mapa **não é um texto escrito pelo modelo**. É um **modelo determinístico** (ficha do tipo + dados dela) com poucos **espaços de prosa** gerados com saída estruturada. Frases entre aspas e nomes **nunca são redigitados pelo modelo**: ele aponta o id e o renderizador copia o literal. Isso resolve as regras 1, 5, 6 e 12 por construção e reduz custo e risco |
| PDF | `@react-pdf/renderer` no nosso servidor, A3 em composição fixa, fontes embutidas, arquivo **cifrado** e entregue por rota nossa (ADR 0019). Plano B: Chromium headless. Spike de 1 a 2 dias antes de qualquer outra coisa (P0) |
| Dados | Uma família nova `journey_*` (13 tabelas) em cima de `crm_contacts` e dos `assessments` **existentes**; nada do teste é duplicado. Texto da pessoa cifrado com o envelope do ADR 0013; controle e números em claro (ADR 0021) |
| Conteúdo dos tipos | Arquivos TypeScript tipados no repositório, setas **calculadas** pela regra do símbolo (conferi os nove tipos contra a tabela da especificação e contra `src/data/enneagram.ts`: batem). O Jonatan entrega as fichas no formato da seção 4 (ADR 0020) |
| Custo por jornada | Partida ~US$ 0,05 a 0,10; Travessia ~US$ 0,25 a 0,50 (com uma regeneração e verificador). Estimativa sobre os preços do ADR 0010; medir no `ai_usage` |
| Entrada | Cadastro no fim do teste cria a sessão no navegador; app por token de uso único ou código de 6 dígitos + 4 últimos dígitos do WhatsApp; **número digitado não é verificado, então nada sai por WhatsApp até a verificação** (ADR 0022) |
| Segurança de risco | Sinal de risco bloqueia a geração; a equipe só vê o **rascunho do mapa**, nunca a conversa, com trilha em `audit_log`. É uma exceção consentida à regra "equipe só vê agregados" |
| Ordem | (a) resultado salvo na conta em P1; (b) Mapa de Partida em PDF com dados de teste em P4 e com dados reais, por formulário de texto, em P5, **antes** de voz, Guia conduzindo e app nativo |
| Atenção | `scoring.ts` devolve **pontuação 0 a 100 por tipo (piso 20), não percentual que soma 100**; a especificação diz "percentual". Precisa de decisão (D2) |
| Não verificado | Não consegui renderizar os três PDFs da Ana (sem `poppler` no ambiente). Usei a especificação e os metadados (A3, 2 páginas) |

## 1. Contexto e invariantes

Valem I1 a I7 (plano 08) e A-I1 a A-I7 (plano 09). Acrescento:

| # | Invariante da jornada | Como é protegida |
|---|---|---|
| J1 | `scoring.ts` não muda; o resultado é recalculado no servidor com o mesmo módulo | Teste: mesmo conjunto de respostas gera as mesmas pontuações no navegador e no servidor |
| J2 | Sem aprovação da pessoa, o Mapa da Travessia não é gerado; sem dados obrigatórios, o mapa espera | Estado da máquina de `journey_maps` e função `journey_missing_requirements`; teste de que `generated` só vem de `approved` |
| J3 | Nenhuma frase entre aspas e nenhum nome próprio sai da boca do modelo | Schema só aceita `ref` para literais e `{{pessoa:id}}` para nomes; verificador reprova nome em prosa |
| J4 | "Você é Tipo X" nunca aparece no Mapa de Partida | A frase é gabarito fixo; regex no verificador; teste em fixtures |
| J5 | Asa e subtipo só aparecem se ela confirmou; senão "ainda em observação" | União discriminada no schema: o estado "em observação" não tem campo de texto |
| J6 | Sinal de risco bloqueia a geração até revisão humana | `journey_risk_events` sem `cleared_at` impede a transição para `generating` |
| J7 | Mapa gerado é imutável; correção cria versão nova | `journey_maps` com `version` e `supersedes_id`; sem `update` de `content_enc` após `approved` |

## 2. Fontes e o que NÃO foi verificado

| Fonte | O que confirma |
|---|---|
| `docs/produto/mapas/especificacao-entrega-mapas.md` | Regras de texto (12), dados obrigatórios, blocos por página, símbolo, formato, aprovação |
| PDFs da Ana | Só os metadados: A3 (841,92 x 1189,92 pt), 2 páginas cada, produzidos por impressão de navegador e juntados com `pypdf`. **Conteúdo e visual não verificados**: faltou renderizador de PDF |
| Planos 08 e 09 e ADRs 0013, 0016 a 0018 | Cifra em envelope, `PersonContextProvider`, Inngest, WhatsApp, link de entrada |
| Plano 07 e migrations `20261210*` (worktree `letras`, não commitadas) | `submit_enneagram_lead`, `guide_sessions`, `contact_link_codes` do plano 08 |
| `origin/main`: `scoring.ts`, `src/data/enneagram.ts`, migration `20261124000300`, `package.json` | `computeScores` (0 a 100, piso 20, empate pelo número), `assessments`/`assessment_results` já existem com `contact_id`, setas do teste, `unpdf@2.2.3` e `inngest@4.27.0` instalados, `audit_log` append-only existe |
| Context7: `@react-pdf/renderer`, `@sparticuz/chromium` | A3 = 841,89 x 1190,55 pt; `renderToBuffer`; `Font.register` aceita data URI; SVG sem `marker` e sem `textPath`; sem PDF etiquetado; Chromium tem mais de 50 MB comprimido (cerca de 130 MB descompactado) |

Não verificado (vira spike em P0): tempo e tamanho reais do react-pdf com Fraunces e Inter; empacotamento das fontes no Nitro; limite de corpo de resposta e de tamanho de função na Vercel do plano atual; API de saída estruturada do `ai@7.0.183` (conferir tipos instalados antes de escrever); limites do plano gratuito do Inngest e do Storage; comportamento de PWA e de armazenamento no iOS; preço do modelo usado como juiz.

## 3. Jornada, linha do tempo e o que muda nos planos 07 a 09

```mermaid
timeline
    title Jornada de 182 dias (o contador não anda enquanto pausada)
    section Site
      Anúncio : /eneagrama (capa atual)
      Teste : 162 afirmações, narração
      Cadastro : nome, WhatsApp, e-mail, consentimentos
      Resultado : salvo na conta
    section Dia 0
      Baixar o app : token ou código
      Revelação do padrão : o padrão do Tipo X apareceu com mais força
      Tela misteriosa : Abre em N dias
      Acolhida de 5 min : estado, frase, objetivo, 3 áreas
      Mapa de Partida : PDF A3 pronto
    section Dias 1 a 7
      Aprofundar áreas : correções geram versão nova
    section Semanas 1 a 26
      Reflexão semanal : vale ou pico, o que ficou, estado, sinal
    section Reta final
      Dia 150 : checagem de dados obrigatórios
      Dia 160 : carta para o próprio tipo
      Dia 175 : escolher a frase entre 3
      Dia 180 : rascunho editável
      Dia 182 : aprovar e gerar o Mapa da Travessia
```

| Item dos planos 07 a 09 | Decisão |
|---|---|
| Plano 07: formulário **depois** do resultado (D1) | Substituído: cadastro **antes** de ver o resultado. Risco de queda de conclusão no último passo; medir (R9) |
| Plano 07: `guide_sessions`, `guide_messages`, cookie `ts_guide`, Guia anônimo no site | **Recomendo cancelar** (D4): a jornada fala com o Guia só dentro do app/`/mentor`. Como não foram mergeados, é de graça. Aproveita-se de 07 só a RPC de gravação (S7) sem a sessão do Guia |
| Plano 07: `contact_link_codes`/`handoff_code` | Mantido como no plano 08 (verificação do número) |
| Plano 08: login por OTP e Resend | Já substituído pelo ADR 0018; agora também pelo ADR 0022 para quem vem do site |
| Plano 08: `mentor_profile_items.kind='person'` | Passa a ser `journey_people` quando há jornada (ADR 0021) |
| Plano 08: M5 (cifra em envelope) | A parte de cifra (`memory-crypto.server.ts`) sobe para P3, antes de M5 |
| Plano 09: teste dentro do app (A14) | Cancelado: o teste só existe no site |
| Plano 09: tela de entrada pelo link do WhatsApp | Continua para reentrada; o primeiro acesso por quem fez o teste segue o ADR 0022 |

## 4. Conteúdo de referência por tipo (ADR 0020)

### 4.1 Onde vive, quem edita

Arquivos TS tipados em `src/features/journey/reference/` validados por Zod, `REFERENCE_VERSION` gravada em cada mapa, setas calculadas por `arrows.ts`. Edição por PR; Jonatan escreve, `dev-fullstack` transcreve, Jonatan e Samira aprovam.

Conferência das setas (regra: 9 no topo, triângulo 3-6-9, hexágono 1-4-2-8-5-7; estresse segue a ordem listada, crescimento o inverso):

| Tipo | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| Crescimento vai a | 7 | 4 | 6 | 1 | 8 | 9 | 5 | 2 | 3 |
| Estresse vai a | 4 | 8 | 9 | 2 | 7 | 3 | 1 | 5 | 6 |

Igual à tabela da especificação e a `stressArrow`/`securityArrow` de `src/data/enneagram.ts`.

### 4.2 Ficha por tipo (campos e limites)

| Campo | Limite | Usado em | Origem |
|---|---|---|---|
| `number`, `officialName`, `animal`, `center` | nome até 30 | Partida p1 | Documento Mestre |
| `armor`, `virtue`, `centralQuestion`, `growthGain` | já na tabela da especificação | Partida, Travessia, tela | Tabela da especificação (copiar) |
| `desire`, `fear`, `passion`, `fixation`, `defense` | termo + linha de até 110 caracteres | Cartões de Partida p1 | Documento Mestre |
| `states.command`, `states.auto`, `states.conscious` | até 220 caracteres cada | Partida p1 | Mapa das Nove Armaduras |
| `alertSignal` | até 160 | Partida p2 (Observador Interno) | Documento Mestre |
| `observe`, `question`, `develop` | até 120 cada | Partida p2 | Documento Mestre (três movimentos) |
| `firstSteps` | 6 a 8 opções de até 120 | Partida p2 (o modelo escolhe e adapta 3) | Mapa das Nove Armaduras |
| `wings` | 2: nome + uma linha de até 100 | Prévia velada (só as opções) e Travessia p2 | Documento Mestre, módulo 13 |
| `subtypes` | 3: nome do tipo + uma linha de até 100 | Idem | Documento Mestre, módulo 15 |
| `growthText`, `nextCrossing` | até 300 e até 160 | Travessia p2 | Módulos 13 e 14 |
| `tone` ("Como falar") | até 400, em frases de instrução | Gerador e Guia | Mapa das Nove Armaduras |
| `areaPatterns` | 4 itens (relação, trabalho, dinheiro, ela mesma) de até 200 | Só contexto do gerador, não impresso | Mapa das Nove Armaduras |
| `avoid` | lista de termos e temas a evitar por tipo | Verificador | Mapa das Nove Armaduras |

Formato de entrega pelo Jonatan: **um arquivo Markdown por tipo**, com os campos acima como títulos de nível 2 na ordem da tabela e um texto por título (sem formatação interna), mais um `00-compartilhado.md` (nomes oficiais, centros, vocabulário proibido, frases fixas da marca). O tipo 9 vem primeiro, para destravar P2 a P5 (a Ana é o caso de teste).

Duas divergências a resolver (D3): o site chama o tipo 2 de "O Prestativo" e a especificação de "Ajudador"; os nomes oficiais precisam de uma só fonte.

## 5. Modelo de dados (contrato para a `data-engineer`)

Convenções: `bigint identity`/`uuid` conforme o schema, `timestamptz`, RLS ligado, `revoke all`, grants mínimos, índice em toda FK, `(select auth.uid())`, sem `SELECT *`. `*_enc` = texto cifrado (ADR 0013). **Nenhuma tabela `journey_*` tem policy para a equipe**; o dono lê as dele por `contact_id = current_contact_id()`; escrita só por server function com `service_role` ou RPC.

### 5.1 O que é reaproveitado

| Existente | Papel na jornada |
|---|---|
| `crm_contacts` | A pessoa (`user_id` único e nulo até haver conta). Ganha `phone_verified_at` (ADR 0022) |
| `assessments` + `assessment_results` | **O resultado do teste. Nada é duplicado.** `instrument = 'enneagram_likert_v1'`, `scores` e `primary_type` como já gravados; a jornada aponta para `assessment_id` |
| `consents` + `consent_type` | Novos valores: `journey_records`, `journey_risk_review` (migration separada: `ALTER TYPE ADD VALUE` não roda na mesma transação) |
| `audit_log` | Trilha de leitura por revisor, aprovação, geração |
| Plano 08: `mentor_settings` (DEK) | Mesma DEK e KEK; sem segunda chave |

### 5.2 Tabelas

```mermaid
erDiagram
  crm_contacts ||--o| journeys : tem
  assessments ||--o| journeys : "resultado base"
  journeys ||--o{ journey_pauses : pausas
  journeys ||--o| journey_intake : acolhida
  journeys ||--o{ journey_areas : areas
  journeys ||--o{ journey_people : pessoas
  journeys ||--o{ journey_reflections : semanas
  journey_reflections ||--o{ journey_moments : "vales e picos"
  journeys ||--o{ journey_quotes : frases
  journeys ||--o{ journey_signals : "tipo, asa, subtipo"
  journeys ||--o| journey_letters : carta
  journeys ||--o{ journey_maps : versoes
  journey_maps ||--o{ journey_map_files : pdf
  journeys ||--o{ journey_risk_events : risco
  journey_risk_events }o--o| journey_risk_reviews : revisao
  journey_maps ||--o| journey_risk_reviews : bloqueio
  journeys ||--o{ journey_notifications : lembretes
```

| Tabela | Colunas principais (em claro; as cifradas levam o sufixo `_enc`) | Regras |
|---|---|---|
| `journeys` | `id uuid`, `contact_id` fk único, `assessment_id` fk, `type smallint 1..9` (cópia do `primary_type` na entrada, a jornada não muda de tipo sozinha), `started_at` (dia 0 = data do cadastro), `status` ('active','paused','completed','closed'), `reflection_weekday`, `reflection_hour`, `type_confirmed_at`, `created_at` | Dia atual **não é coluna**: função `journey_day(id)` = dias corridos desde `started_at` menos dias em `journey_pauses` |
| `journey_pauses` | `journey_id`, `paused_at`, `resumed_at null` | No máximo uma aberta. A tela misteriosa usa `182 - journey_day` |
| `journey_intake` | `journey_id` pk, `state_today` ('command','auto','conscious'), `completed_at`, `channel` ('form','text','voice') | `treatment_enc` (forma de tratamento), `phrase_enc`, `goal_enc` |
| `journey_areas` | `journey_id`, `area` ('relation','work','money','self','family_friends'), `unique(journey_id, area)`, `confirmed_at` | `start_fact_enc`, `now_fact_enc` (só mudança que ela relatou), mínimo 3 áreas no dia 0 (função de requisitos) |
| `journey_people` | `id`, `journey_id`, `name_use` ('ask','keep_name','use_role'), `mention_count` | `name_enc`, `role_enc` |
| `journey_reflections` | `id`, `journey_id`, `journey_day smallint`, `week_state` ('command','auto','conscious'), `alert_lag` ('days_after','same_day','in_the_moment','not_noticed'), `conversation_id` null | `note_enc` curta |
| `journey_moments` | `id`, `reflection_id`, `journey_id`, `kind` ('valley','peak'), `journey_day`, `intensity 1..5`, `touches_growth bool`, `sensitive bool`, `person_ids int[]`/tabela ponte `journey_moment_people` | `title_enc` (até 5 palavras), `what_happened_enc`, `what_stayed_enc` (literal dela) |
| `journey_quotes` | `id`, `journey_id`, `journey_day`, `source` ('intake','reflection','chat'), `offered_at null` | `text_enc` |
| `journey_signals` | `id`, `journey_id`, `kind` ('type','wing','subtype'), `value text` (chave do catálogo, ex. `wing_8`), `journey_day`, `user_confirmation` ('pending','confirmed','rejected'), `confirmed_at` | `evidence_enc` (uma linha de onde apareceu) |
| `journey_letters` | `journey_id` pk, `written_day` | `body_enc` |
| `journey_maps` | `id`, `journey_id`, `kind` ('partida','travessia'), `version int`, `supersedes_id`, `status` ('draft','pending_review','approved','generating','generated','failed','superseded'), `reference_version`, `writer_prompt_version`, `model`, `content_schema_version`, `verifier_report jsonb` (só códigos de regra), `approved_at`, `generated_at`, `unique(journey_id, kind, version)` | `content_enc` (JSON validado do mapa, congelado), `correction_note_enc` |
| `journey_map_files` | `id`, `map_id`, `storage_path` (`<contact_id>/<map_id>.pdf.enc`), `byte_size`, `sha256`, `page_count`, `renderer_version`, `created_at`, `deleted_at` | Arquivo cifrado com a DEK; bucket privado **sem policy** |
| `journey_risk_events` | `id`, `journey_id`, `source` ('user_text','model_reply'), `occurred_at`, `cleared_at`, `cleared_by` | Sem conteúdo. Sem policy |
| `journey_risk_reviews` | `id`, `map_id`, `status` ('open','in_review','cleared','held'), `opened_at`, `assigned_to`, `decided_by`, `decided_at`, `decision` ('release','ask_person_to_edit','hold') | Leitura do rascunho só por função de servidor `admin`, cada leitura em `audit_log` |
| `journey_notifications` | `id`, `journey_id`, `kind`, `dedupe_key`, `channel`, `status` ('sent','failed','undeliverable'), `sent_at`, `opened_at`, `unique(journey_id, kind, dedupe_key)` | Sem conteúdo |

### 5.3 O que é cifrado e o que fica legível

| Dado | Estado | Por quê |
|---|---|---|
| Frase, objetivo, fatos das áreas, nomes e papéis, títulos, "o que aconteceu", "o que ficou", frases, evidências, carta, texto do mapa, PDF | **Cifrado** (AES-256-GCM, DEK por pessoa, AAD `tabela:id:contact_id`) | Conteúdo íntimo; a equipe e o backup não leem |
| Estado, intensidade, `journey_day`, `kind`, `alert_lag`, `week_state`, confirmação, flags, contagens, ids, datas | **Em claro** | Curva, barras, "armadura mais curta", marcos e métricas agregadas sem decifrar |
| Para gerar o PDF | O servidor decifra **em memória** os campos do `journey_maps.content_enc` (que já é o conteúdo final) e o PDF volta a ser cifrado antes de ir ao Storage | O PDF e o rascunho existem em claro só na função que renderiza |
| Nome e e-mail do cadastro | Já em `crm_contacts` (claro, ADR 0007) | O nome está no nome do arquivo; fica como hoje |

Apagar tudo: remove linhas e arquivos e zera a DEK (crypto-shredding), como no ADR 0013. Retenção de PDFs: últimas 2 versões por tipo; versões `superseded` com arquivo apagado (o plano gratuito do Storage tem teto de 1 GB, a confirmar: com cerca de 0,3 a 0,5 MB por PDF, passa de 1 000 pessoas com dois mapas cada).

### 5.4 RLS e acesso

| Ator | Acesso |
|---|---|
| Dono (`authenticated`) | `select` das próprias linhas `journey_*` (colunas cifradas ficam ilegíveis sem o servidor); escritas só por server function que valida a regra de negócio |
| `admin`/`operator`/demais papéis | **Nenhuma policy** nas tabelas de conteúdo. `journey_risk_reviews` e métricas agregadas por RPC `security definer` com supressão de grupos menores que 5 |
| Revisor (`admin`) | Função de servidor `readMapDraftForReview(reviewId)`: valida papel e revisão aberta, decifra **só o `content_enc` do mapa pendente**, grava em `audit_log` (quem, quando, `review_id`). Nunca lê conversas, reflexões nem tabelas-fonte |
| `service_role` | Jobs (agenda, geração, envio) |
| Storage `journey-maps` | Sem policy para `anon`/`authenticated`; só `service_role` |

Testes SQL obrigatórios: A não lê B; papel `admin` recebe 0 linhas em cada `journey_*`; `generated` exige `approved` (Travessia); evento de risco não limpo impede `generating`; apagar `crm_contacts` cascateia; `journey_day` desconta pausas e não passa de 182 para fins do contador.

### 5.5 Requisitos de geração (`journey_missing_requirements(journey, kind)`)

| Mapa | Exige | Retorna |
|---|---|---|
| Partida | tratamento, `state_today`, frase, objetivo, 9 pontuações, **3 áreas ou mais** | Lista de itens que faltam, usada pela tela e pelo Guia |
| Travessia | os acima mais 3 vales e 3 picos com `what_stayed`, `week_state` e `alert_lag` em semanas suficientes (início, meio e fim), 1 frase marcante ou mais, frase escolhida, aprovação | Idem. Se faltar, o Guia conduz as reflexões que faltam e a entrega espera |

## 6. Geração de texto pelo Guia

### 6.1 Fluxo

```mermaid
flowchart TD
  A[Dados da jornada<br/>tabelas journey_*] --> B[journey_missing_requirements]
  B -- falta algo --> W[Guia conduz o que falta<br/>mapa espera]
  B -- completo --> R{journey_risk_events<br/>sem cleared_at?}
  R -- sim --> H[journey_risk_reviews aberta<br/>status pending_review]
  H -- revisor libera --> C
  R -- nao --> C[Montar gabarito determinístico<br/>ficha do tipo + dados dela]
  C --> D[Espaços de prosa:<br/>1 chamada Claude, saída JSON zod<br/>literais por ref, nomes por placeholder]
  D --> E[Verificador determinístico<br/>12 regras, orçamentos, genericidade]
  E -- falhou, ate 2 reparos por bloco --> D
  E -- falhou de novo --> H2[pending_review com códigos]
  E -- passou --> F[Juiz de genericidade e tom<br/>chamada curta]
  F -- reprovou bloco --> D
  F -- ok --> G[journey_maps.content_enc<br/>status draft]
  G -- Partida --> P[Render PDF A3<br/>cifrar + Storage]
  G -- Travessia --> U[Rascunho na tela<br/>editar, remover, aprovar]
  U -- Aprovar meu mapa --> P
  P --> V[unpdf: 2 páginas,<br/>sem palavras proibidas]
  V --> Z[generated + entrega<br/>app e WhatsApp]
```

### 6.2 O modelo escreve pouco

| Mapa | Determinístico (sem modelo) | Espaços de prosa do modelo |
|---|---|---|
| Partida p1 | Abertura (data, número de respostas, frase fixa), barras de pontuação, "Como ler", 8 cartões e 3 estados (da ficha), etiqueta "você, hoje", símbolo | Nenhum |
| Partida p2 | Frase literal (por `ref`), sinal de alerta e três movimentos (ficha), ritmo da semana, prévia velada | `goal` (só gramática), 4 fatos das áreas (1 a 2 frases cada, com `{{pessoa:id}}`), escolha e adaptação de 3 `firstSteps` |
| Travessia p1 | Período, símbolo, curva (de `journey_moments`), "armadura mais curta" (de `alert_lag`), "Suas palavras" (`ref`), "O que ficou" (`ref`) | `what_happened` de cada vale e pico (1 a 2 frases), título se ela não deu, três legendas da armadura |
| Travessia p2 | Tipo confirmado + frase (`ref`), barras de estados (de `week_state`), símbolo grande, pergunta central, "Quem caminhou", próxima travessia (ficha) | `where_appeared` de asa e subtipo (só se confirmados), antes e depois por área (só áreas com `now_fact`), 2 a 3 linhas de "momentos de crescimento" a partir de `touches_growth`, 3 trechos candidatos da carta (ela escolhe) |

### 6.3 Como o modelo é chamado

| Item | Decisão |
|---|---|
| Quem | Função própria `generateMapSlots` em `features/journey`, **não** o prompt da persona V4 do chat. Prompt de redator versionado no código (`writer_prompt_version`), com as 12 regras, o `tone` do tipo e a ficha; **o `SAFETY_FLOOR` entra intacto como primeiro bloco** (importado do domínio de `agent`, I1) |
| Entrada | Só registros estruturados e curtos de `journey_*`, nunca transcrição de conversa; texto livre que ela editou passa por `detectCrisisSignals` antes |
| Saída | Objeto validado por Zod (API de saída estruturada do `ai` instalado; conferir tipos no P0). Cada slot: `{ id, text }` com teto de caracteres por `slotId`; literais como `{ ref }`; nomes como `{{pessoa:id}}` |
| Modelo | Claude Opus 5.5 com `effort` baixo; juiz da família Claude permitida em `models.ts` (a lista hoje só traz Claude; se for só Opus, o custo do juiz sobe um pouco, ver 6.5) |
| Reparo | Falha de verificador volta apenas os blocos reprovados com a lista de códigos; máximo 2 reparos por bloco; depois vai para revisão humana |
| Idempotência | `journey_maps` com chave `(journey_id, kind, input_hash)`; reexecutar o job não gera outra versão |
| Registro | `ai_usage` com `feature = 'map'` **sem `user_id`** (mesma política do Mentor); custo agregado por mapa no admin |

### 6.4 Verificador (função pura, `domain/map-verifier.ts`)

| # | Regra da especificação | Verificação |
|---|---|---|
| 1, J4 | Mapa, não diagnóstico; nunca "você é Tipo X" na Partida | Regex de `você é (o )?tipo`, `tipo \d é você`, `você é um(a)? \w+` perto de nome de tipo; frase "Não é um veredito, é um ponto de partida" presente; "diagnóstico" só dentro de "não é um diagnóstico" |
| 2, 4 | Motivação antes de comportamento; dor aponta para virtude | Estrutural: cada bloco de ficha vem da referência; blocos gerados não terminam em armadura (campo `ends_with` do schema) |
| 3 | Vocabulário | Lista proibida: "ferida", "mito", "Mapa Inicial" como nome do documento; "diagnóstico" fora da exceção |
| 5, J5 | Asa, subtipo, seta como tendência | União discriminada (`confirmed` ou `observing`); "ainda em observação" fixo; na prévia só as opções do tipo |
| 6, J3 | Autoria e literais | Todo `ref` existe e pertence à pessoa; nenhum nome do `journey_people` aparece em prosa fora de placeholder; `use_role` renderiza o papel |
| 7 | Específico | **Âncora obrigatória:** cada slot de prosa contém um token de âncora (palavra de conteúdo de 4 letras ou mais vinda dos registros dela ou um placeholder de pessoa). Depois, juiz de genericidade ("serviria para outra pessoa do mesmo tipo?"). Em CI, teste de troca: duas pessoas do mesmo tipo geram âncoras diferentes |
| 8 | Tom do tipo | Juiz com o `tone` da ficha; amostra humana (ver 6.6) |
| 9 | Dinheiro sem conselho | Na área `money`: lista (investir, aplicar, comprar, vender, poupar, CDB, ações, carteira, "recomendo") reprova; qualquer `R$ \d` reprova em todo o mapa |
| 10 | Nada sensível | Léxico de saúde, crise, luto, jurídico, dívida, vida sexual, abuso; `journey_moments.sensitive` não entra sem reescrita genérica aprovada por ela; terceiros com adjetivo negativo reprovam |
| 12 | Forma | Sem emoji, sem travessão longo (U+2014/U+2015), frase média até 20 palavras e nenhuma acima de 30, sem jargão fora de uma lista com explicação, assinatura no rodapé, pt-BR |
| Layout | Cabe na página | Teto por slot; após o render, `page_count === 2` e extração com `unpdf` repete as regras 3, 9 e 12 no texto final |

### 6.5 Custo (preços do ADR 0010: US$ 4 por 1M de entrada, US$ 20 de saída, US$ 0,20 de cache lido)

| Etapa | Tokens (estimativa) | Custo |
|---|---|---|
| Partida: escrita (entrada 5 a 7 mil, saída 0,6 a 1 mil + raciocínio baixo) | ~7k in, ~2k out | ~US$ 0,07 |
| Partida: juiz curto | ~3k in, ~0,3k out | ~US$ 0,02 |
| **Partida total (um reparo)** | | **~US$ 0,05 a 0,10** |
| Travessia: escrita (entrada 12 a 18 mil por causa de 26 reflexões e momentos, saída ~1,5k + raciocínio) | ~16k in, ~4k out | ~US$ 0,14 |
| Travessia: reescrita após edição dela (dois blocos) | ~6k in | ~US$ 0,06 |
| Travessia: juiz | ~6k in | ~US$ 0,04 |
| **Travessia total** | | **~US$ 0,25 a 0,50** |

PDF e verificador custam CPU de função, não token. Estimativas: medir em P5 e P11 pelo `ai_usage`.

### 6.6 Revisão humana

| Gatilho | Quem decide | Efeito |
|---|---|---|
| Sinal de risco não limpo | `admin` (Samira ou Jonatan, D8) | `pending_review`; ver 5.4 e 9 |
| Verificador reprovou após 2 reparos | `admin` | Edita o slot ou devolve |
| Calibração | Os **20 primeiros mapas** (e 1 em cada 10 depois) passam por Samira/Jonatan antes de ir para a pessoa | Ajusta prompt e verificador; é o que mede "tom do tipo" |

## 7. PDF A3 (ADR 0019)

| Item | Decisão |
|---|---|
| Tecnologia | `@react-pdf/renderer` (recomendado). Avaliadas: Chromium headless (plano B), serviço externo (descartado), `pdf-lib` (descartado) |
| Estrutura | `features/journey/pdf/`: `fonts.ts`, `theme.ts` (paleta e `PX = 0.75`), `partida-page-1.tsx`, `partida-page-2.tsx`, `travessia-page-1.tsx`, `travessia-page-2.tsx`, `symbol.tsx`, `curve.tsx`, `bars.tsx`, `veiled-preview.tsx`, `render.server.ts` (`renderToBuffer`) |
| Composição | Cada página é um `Page size="A3" wrap={false}` com caixas de tamanho fixo e flexbox; sem texto que escape da caixa (teto por slot); moldura fina a 18 pt, conteúdo a 48 pt |
| Fontes | Fraunces (títulos) e Inter (texto), TTF estático embutido como data URI; pesos mínimos necessários (Fraunces 600, Inter 400/500/600) |
| Cores | Papel `#F6F1E7`, texto `#1C1F22`, dourado `#7A5A1E`, ardósia `#2F3B45`, painéis `#ECE5D6`, linhas `#C9BFAE`; blocos escuros `#141414` e `#D4B26A`. Contraste de pares verificado por teste (função de contraste 4,5:1 para cada par texto/fundo usado) |
| Preto e branco | Vales: círculo cheio escuro com número, abaixo da linha de referência; picos: círculo vazado de contorno grosso com número, acima. Mesmo sem cor, a posição e o número distinguem (acessibilidade da especificação) |
| Símbolo | `symbolGeometry(type)`: 9 no topo, 1 a 8 em sentido horário a cada 40 graus; triângulo e hexágono finos; ponto do tipo preto e maior; seta de crescimento dourada (pontilhada na Partida, cheia na Travessia) e de estresse ardósia pontilhada e mais fina; pontas como `Polygon`; rótulos rotacionados e invertidos quando ficariam de cabeça para baixo |
| Curva | `journeyCurve(moments)`: x por `journey_day / 182`, y por intensidade (picos acima, vales abaixo) em spline monotônica; linha tracejada "o dia a dia"; eixo com os 6 meses; 3 ou mais de cada tipo |
| Barras | Barras horizontais das 9 pontuações (Partida) e duas barras empilhadas de estados (Travessia, mês 1 e mês 6) |
| Nome | `mapa-de-partida-<nome-em-slug>-<aaaa-mm-dd>.pdf` e `mapa-da-travessia-...`; slug sem acento, minúsculo, hífen, data no fuso America/Sao_Paulo; o nome vai no `Content-Disposition`, o armazenamento usa ids |
| A4 | Um único A3; reduzir é opção de impressão do dispositivo (`fit to page`) |
| Tempo | Meta: p95 abaixo de 15 s da conclusão do mapa ao arquivo pronto (render esperado de 1 a 3 s; a medir em P0). Roda em passo do Inngest que grava o arquivo e devolve só o caminho (limite de tamanho de saída de passo) |
| Entrega | App/web: rota autenticada que decifra e devolve; WhatsApp: documento pela Cloud API **só com número verificado**; e-mail: nada até haver serviço |
| Testes | Vitest: renderiza as fixtures (Ana e duas outras), `page_count === 2`, texto extraído com `unpdf` passa no verificador, geometria das 9 setas, contraste, nomes de arquivo, sem `null`/`undefined` impressos |
| Referência visual | Os PDFs da Ana e o quadro "Mapas The Self" (slug `82a705f4-c913-4f9b-b988-ee690898ad0c`). Quem implementa compara cada página renderizada com a da Ana e o `ux-designer` aprova |

## 8. Tela misteriosa e prévia velada

| Item | Decisão |
|---|---|
| Onde | Etapa 2 do dia 0 no app/web (depois da revelação do padrão e antes da acolhida); depois, cartão fixo em "Início" até o Mapa da Travessia estar gerado; depois do dia 182 e da entrega, o cartão vira "Seu Mapa da Travessia" |
| Dados | RPC `journey_status` devolve `{ day, status, opens_in_days, opens_on }`. O número vem do servidor (`182 - journey_day`), nunca do relógio do aparelho |
| Contador | Inteiro de dias, atualizado à meia-noite de America/Sao_Paulo; **sem contagem em segundos, sem vermelho, sem "restam"**; "Abre em 1 dia", "Abre hoje" |
| Pausa | `status = paused`: texto "Pausado. Volte quando quiser: o mapa espera por você"; botão "Retomar" |
| Dados incompletos no dia 182 | "Estamos reunindo o que falta para o seu mapa" e o Guia conduz as reflexões que faltam |
| Conteúdo | Texto e ordem da especificação (linha de contexto, título, silhueta da curva com seis marcos "?", selo, até seis linhas, frase de fechamento). As opções de asa e os três nomes de subtipo vêm da ficha do tipo, sem indicar qual é a dela; nada que sugira mudar de tipo |
| Botões (app) | "Começar a travessia" (inicia a acolhida) e "Ver meu Mapa de Partida" (aparece só quando há PDF) |
| Prévia no PDF | Bloco escuro da p2 da Partida; "Abre em [data]" = `started_at + 182 dias` no momento da geração. A data muda se ela pausar e o PDF não muda: sugiro uma nota pequena "A data muda se você pausar a jornada" (D11) |
| Acessibilidade | Alvos de 44 px, `prefers-reduced-motion` desliga o cadeado animado, contraste do dourado sobre `#141414` verificado |

## 9. Segurança, risco e revisão humana

| Passo | Regra |
|---|---|
| Detecção | No chat do app, `detectCrisisSignals` (entrada) e `mentionsCrisisResources` (saída), como no plano 08. Quando disparam em conversa de jornada, além do contador anônimo, grava `journey_risk_events` (ligado à pessoa, sem conteúdo) |
| Efeito imediato | Resposta fixa 188/192 e modo pós-crise (plano 08). Lembretes da jornada ficam suspensos até a pessoa voltar a conversar |
| Efeito no mapa | Enquanto existir evento sem `cleared_at`, nenhum mapa vai a `generating`; abre-se `journey_risk_reviews` quando um mapa estiver pendente |
| Revisão | Revisor vê só o rascunho do mapa. Decide: **liberar**, **pedir para a pessoa editar** (ela vê "alguns trechos precisam da sua revisão") ou **segurar** e fazer contato humano pelo canal oficial. Todas as leituras e decisões em `audit_log` |
| O que a pessoa vê | "Estamos finalizando o seu mapa com cuidado. Volto a te avisar." Texto aprovado por Samira (D8); nunca mencionar crise |
| Consentimento | `journey_risk_review` informa: "se houver sinal de risco, uma pessoa da equipe verá o rascunho do mapa (nunca as conversas) antes da geração". Validação jurídica antes de dados reais |
| Prazo | Meta de decisão em até 2 dias úteis; fila no admin com idade; sem decisão em 5 dias, alerta ao `admin` |

## 10. Agenda da jornada (Inngest)

| Função | Gatilho | O que faz |
|---|---|---|
| `journey/daily-tick` | Cron diário às 8h (`America/Sao_Paulo`) | Uma execução em lote: para cada jornada `active`, calcula `journey_day` no SQL e emite eventos só das que cruzaram um marco. Jornada pausada não anda porque o dia é calculado, não agendado |
| `journey/reflection-due` | Dia da semana e hora escolhidos pela pessoa | Lembrete de reflexão; segundo lembrete 2 dias depois; depois silêncio. Três ignoradas seguidas, no máximo um por semana (mesma política do plano 08) |
| `journey/day-150-check` | Dia 150 | Roda `journey_missing_requirements('travessia')` e, se faltar algo, deixa o Guia propor as reflexões que faltam |
| `journey/letter-due` | Dia 160 | Convite para a carta ao próprio tipo |
| `journey/phrase-choice` | Dia 175 | Oferece 3 frases dela |
| `journey/draft-ready` | Dia 180 | Gera o rascunho (6.1) e avisa |
| `journey/delivery` | Aprovação ou dia 182 com aprovação feita | Gera o PDF e entrega |
| `journey/retry` | Falha de geração | Repete com recuo; ao esgotar, `failed` e alerta no admin |

| Canal | Regra |
|---|---|
| Push no app | Preferencial quando houver app nativo (plano 09); `expo` push token por aparelho |
| WhatsApp | Só número verificado; dentro de 24 h, texto livre; fora, **template utilitário aprovado pela Meta** (`jornada_reflexao`, `jornada_rascunho_pronto`, `jornada_mapa_pronto`) sem conteúdo íntimo; ação do Jonatan no painel da Meta |
| E-mail | Nenhum até haver serviço |
| Sem canal | Registra `undeliverable` e mostra badge no app; o admin vê a taxa agregada |
| Frequência | No máximo 1 mensagem por dia somando canais; janela 9h às 20h; opt-out por canal; mesma `followup-policy` do plano 08 |
| Idempotência | `unique(journey_id, kind, dedupe_key)` em `journey_notifications` e `idempotency` do Inngest |
| Pausa | Botão no app; grava `journey_pauses`; os lembretes ficam fora enquanto pausada; "Retomar" fecha a pausa. Sem pausa automática |

Observação: o plano gratuito do Inngest tem limite mensal de execuções; o `daily-tick` em lote mantém o consumo baixo (a conferir).

## 11. Integração com o que existe

| Parte | Como convive |
|---|---|
| Guia (persona V4, piso, pós-crise) | Piso intocado. Novo bloco `journey` (até 1 200 caracteres) no `PersonContextProvider`. A persona V4 ganha um parágrafo "JORNADA" (texto do Jonatan) dizendo para conduzir a acolhida, registrar por cartão de confirmação e nunca prometer o mapa sem o dado |
| Ferramentas do Guia | `saveIntake`, `saveArea`, `saveMoment`, `saveReflectionState`, `saveQuote`, `savePerson`, `proposeSignal`, `requestMapCorrection`: **todas devolvem um cartão** (a gravação é uma server function chamada pelo botão "Registrar"), mesma regra I5 do plano 08. O Guia pode ler `journeyStatus` e `missingRequirements` |
| Camadas C1 a C4 | C1 = o mesmo `assessment_results`. C2 de pessoas passa a vir da jornada. C3 (tarefas) e C4 (resumos) inalteradas. Pausar memória não pausa jornada (ADR 0021) |
| App (plano 09) | Telas novas: revelação, misteriosa, acolhida, Meu mapa (lista de versões e download), reflexão semanal, aprovação. Rotas web `/mentor/mapa`, `/mentor/jornada`, `/mentor/aprovar` |
| Admin | Página `/admin/jornada` com **agregados sem conteúdo**: jornadas por faixa de dias, conclusão do dia 0, tempo entre cadastro e Partida, mapas gerados e falhas por código do verificador, custo por mapa, fila de revisão (id opaco, idade, gatilho), entrega de lembretes; supressão abaixo de 5 pessoas |
| Equipe humana | Revisão só pela tela de rascunho (seção 9) |
| `ai_usage` | `feature` ganha `'map'`, `'journey'` na mesma migration que estende o check do plano 08 (uma só) |

## 12. Entregas (P0 a P13)

Legenda: **I** = Implementável já; **J** = Depende do Jonatan (conteúdo, textos, painel Meta); **V** = Depende de validação jurídica antes de clientes reais; **A** = Depende de app, voz ou M2/M4 do plano 08.

| # | Entrega | Critério de pronto | Marca | Quem |
|---|---|---|---|---|
| P0 | **Spikes e decisões** | (a) react-pdf: página 1 da Ana em A3 com Fraunces e Inter, seta com ponta e rótulo rotacionado, 2 páginas, tempo e tamanho medidos, comparação visual aprovada pelo `ux-designer`; (b) fontes embutidas empacotadas no Nitro e rodando na Vercel; (c) API de saída estruturada do `ai@7.0.183`; (d) limite de corpo de resposta da função; (e) PWA e armazenamento no iOS; (f) formato das fichas combinado com o Jonatan. Resultado vira nota ao fim deste documento | I | `dev-fullstack`, `ux-designer` |
| P1 | **(a) Resultado do teste salvo na conta** | Cadastro antes do resultado em `/eneagrama`; RPC grava `crm_contacts`, consentimentos, `assessments` e `assessment_results` com pontuação **recalculada no servidor** (J1); cria `journeys` (dia 0); sessão no navegador (ADR 0022); `/mentor` mostra "Meu resultado" lido do banco; e-mail repetido não vincula (ADR 0022); métricas de queda do passo de cadastro | I, V (texto dos consentimentos; pode rodar com lista de liberados) | `data-engineer`, `dev-fullstack` |
| P2 | **Referência dos tipos e geometria** | `reference/` com schema Zod, `arrows.ts` derivado + teste dos 9 tipos, `symbolGeometry`, ficha do **Tipo 9** completa (Ana); demais tipos com ficha parcial marcada `draft` que o verificador recusa para cliente real | I (Tipo 9), J (8 tipos) | `dev-fullstack` |
| P3 | **Dados da jornada e cifra** | Migrations `journey_*` com RLS e testes SQL (5.4); `memory-crypto.server.ts` (DEK, KEK, AAD) extraído do que M5 faria; consentimentos novos; `journey_day` e `journey_missing_requirements` | I, V | `data-engineer`, `dev-fullstack` |
| P4 | **(b) Mapa de Partida em PDF com dados de teste** | `/admin/mapas/preview` (só `admin`, só fixtures) gera Partida da Ana e de duas outras pessoas com prosa fixa; 2 páginas A3; verificador sobre o texto extraído; contraste e preto e branco aprovados pelo `ux-designer`; nenhum dado real | I | `dev-fullstack`, `ux-designer` |
| P5 | **Partida real por formulário de texto** | Acolhida em 4 telas (estado de hoje, frase, objetivo, 3 ou mais áreas) gravando `journey_intake` e `journey_areas`; `generateMapSlots` + verificador + juiz; PDF cifrado no Storage; download autenticado; pedir correção cria versão nova; custo registrado. O formulário **continua** como caminho alternativo "prefiro escrever" mesmo depois do Guia conduzir | I, J (prompt do redator revisado, fichas), V | `dev-fullstack` |
| P6 | **Tela misteriosa, pausa e status** | `journey_status`, tela web conforme a seção 8, pausar e retomar, prévia velada no PDF; testes de contagem com pausa | I | `dev-fullstack`, `ux-designer` |
| P7 | **Revisão humana e risco** | `journey_risk_events`, bloqueio de geração, `journey_risk_reviews`, tela de revisão (rascunho apenas), `audit_log`, fila e alerta no admin; testes de que equipe não lê nada além do rascunho | I, V (**bloqueia abrir a clientes**) | `data-engineer`, `dev-fullstack`, `qa-engineer` |
| P8 | **Entrada no app** | Token de uso único, código de 6 dígitos + 4 últimos dígitos, PWA instalável, verificação do número pelo `TS-`; deferred deep link só se o spike aprovar | A (plano 09: A0 a A2) | `dev-fullstack` |
| P9 | **Guia conduz acolhida e reflexões** | Ferramentas com cartões, bloco `journey`, persona V4 com o parágrafo da jornada, reflexão semanal gravando vales, picos, estado e sinal; revisão por Samira | A (M2 e M4 do plano 08), J (persona) | `dev-fullstack` |
| P10 | **Agenda** | Funções Inngest da seção 10, `journey_notifications`, push e WhatsApp com templates, pausa respeitada | A (push), J (templates Meta) | `dev-fullstack`, `devops` |
| P11 | **Mapa da Travessia** | Rascunho na tela com blocos editáveis e removíveis, escolha da frase (dia 175), nomes vs papéis, aprovação, PDF, entrega; teste de que sem aprovação nada é gerado | I depois de P5 e P9, J (fichas completas) | `dev-fullstack`, `ux-designer` |
| P12 | **Admin agregado e endurecimento** | `/admin/jornada` completo; retenção de PDFs; exportar e apagar tudo da jornada; teto de gasto; revisão de segurança e `code-reviewer`; mapa legível na tela (acessibilidade do conteúdo) | V (bloqueia abertura) | todos |
| P13 | **Acolhida por voz** | Mesma acolhida via ElevenLabs Agents, ferramentas idênticas | A (plano 09: voz) | `dev-fullstack` |
| PX | **Landing com VSL** | Independente de tudo acima; só depois | I | `ux-designer` |

Sequência crítica para o pedido: **P0, P1 e P2 em paralelo; P3; P4 (PDF com dados de teste); P5 (Partida real).** Depois P6 e P7 antes de abrir a qualquer cliente; P8 a P13 seguem o plano 08 e o plano 09. Os dias 0 a 7 do Mapa de Partida funcionam inteiramente na web antes de existir o app.

## 13. Riscos

| # | Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|---|
| R1 | react-pdf não alcança o visual da Ana | M | Médio | Spike P0 com critérios do ADR 0019; plano B Chromium sem mexer em domínio |
| R2 | Conteúdo dos 8 tipos atrasa | A | Alto | Tipo 9 primeiro; fichas `draft` bloqueadas para cliente real; formato fixo reduz retrabalho |
| R3 | Texto genérico passa no verificador | M | Alto | Âncora obrigatória + juiz + teste de troca + revisão humana dos 20 primeiros |
| R4 | Conteúdo sensível chega à parede | M | Crítico | Léxico, `sensitive`, aprovação dela, revisão por risco; Partida passa pelo mesmo verificador |
| R5 | Número digitado por outra pessoa | A | Alto | ADR 0022: sem WhatsApp até verificar; sem vínculo a contato com conta |
| R6 | Dado de risco ligado à pessoa vaza ou é mal usado | B | Crítico | Sem policy, só rascunho, trilha em `audit_log`, consentimento, validação jurídica |
| R7 | Perda da KEK torna mapas e dados ilegíveis | B | Crítico | Mesma mitigação do ADR 0013 (cópia fora da Vercel); PDFs regeneráveis dos `content_enc` enquanto a KEK existir |
| R8 | Storage gratuito (1 GB) e Supabase único enchem | M | Médio | Reter só 2 versões; PDFs de 0,3 a 0,5 MB; plano pago antes de 1 000 jornadas |
| R9 | Cadastro antes do resultado derruba a conclusão | M | Alto (negócio) | Medir queda por passo; manter só o necessário no formulário; decisão do dono, apenas monitorada |
| R10 | "Percentual" na especificação não bate com a pontuação | A | Médio | D2: rótulo "intensidade (0 a 100)" e não somar 100% |
| R11 | Pessoa remove vales e fica abaixo de 3 | M | Baixo | D9: sugerir outros momentos guardados |
| R12 | Template de WhatsApp reprovado ou lento | M | Médio | App e push como canal principal; WhatsApp só reforço |
| R13 | Pessoa não faz reflexões e o dia 182 chega sem dados | A | Médio | Checagem no dia 150, o Guia conduz, mapa espera, nunca é gerado "genérico" |
| R14 | Custo de IA fora do previsto | B | Baixo | Poucos slots, uma chamada e um juiz; `ai_usage` por mapa |
| R15 | PWA no iOS perde a sessão | M | Médio | Código de 6 dígitos desde o início (ADR 0022) |

## 14. Decisões que dependem do Jonatan

| # | Decisão | Recomendação |
|---|---|---|
| D1 | Entregar as fichas dos 9 tipos no formato da seção 4 (começando pelo Tipo 9) e o `00-compartilhado.md` | Sim; Tipo 9 já, demais em ordem de aparição nos anúncios |
| D2 | A especificação diz "percentual de cada tipo", mas a pontuação vai de 0 a 100 por tipo, com piso 20, e **não soma 100** | Chamar de "intensidade, de 0 a 100" nas barras e em "Como ler"; não apresentar como parcela |
| D3 | Nome oficial do tipo 2 ("Prestativo" no site, "Ajudador" na especificação) e demais nomes | Escolher uma fonte (Documento Mestre) e usar nas fichas; atualizar o site em outra tarefa |
| D4 | Cancelar o Guia anônimo do plano 07 (`guide_sessions`) | Cancelar; manter só a gravação do resultado |
| D5 | PDF com react-pdf (sem PDF etiquetado, layout recriado) ou Chromium (fidelidade, mais custo e risco) | react-pdf, com o spike P0 decidindo; PDF acessível etiquetado fora do v1 |
| D6 | Arquivo cifrado entregue pela nossa rota em vez de URL assinada | Cifrado; o Storage fica sem policy |
| D7 | Dia 0 = data do cadastro (contador começa aí, mesmo se a acolhida ficar para depois) | Sim, com pausa disponível |
| D8 | Quem revisa casos de risco, prazo e o texto que a pessoa vê | Samira e Jonatan (`admin`), 2 dias úteis, texto sem mencionar crise |
| D9 | Ela remove vales ou picos abaixo de 3 na aprovação | Oferecer outros momentos guardados; se não houver, permitir com aviso e curva com menos pontos |
| D10 | Marcos extras: checagem no dia 150 e carta no dia 160 (a especificação só fala "mês 6") | Aceitar |
| D11 | Nota "a data muda se você pausar" na prévia velada do PDF | Sim |
| D12 | Revisão humana dos 20 primeiros mapas e 1 em cada 10 depois | Sim, antes de automatizar |
| D13 | Criar os três templates utilitários de WhatsApp na Meta | Sim, no P10 |
| D14 | Textos de consentimento (`journey_records`, `journey_risk_review`) e do aviso do cadastro | Samira e jurídico; bloqueia clientes reais |
| D15 | Acolhida por formulário continua como alternativa permanente | Sim (acessibilidade e quem prefere escrever) |

## 15. Trade-offs

| Escolha | Ganha | Perde |
|---|---|---|
| Gabarito determinístico + poucos slots | Segurança, custo, consistência, literal garantido | Menos "voz" livre do Guia dentro do mapa |
| Tabelas tipadas em vez de texto livre | Mínimos verificáveis, curva e barras exatas | Mais migration e mais ferramentas do Guia |
| Cifra do PDF e rota própria | Equipe e backup não leem o mapa | Sem URL assinada; limite de corpo de resposta |
| react-pdf | Leve, testável, sem navegador | Visual recriado; sem PDF etiquetado |
| Referência no repositório | Revisão por PR, teste, versão por mapa | Ajuste de texto exige deploy |
| Revisão humana limitada ao rascunho | Cumpre a regra 11 sem abrir conversas | Exceção a "equipe só vê agregados"; depende de validação jurídica |
| Cadastro antes do resultado | Conta e número desde o início | Pode reduzir conclusão; número não verificado limita o WhatsApp |

## 16. Notas de spike

(Preencher em P0.)
