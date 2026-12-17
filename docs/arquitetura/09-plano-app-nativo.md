# 09 - Plano: app nativo do The Self Map (iPhone e Android) com sessões de voz em tempo real com o Guia The Self

Data: 2026-12-16 | Base: worktree `feat/mentor-ia-plano` (HEAD `0a5a864`, com M2 e M3 não commitados) lido junto com `origin/main` (`1c13304`, PRs #11 a #16); plano 07 e ADR 0011 lidos no worktree `the-self-map-letras` | Autor: architect | Status: proposto, aguardando as decisões da seção 13. Complementa `08-plano-mentor-ia.md` (ADRs 0012 a 0015). Registra decisões nos ADRs `0016` (local do código), `0017` (voz em tempo real) e `0018` (entrada pelo link pessoal do WhatsApp). **Revisão de 2026-12-16:** o dono decidiu que não há Resend no início, que o WhatsApp é a porta de entrada e a identidade e que a voz clonada do Jonatan já existe; a seção 6 foi reescrita e a seção 6.10 lista o que muda no plano 08.

Este documento é um plano. Não implementa código nem SQL. Trechos de TypeScript são contratos ilustrativos.

Referência de funcionamento: um app de mentoria por voz com sessões em tempo real, metas, diário e foco. O The Self Map é **original**: marca, visual do design system do app, textos e conteúdo próprios. Nada do app de referência é copiado.

## 0. Resumo para decidir em 2 minutos

| Tema | Conclusão |
|---|---|
| Onde mora o código | **Mesmo repositório.** A web continua na raiz; entram `apps/mobile` (Expo) e `packages/shared` (crise, contratos Zod, tokens). Plano B: repositório separado, se o spike do monorepo ou o Lovable atrapalharem. ADR 0016 |
| Voz em tempo real | **ElevenLabs Agents com "Custom LLM" apontando para um endpoint nosso** (compatível com Chat Completions, SSE). STT, turnos, interrupção e TTS ficam com o ElevenLabs; **o texto do Guia sai do nosso servidor** (persona, piso, Mapa, memória, crise, `ai_usage`, Opus 5.5). Plano B: LiveKit Agents consumindo o mesmo endpoint. ADR 0017 |
| Custo da voz | ~US$ 0,14 por minuto (US$ 0,08 do ElevenLabs + ~US$ 0,06 de Claude e resumo). Estimativa; plano B sai ~US$ 0,01 a 0,04 mais barato |
| Latência | Meta: p50 <= 2,0 s e p90 <= 3,5 s entre o fim da fala e o início do áudio. O gargalo é o Opus 5.5; pode exigir modelo mais rápido só na voz (D-V3). **Medir no A0 antes de prometer** |
| Entrada e conta | **Link pessoal enviado pelo agente no WhatsApp** (uso único, 15 min, token no fragmento, consumo por POST); a posse do número é a prova. Sessão padrão do Supabase criada no servidor (usuário com e-mail sintético + `generateLink`), um só cadastro com o WhatsApp e o CRM. Sem Resend e sem código por e-mail. Se o app não estiver instalado, a **web faz a mesma jornada** (e é o caminho até as contas das lojas existirem). ADR 0018 |
| Chamadas à API | Bearer do Supabase + `X-Device-Id` + `X-App-Version`; nenhuma chave de provedor no app |
| Voz do Jonatan | Tratada como existente. **Confirmar com ele a plataforma e o `voice_id`**: o plano 08 (ADR 0014) registrou o clone no Higgsfield, que não migra; o agente em tempo real precisa de um `voice_id` do ElevenLabs |
| Estilo | Tokens do web em `packages/shared`; `StyleSheet` com tokens (NativeWind v5 ainda é release candidate; o v4 é o estável) |
| Testar antes das contas | **Web primeiro** (mesma jornada e voz em `/mentor`). Nativo: iPhone: build local pelo Xcode com Apple ID gratuito (assinatura de 7 dias); Android: APK de desenvolvimento pelo EAS gratuito. **Expo Go não serve para a voz** (módulos nativos de WebRTC) |
| Contas | Apple US$ 99 por ano; Google US$ 25 uma vez; EAS grátis no início. **Risco real:** a Apple pede entidade jurídica para apps de saúde (5.1.1(ix)) e o Google exige 12 testadores por 14 dias em conta pessoal nova. Começar o cadastro já |
| Pegadinha das lojas | Entrar só pelo WhatsApp não passa na revisão: o revisor não tem esse fluxo. Precisa de uma conta de revisão, restrita e sem dado real (seção 9.4) |
| Ordem | A0 (spikes) e A1 (monorepo) andam já, em paralelo a M4 (agora o link do WhatsApp) e M5 do plano 08. O backend de voz (A5) espera M2, M3 e M4. A voz na web (A6b) entra logo depois de A5 e vira o caminho até as contas das lojas. M7 e M8 ficam atrás |
| Bloqueio | Voz, memória e transcrição são dado sensível (LGPD art. 11) e adicionam o ElevenLabs como operador. Nada de cliente real antes da validação jurídica |

## 1. Contexto, invariantes e novas regras do app

As invariantes I1 a I7 do plano 08 valem integralmente (piso intocado, teste intocado, identidade visual, rascunho antes de publicar, tarefa só por clique, equipe só vê agregados, passagem para a equipe só por envio do usuário). O app acrescenta:

| # | Invariante do app | Como é protegida |
|---|---|---|
| A-I1 | Nenhuma chave de provedor (Anthropic, ElevenLabs, OpenAI, service role) no app | O app só conhece `EXPO_PUBLIC_SUPABASE_URL`, a chave publicável e a URL da nossa API. Teste de CI procura segredos no bundle |
| A-I2 | Todo texto do Guia, em voz ou texto, é gerado pelo nosso servidor | Endpoint de cérebro único (ADR 0017); o prompt guardado no ElevenLabs é um stub ignorado |
| A-I3 | O servidor é a autoridade de segurança; o app só espelha | `detectCrisisSignals` roda no servidor antes do modelo; o app usa a mesma função (pacote compartilhado) só para exibir o card sem esperar a rede |
| A-I4 | Voz sintética é sempre revelada | Consentimento próprio, fala de abertura do agente, selo na tela, resposta "não sou o Jonatan" |
| A-I5 | A equipe não lê conteúdo de conversa | Cifra na aplicação (ADR 0013), `ai_usage` sem `user_id`, retenção mínima no ElevenLabs, denúncia só com o trecho que a pessoa escolhe enviar |
| A-I6 | Contrato com app antigo tem prazo de validade | `X-App-Version`, `MIN_SUPPORTED_APP_VERSION`, resposta `426` (ADR 0016) |
| A-I7 | Link de entrada é pessoal, de uso único e vida curta; abrir a página nunca o consome; todo acesso novo avisa o dono no WhatsApp | Seção 6.3; testes de uso duplo, expiração, revogação e pré-visualização |

Dependência de ambiente: a produção publica da `main` e o Supabase é o plano gratuito de um projeto só. O app usa o **mesmo** projeto (sem vaga para outro); staging e produção seguem as variáveis atuais.

## 2. Fontes e o que NÃO foi verificado

| Fonte | O que confirma |
|---|---|
| Código do worktree e docs 07, 08, ADRs 0010 a 0015 | Estado do agente, memória, crise (`crisis.ts` é função pura, sem imports), modelos (`claude-opus-5-5`), plano de entregas M0 a M10 |
| ElevenLabs, docs "Custom LLM" | Aceita servidor com `/v1/chat/completions` ou `/v1/responses`, resposta em SSE, `system` do agente enviado como mensagem, `user_id` e `elevenlabs_extra_body` opcionais, dica de "buffer words", não funciona com modelos Realtime, o servidor precisa ser público |
| ElevenLabs, página de preço dos agentes | US$ 0,08 por minuto (incluído ou excedente), pico acima da concorrência a US$ 0,16; Free 15 min, Starter US$ 6 (75 min), Creator US$ 22 (275), Pro US$ 99 (1 238), Scale US$ 299 (3 738), Business US$ 990 (12 375); LLM cobrado à parte; BAA só no Enterprise |
| ElevenLabs, fluxo de conversa | `turn_eagerness` (eager, normal, patient), `soft_timeout_config` (fala um filler se o LLM demorar), `max_duration_seconds` (padrão 600, de 60 a 7 200), interrupções configuráveis na aba Advanced |
| ElevenLabs, retenção | Padrão de 2 anos para transcrição e áudio, configurável por dias, `-1` ilimitado, `0` exclusão agendada; Zero Retention Mode só para clientes Enterprise selecionados |
| ElevenLabs, pacotes JS (Context7/DeepWiki) | `@elevenlabs/react-native` só funciona com development build (peer deps `@livekit/react-native`, `@livekit/react-native-webrtc`, `livekit-client`), conecta só por WebRTC, `startSession` aceita `conversationToken`, `dynamicVariables`, `customLlmExtraBody`, `userId`, `overrides` |
| LiveKit, página de preço | Build US$ 0 (1 000 min de agente, 5 000 min WebRTC, 5 sessões simultâneas, 1 implantação), Ship US$ 50 (5 000 min de agente, US$ 0,01 por minuto excedente), implantação de agente hospedada incluída; Deepgram Nova-3 multilíngue US$ 0,0058 por minuto |
| ElevenLabs API pricing (fontes de busca) | Flash/Turbo US$ 0,05 e Multilingual/v3 US$ 0,10 por 1 000 caracteres; Scribe v3 US$ 0,20 por hora |
| Expo | SDK 58 com React Native 0.88 (changelog de 15/10/2026), Arquitetura Nova obrigatória desde o SDK 55; EAS: Free (15 builds Android e 15 iOS, baixa prioridade), Starter US$ 19 por mês, Production US$ 199 por mês, EAS Submit em todos |
| NativeWind | v5 é pré-lançamento (rc), v4 é o estável; sem confirmação de v4 no SDK 58 |
| Supabase (docs oficiais) | Cliente React Native com `detectSessionInUrl: false`, `AppState` para `startAutoRefresh`/`stopAutoRefresh`; `SecureStore` limita valores a ~2 KB, por isso a sessão vai cifrada em `AsyncStorage` com a chave em `SecureStore` |
| Apple (App Review Guidelines) | 1.2 inclui "AI content creation apps" (filtro, denúncia, contato), 1.4.1, 4.8, 5.1.1(v) exclusão de conta no app, 5.1.1(ix) saúde por entidade jurídica, 5.1.2(i) consentimento explícito para IA de terceiros (desde 13/11/2025), 2.1(a) conta de demonstração |
| Google Play | Declaração de apps de saúde, Data safety, exclusão de conta dentro do app **e** por link externo; conta pessoal criada após 13/11/2023 exige teste fechado com 12 testadores por 14 dias |

**Não verificado** (viram spike A0 ou ficam como "a confirmar"):

| Item | Por quê |
|---|---|
| Como o ElevenLabs autentica o nosso endpoint (cabeçalho do segredo) e se `customLlmExtraBody` chega no corpo | A página do Custom LLM só descreve `elevenlabs_extra_body` e o segredo da OpenAI; o SDK expõe `customLlmExtraBody`. Plano B de identificação: variável dinâmica no stub do prompt |
| Se transcrição e áudio com retenção `0` somem de fato e se algum membro do workspace consegue ver | A página de retenção não diz; modo zero é Enterprise |
| Latência real com o Opus 5.5 em pt-BR, e qual modelo de voz o agente oferece (a página só cita Flash v2 e Eleven v3 Conversational; `eleven_v4` do ADR 0014 pode não estar disponível em tempo real) | Medir |
| Compatibilidade de `@elevenlabs/react-native` e LiveKit com RN 0.88 (SDK 58) | Se falhar, fixar o SDK 57 |
| Metro com pnpm em instalação isolada, duas versões de React, Vercel e Lovable com o workspace | Spike A0-g |
| `useChat` do AI SDK 7 no Expo com `expo/fetch` | Spike A0-h |
| Vercel Functions: duração, região do projeto e se `pdx1` ou `sfo1` está disponível | Spike; o Supabase está em us-west-2 |
| Texto atual da política de conteúdo gerado por IA do Google Play (denúncia dentro do app) | Não aparece nas fontes lidas; tratar como exigência provável |
| Se MEI/ME é aceito como "entidade jurídica" pela Apple e se o Jonatan tem CNPJ | Perguntar ao Jonatan; confirmar no cadastro |
| Preço de lista do ElevenLabs de clonagem e uso comercial por plano | Conferir no plano contratado |
| `auth.admin.generateLink` + `verifyOtp` no servidor com e-mail `.invalid`, cadastro público desligado, e `admin.signOut` revogando refresh tokens | Spike A0-j; é a base da seção 6.4 |
| Se robôs do WhatsApp/Meta buscam a URL do link (pré-visualização) | O desenho (fragmento + POST) é imune; conferir no spike A0-k com um número de teste |
| Se a Apple considera entrar só pelo WhatsApp um "serviço de login de terceiros" (4.8) | Não é SDK de login social; confirmar nas notas de revisão |
| Se a `voice_id` já existe no ElevenLabs ou só no Higgsfield | Perguntar ao Jonatan (D-A14) |

## 3. Onde vive o código (decisão do ADR 0016)

```
/                          Web (como está): src/, supabase/, docs/, .github/
├── apps/
│   └── mobile/            Expo (TypeScript), Expo Router, EAS
│       ├── app/           Rotas (arquivos): (auth), (tabs), voz/[id]
│       └── src/
│           ├── features/  voice, chat, auth, consent, memory, map, settings
│           ├── api/       cliente da nossa API (fetch + Zod do shared)
│           ├── theme/     tokens → StyleSheet
│           └── lib/       supabase.ts (Auth), secure-storage.ts, version.ts
└── packages/
    └── shared/            @the-self-map/shared
        └── src/{contracts, safety, map, tokens}
```

| Pergunta | Resposta |
|---|---|
| Por que mesmo repositório | O pacote de segurança é único (crise e textos do card 188/192), um PR muda servidor, contrato e app, e a web não muda de lugar. Detalhes e plano B no ADR 0016 |
| E a Vercel e o Lovable | A raiz segue como projeto da Vercel com instalação filtrada e "Ignored Build Step" para mudanças só no app. O Lovable é o risco: ele pode regerar `package.json` ou lockfile. **Perguntar ao Jonatan se o Lovable ainda edita o repositório** (D-A3) antes de A1 |
| O que sai da web para o pacote | `crisis.ts` (e testes), os textos do card, os contratos Zod de `/api/mentor/*` e `/api/voice/*`, tokens. A web passa a importar de `@the-self-map/shared`; a regra "sem imports cruzados" entre features não muda |
| Mudar `tsconfig`, ESLint e Prettier | Necessário (alias e ignore). O ambiente bloqueia a edição desses arquivos: **pedir autorização explícita ao Jonatan** em A1 |
| CI | Jobs por caminho: web (como hoje), shared (testes), mobile (typecheck, lint, testes). O app é compilado pelo EAS, não pela CI da Vercel |
| Contrato com apps instalados | `X-App-Version` em toda chamada; `MIN_SUPPORTED_APP_VERSION`; `426` mostra "Atualize o app". Mudança de contrato é aditiva dentro das versões suportadas |

## 4. Voz em tempo real

### 4.1 O que a voz precisa fazer

| Requisito | Detalhe |
|---|---|
| Conversa como ligação | Fala natural, a pessoa pode interromper, silêncio tratado sem cortar quem pensa devagar |
| Cérebro nosso | Cada turno passa pelo nosso servidor: persona versionada, piso, Mapa, memória, modo pós-crise, card 188/192, `ai_usage`, Opus 5.5 |
| Voz do Jonatan | Clone no ElevenLabs (ainda não existe; ADR 0014) |
| Crise antes da resposta | O texto transcrito é checado antes de o modelo falar |
| Privacidade | A equipe não lê a conversa; só o servidor e a pessoa decifram |
| Chaves | Nunca no app; token de sessão curto emitido pelo nosso servidor |

### 4.2 Opções comparadas

| Opção | Como funciona | Cérebro nosso? | Voz do Jonatan | Onde roda o tempo real | Esforço | Custo por minuto (voz, sem o nosso LLM) | Veredito |
|---|---|---|---|---|---|---|---|
| **A. ElevenLabs Agents + Custom LLM** | App conecta por WebRTC ao ElevenLabs; o ElevenLabs transcreve, detecta turno, chama o NOSSO endpoint a cada turno e fala a resposta | Sim: o endpoint monta tudo; o prompt do agente é um stub | Sim, nativa | No ElevenLabs. Nosso servidor só atende requisições curtas (SSE por turno), como o `/api/chat` | Baixo: endpoint, emissão de token, tela | ~US$ 0,08 (plano com minutos incluídos) | **Recomendada para o MVP** |
| **B. LiveKit Agents** (STT streaming + nosso endpoint + ElevenLabs TTS) | Worker de agente (Node ou Python) entra na sala; Deepgram transcreve; LLM é o nosso endpoint; TTS com a voz clonada | Sim | Sim, pelo plugin do ElevenLabs | Worker hospedado no LiveKit Cloud (implantação de agente incluída nos planos Build e Ship) | Médio a alto: escrever, implantar, observar o worker, ajustar turno | ~US$ 0,05 a 0,08 (LiveKit US$ 0,01, Deepgram ~US$ 0,006, TTS ~US$ 0,03 a 0,06) | **Plano B** (critérios na 4.6) |
| **C. Pipecat** | Igual ao B, em Python, com transporte Daily ou outro | Sim | Sim | Pipecat Cloud, Fly.io, Render ou Railway (processo de longa duração; **a Vercel não serve**; a Vercel Daemons existe, mas não avaliei a maturidade) | Médio a alto | Parecido com B | Sem vantagem sobre o B para quem já usa Node/TS; descartada |
| **D. OpenAI Realtime** (e Gemini Live) | Modelo fala direto (áudio para áudio) | **Não**: o modelo responde sem passar pelo nosso texto | **Não** | Provedor | Baixo | Não avaliado | **Descartada**: quebra A-I2 e A-I3 e não tem a voz |
| **E. Pipeline próprio em WebSocket na nossa API** | Servidor recebe áudio, transcreve, chama Claude, sintetiza e devolve | Sim | Sim | Processo longo fora da Vercel | Alto (turno, interrupção, jitter, AEC) | - | **Descartada**: reimplementa o que A e B entregam prontos |

Por que A ganha agora: o tempo real é do fornecedor, então a restrição "Vercel não segura WebSocket longo" **desaparece** (o nosso endpoint é uma requisição por turno). A diferença de preço contra B é de centavos por minuto no volume do MVP (seção 12), e o custo de engenharia de um worker é maior que isso por muito tempo.

### 4.3 Arquitetura da opção A

```mermaid
flowchart LR
  subgraph App["App Expo (iPhone/Android)"]
    UI[Tela da sessão de voz]
    SDK["@elevenlabs/react-native<br/>WebRTC"]
    SHD["@the-self-map/shared<br/>detectCrisisSignals"]
  end

  subgraph EL["ElevenLabs Agents"]
    TURN[STT + turnos + barge-in]
    TTS[TTS com a voz do Jonatan]
  end

  subgraph Nosso["Nosso servidor (TanStack Start na Vercel, região perto do Supabase)"]
    SES["POST /api/voice/sessions<br/>JWT do usuário"]
    LLM["POST /api/voice/llm/v1/chat/completions<br/>SSE (cérebro)"]
    HOOK["POST /api/voice/webhook<br/>fim da chamada"]
    CORE["agent: buildInstructions + piso + crise<br/>+ PersonContextProvider (mentor)"]
  end

  subgraph Dados["Supabase (plano gratuito, us-west-2)"]
    AUTH[(Auth)]
    VS[(voice_sessions<br/>hash do token)]
    CONV[(ai_conversations app<br/>parts_enc)]
    MEM[(mentor_* cifrado)]
    USE[(ai_usage, mentor_usage_daily,<br/>ai_safety_counters)]
  end

  ANT[Anthropic<br/>claude-opus-5-5]

  UI --> SES
  SES --> AUTH
  SES --> VS
  SES -->|conversationToken| UI
  UI --> SDK
  SDK <-->|áudio| TURN
  TURN -->|fala transcrita + token| LLM
  LLM --> VS
  LLM --> CORE
  CORE --> MEM
  CORE --> ANT
  LLM --> CONV
  LLM --> USE
  LLM -->|texto em SSE| TTS
  TTS -->|áudio| SDK
  TURN -->|post-call| HOOK
  HOOK --> USE
  SDK --> SHD
  SHD --> UI
```

### 4.4 Um turno de voz

```mermaid
sequenceDiagram
  participant P as Pessoa
  participant A as App
  participant S as /api/voice/sessions
  participant E as ElevenLabs Agents
  participant L as /api/voice/llm (nosso)
  participant C as crisis + contexto
  participant M as Claude Opus 5.5
  participant D as Supabase

  A->>S: JWT, consentimento de voz ativo?
  S->>D: cria voice_sessions (hash do token opaco, TTL)
  S-->>A: conversationToken + customLlmExtraBody{token}
  A->>E: startSession (WebRTC)
  E-->>P: "Aqui é o Guia The Self, uma IA com a voz do Jonatan..."
  P->>E: fala (pode interromper a qualquer momento)
  E->>L: messages + segredo do agente + token da sessão
  L->>D: valida token (hash, TTL, status), limites do dia
  L->>C: detectCrisisSignals(fala atual + anterior)
  alt sinais de crise
    C-->>L: texto fixo de voz (sem modelo)
    L->>D: safety_flagged_at, contador anônimo
    L-->>E: SSE com o texto fixo
  else normal
    L->>C: Mapa, perfil, compromissos, resumos (se memória ligada)
    L->>M: instruções (persona ativa + piso + blocos + voz) + histórico do banco
    M-->>L: tokens
    L-->>E: SSE (buffer word "Hum..." + frases limpas, sem markdown)
  end
  E-->>P: áudio com a voz do Jonatan
  L->>D: grava fala e resposta cifradas; ai_usage sem user_id
  A->>A: detectCrisisSignals local na legenda → card 188/192 fixo
```

### 4.5 Requisitos e como cada um é atendido

| Tema | Desenho |
|---|---|
| **Latência alvo** | Do fim da fala ao início do áudio: p50 <= 2,0 s, p90 <= 3,5 s (estimativa a validar). Orçamento: rede e turno ~0,4 a 0,9 s; autenticação e contexto no banco ~0,1 a 0,3 s; primeiro token do Opus ~0,8 a 1,8 s; fechar a primeira frase ~0,3 a 0,6 s; TTS ~0,1 a 0,4 s. Soma de 1,7 a 4,0 s: **o gargalo é o modelo** |
| Reduzir a latência | `AI_TEXT_EFFORT=low`; cache de prompt (bloco estável); consultas ao banco em paralelo; função na região do Supabase (**não** em São Paulo: cada ida ao banco custaria ~170 ms); "buffer word" ("Hum...") só quando não é crise; `soft_timeout_config` (~3 s) com um filler curto; sem ferramentas na v1; histórico curto (últimas 12 trocas + resumo). Se o Opus não fechar a meta, opção D-V3: modelo mais rápido só na voz |
| **Interrupção (barge-in)** | Do ElevenLabs (configuração de interrupções e `interruption_ignore_terms` para "uhum", "tá"). O servidor trata a fala nova como o turno seguinte; o histórico do banco guarda o que foi gerado e marca a resposta como interrompida quando o próximo `messages` vier truncado |
| **Detecção de crise em fala** | Servidor: `detectCrisisSignals` sobre a fala atual e a anterior unidas (a transcrição quebra frases) **antes** do modelo; saída com `mentionsCrisisResources`. Cliente: a mesma função sobre a legenda para mostrar o card sem esperar. Texto falado fixo e curto (novo, sem tocar no `SAFETY_FLOOR` nem no `CRISIS_RESPONSE`; **a aprovar pelo Jonatan e pela Samira**): "Sinto muito que você esteja passando por isso. Você não precisa enfrentar isso sozinho(a). Ligue agora para o CVV, no um, oito, oito: é gratuito e funciona o dia todo. Se houver risco imediato, ligue para o SAMU, no um, nove, dois." (números por extenso para o TTS não errar). **Limite conhecido:** regex depende da transcrição; um erro de STT em frase de risco passa. Mitigação: o piso do prompt segue ativo e há teste com 20 frases de risco faladas, com sotaques (A0-f). O ElevenLabs não permite interromper o agente em um turno específico; se a pessoa interromper a fala de crise, o card continua na tela |
| **Modo pós-crise** | `safety_flagged_at` na sessão e na conversa; enquanto marcado entra o bloco `afterCrisis` (acolher, não retomar Eneagrama nem tarefa, reforçar 188/192) e a ligação oferece "Encerrar e ver contatos de apoio" |
| **Segurança de chaves e tokens** | Chave do ElevenLabs e da Anthropic só no servidor. O app recebe o `conversationToken` (curto) e o token opaco de sessão (32 bytes, só o hash no banco, vale a duração máxima + 60 s, uma sessão). O ElevenLabs se autentica no nosso endpoint com um segredo do agente; sem token válido, 401. Limite por sessão e por IP; uma ligação por pessoa; teto diário de minutos; disjuntor global |
| **Identidade por requisição** | Preferência: `customLlmExtraBody`. Alternativa: variável dinâmica no stub do prompt do agente (chega na mensagem `system`). Spike A0-b decide |
| **Transcrição e privacidade** | O banco guarda fala e resposta cifradas (`parts_enc`, ADR 0013) em `ai_conversations('app')`, com `ai_usage` sem `user_id`. No ElevenLabs: retenção de áudio e transcrição no mínimo (`0` ou 1 dia, a verificar no A0-c), acesso ao workspace só do Jonatan, sem integrações que mudem o modo. **Quem acessa o painel do ElevenLabs lê conversas se a retenção não apagar**: isso contradiz "equipe não lê"; é o principal critério de saída para o plano B |
| **Consentimento** | Antes da primeira ligação, tela própria e separada: "O áudio da sua voz é transcrito pelo ElevenLabs e o texto é processado pela Anthropic nos Estados Unidos" (Apple 5.1.2(i)); `consents('mentor_voice')` append-only e versionado; diferente do consentimento da memória. Sem pré-seleção |
| **Voz sintética** | Fala de abertura fixa: "Oi, aqui é o Guia The Self. Sou uma inteligência artificial e falo com a voz do Jonatan, mas não sou ele." Selo permanente na tela e persona dizendo "não sou o Jonatan" (bloco VOZ E TRANSPARÊNCIA do plano 08). Contrato de licença de voz do Jonatan com a empresa (jurídico) |
| **Texto de voz** | Bloco `voice` em `contextBlocks`: respostas curtas (1 a 3 frases), sem markdown, lista, URL ou emoji; `toSpokenStream` é a rede de segurança que remove o que escapar |
| **Ferramentas** | Nenhuma na v1 (`proposeCommitment` e `searchKnowledge` ficam no chat de texto) |
| **Quedas** | Conexão perdida: o app oferece "voltar por texto" com a mesma conversa; webhook do fim da chamada e um cron fecham sessões órfãs |
| **Modelo de voz do agente** | Flash v2/v2.5 ou Eleven v3 Conversational (opções citadas na documentação). `eleven_v4` do ADR 0014 segue para áudios gerados; qual voz em tempo real soa melhor é decisão do A0 |

### 4.6 Critérios de saída da opção A para o plano B (LiveKit)

Trocar se, no A0, qualquer um ocorrer: p50 acima de 2,5 s mesmo com modelo mais rápido; o ElevenLabs não conseguir apagar áudio e transcrição ou limitar o acesso; não conseguir identificar o usuário por requisição de forma segura; interrupção ruim com alto-falante do iPhone; STT ruim em pt-BR para fala emotiva. A troca mexe em `POST /api/voice/sessions` (emite token LiveKit em vez do ElevenLabs), no wrapper do SDK no app e na implantação de um worker pequeno; o endpoint de cérebro, o banco e as telas ficam.

## 5. Contratos

### 5.1 Rotas (TanStack Start, `src/routes/api/...`, no mesmo padrão do `/api/chat`)

| Rota | Auth | Função | Entrega |
|---|---|---|---|
| `GET /a` (página) | Pública | Lê o fragmento e mostra "Entrar"; nunca consome o token | M4 |
| `POST /api/app/link/exchange` | Token no corpo, limite por IP | Consome o link (atômico) e devolve sessão, ou desafio de e-mail, ou erro 410 | M4 |
| `POST /api/app/link/confirm` | Desafio de 5 min | Confere o e-mail cadastrado em aparelho novo | M4 |
| `POST /api/app/onboarding` | JWT | Nome, e-mail (não verificado) e consentimento 1 | M4 |
| `POST /api/app/handoff` | JWT | Link de web de 2 min para o app abrir o teste no navegador | A7 |
| Ferramenta `sendAppLink` e `isAppLinkRequest` (WhatsApp) | Servidor | Gera o token e envia a mensagem; trata "SAIR DO APP" | M4 |
| `GET /api/mentor/me` | JWT | Consentimentos, estado da memória, resumo do Mapa, versão mínima do app | M4 |
| `POST /api/mentor/consents` | JWT | Grava consentimento (termos, IA e provedores, voz, memória) | M4 |
| `POST /api/mentor/chat` | JWT | Chat de texto em streaming (AI SDK) | M4 |
| `GET /api/mentor/conversations`, `GET .../:id` | JWT | Histórico decifrado | A7 |
| `*/api/mentor/memory*` | JWT | Ver, editar, apagar, pausar, exportar | M5 |
| `POST /api/voice/sessions` | JWT | Cria a sessão de voz e devolve o `conversationToken` | A5 |
| `POST /api/voice/llm/v1/chat/completions` | Segredo do agente + token opaco | Cérebro em SSE | A5 |
| `POST /api/voice/sessions/:id/end` | JWT | Encerra, dispara `mentor/conversation.idle` | A5 |
| `POST /api/voice/webhook` | Assinatura HMAC do ElevenLabs | Duração real, fechamento de sessão | A5 |
| `POST /api/mentor/reports` | JWT | Denúncia de resposta, só com o trecho escolhido | A9 |
| `DELETE /api/mentor/account` | JWT recente | Exclusão de conta e de todos os dados | A9 |

A autorização do membro (`authorizeMember`) aceita `Authorization: Bearer` (app) **ou** cookie (web `/mentor`), verifica o JWT com o Supabase, confere `X-Device-Id` em `app_devices` (não revogado, ativo nos últimos 90 dias) e entrega o `contact_id`. O `authorizeRequest(["admin","collaborator"])` atual segue só para a equipe.

### 5.2 Contratos principais (em `@the-self-map/shared`)

```ts
// POST /api/voice/sessions → resposta
type VoiceSessionResponse = {
  sessionId: string;
  conversationToken: string;          // WebRTC, do ElevenLabs, vida curta
  customLlmExtraBody: { vs: string }; // token opaco; só o hash fica no banco
  overrides: { firstMessage: string; language: "pt" };
  maxSeconds: number;
};
// erros: 401, 403 (sem consentimento de voz), 409 (já há sessão), 426 (app antigo), 429 (limite diário)

// Porta (lado servidor, em features/mentor): o cérebro de voz não conhece o provedor
type VoiceBrainPort = {
  reply(input: { sessionToken: string; lastUserText: string }): AsyncIterable<string>;
};
```

## 6. Entrada e autenticação (revisado em 2026-12-16: link pessoal do WhatsApp, ADR 0018)

Decisão do dono: sem Resend no início; **o WhatsApp é a porta de entrada e a identidade**. A pessoa já conversa com o agente; o agente manda o link do app; como a mensagem veio daquele número, a **posse do telefone já está comprovada**. Não há senha nem código por e-mail. Isto **substitui** os itens de login do ADR 0012 e do plano 08 (lista na seção 6.10).

### 6.1 Resumo

| Item | Decisão |
|---|---|
| Prova de identidade | Posse do número de WhatsApp (a mensagem chegou dele) |
| Quem gera o link | Só o servidor, quando o agente decide mandar (ferramenta `sendAppLink`) ou quando a pessoa pede ("me manda o link", reconhecido por função determinística `isAppLinkRequest`, como o `isHumanRequest` do plano 08) |
| Forma do link | `https://<domínio>/a#t=<token>`: o token vai no **fragmento** (não aparece em log de servidor nem é lido por robôs de pré-visualização) |
| Token | 32 bytes aleatórios; só o hash no banco; **uso único**, vida de **15 minutos**, ligado a `whatsapp_contacts`; um novo link revoga o anterior |
| Consumo | **Só por POST** a `/api/app/link/exchange`. Abrir a página (GET) nunca consome o token |
| Sessão | Sessão **padrão do Supabase Auth** (JWT de 1 h + refresh token rotativo), criada pelo servidor (6.4) |
| Dispositivo | `deviceId` aleatório guardado no Keychain/Keystore; tabela `app_devices`; novo aparelho gera aviso no WhatsApp |
| Se não houver o app | A mesma experiência na web (`/mentor`); botões das lojas quando as contas existirem |
| Re-entrada | Sessão longa no aparelho; se perder, "me manda o link" no WhatsApp |
| Cadastro | Um só: `crm_contacts` + `whatsapp_contacts` + usuário Supabase da mesma pessoa; nome (do perfil do WhatsApp, editável), e-mail (digitado, **não verificado**) e telefone (travado) |

### 6.2 Fluxo

```mermaid
sequenceDiagram
  participant P as Pessoa
  participant W as WhatsApp (agente)
  participant S as Servidor
  participant D as Supabase
  participant A as App ou web (/a)

  P->>W: conversa (ou pede "me manda o link")
  W->>S: reply job decide enviar o link
  S->>D: cria app_entry_tokens (hash, 15 min, whatsapp_contact_id), revoga anteriores
  S-->>P: mensagem com https://dominio/a#t=TOKEN
  P->>A: toca no link (universal link abre o app; senão abre a web)
  Note over A: GET /a não consome nada. O fragmento só é lido pelo app ou pelo JavaScript da página
  A->>S: POST /api/app/link/exchange {token, deviceId, plataforma, versão}
  S->>D: update ... set consumed_at where hash, não usado, não expirado, não revogado (atômico)
  alt token inválido, usado ou expirado
    S-->>A: 410 "Peça outro link ao Guia no WhatsApp"
  else primeira vez nesta pessoa
    S->>D: garante usuário Supabase ligado ao contato; sessão
    S-->>A: sessão + needsOnboarding + prefill (nome, telefone mascarado)
    A->>S: POST /api/app/onboarding (nome, e-mail, consentimentos)
  else aparelho novo e já há e-mail no cadastro
    S-->>A: desafio curto (5 min)
    A->>S: POST /api/app/link/confirm (digitar o e-mail cadastrado)
    S-->>A: sessão
  else aparelho conhecido
    S-->>A: sessão
  end
  S-->>P: WhatsApp: "Entrada no app em iPhone, 14:32. Não foi você? Responda SAIR DO APP"
```

### 6.3 Segurança do link e do acesso

| Ameaça | Mitigação |
|---|---|
| Robôs de pré-visualização do WhatsApp ou de outro app "queimam" o token | Token no fragmento (não vai ao servidor) e consumo só por POST disparado por toque no botão "Entrar" |
| Link reutilizado | Atualização atômica `consumed_at is null`; segunda tentativa recebe 410 |
| Link vencido ou antigo | Vida de 15 min; novo link revoga os anteriores; no máximo 1 ativo por contato |
| Força bruta no token | 256 bits de entropia; limite por IP no `exchange`; resposta idêntica para inexistente, usado e expirado |
| Abuso do pedido de link | Limite de 3 links por hora e 10 por dia por contato; só responde no próprio chat do número; disjuntor global; nunca confirma a terceiros se um número "tem conta" |
| **Link encaminhado para outra pessoa** (risco principal) | (a) vida curta e uso único; (b) todo acesso novo avisa **no WhatsApp do dono** com "Responda SAIR DO APP", que revoga todas as sessões e links; (c) aparelho novo para quem já tem e-mail cadastrado exige digitar esse e-mail (fator de conhecimento, sem enviar nada); (d) ações sensíveis (exportar, apagar conta, trocar e-mail) pedem **link novo** (reautenticação pelo WhatsApp). Risco residual aceito: quem recebe o link encaminhado antes do dono e antes de haver e-mail cadastrado entra como ele até o dono responder o aviso; por isso o aviso é imediato |
| **Número reciclado** (outra pessoa herda o número) | Quem escreve do número pode pedir um link para um contato antigo. Mitigação: (c) acima; contato sem atividade há mais de 90 dias passa por confirmação de e-mail cadastrado e o agente não revela conteúdo no WhatsApp; memória cifrada só abre no app depois da confirmação. Registrado como risco; jurídico e segurança avaliam |
| Token de sessão roubado do aparelho | Armazenamento cifrado (6.9); `authorizeMember` exige `X-Device-Id` conhecido e não revogado; inatividade acima de 90 dias derruba o acesso. Não é vínculo de hardware: App Attest e Play Integrity ficam como evolução |
| Roubo do telefone com WhatsApp aberto | Fora do nosso controle; "SAIR DO APP" e ações sensíveis com link novo reduzem o dano; o jurídico decide se há aviso nos termos |
| Queda do WhatsApp ou da Meta | O app com sessão ativa continua funcionando; entrar de novo depende do WhatsApp (dependência assumida e registrada no risco R16) |
| Revisão da Apple e do Google sem WhatsApp | Conta de revisão (9.4) |

### 6.4 Como criar a sessão: opções avaliadas

O problema: a pessoa não tem e-mail no momento do link (só o telefone), e o `sync_user_contact` do plano 08 vincula contato por **e-mail confirmado**; vincular por e-mail digitado e não verificado permitiria a A se passar por B.

| Opção | Como | Segurança e manutenção | Veredito |
|---|---|---|---|
| **A. Usuário Supabase com e-mail sintético + `auth.admin.generateLink` + verificação no servidor** | Cria `auth.users` com e-mail reservado `c-<contact_id>@entrar.invalid` (TLD reservado, nunca recebe e-mail), `app_metadata.contact_id` e marcador de origem; gera o link mágico internamente (sem enviar e-mail), troca o `hashed_token` por sessão com `verifyOtp` **no servidor** e entrega access e refresh ao app | Sessão **padrão** (refresh rotativo, `auth.uid()`, RLS, `admin.signOut`) sem segredo de assinatura nosso; nenhuma chave de JWT no código | **Recomendada** |
| B. JWT próprio assinado com a chave do projeto | Servidor emite JWT `authenticated` | Sem refresh nem revogação nativa; exige guardar a chave de assinatura no servidor; cada correção de sessão é nossa; risco maior | Descartada |
| C. Usuário só com telefone (`createUser({ phone, phone_confirm: true })`) | Identidade Supabase por telefone | Não há `generateLink` para telefone; criar sessão exigiria SMS do Supabase (provedor pago) ou a opção B | Descartada |

Ajustes e spikes que a A exige:

| Item | Detalhe |
|---|---|
| Trigger de contato | `sync_user_contact` (disparado ao confirmar o e-mail) **não** pode criar contato novo nem vincular por e-mail para esses usuários. Ajuste da `data-engineer`: se `raw_app_meta_data.contact_id` existe, vincula `crm_contacts.user_id` a esse contato e sai |
| E-mail real | Fica em `crm_contacts.email` como **dado de contato não verificado**; não participa de vínculo nem de login |
| Spike A0-j | Confirmar que `generateLink` + `verifyOtp` por `token_hash` no servidor devolve sessão válida com cadastro público desligado, que `.invalid` é aceito e que `admin.signOut` revoga os refresh tokens |
| Plano B da A | Se o spike falhar, opção B com chave de assinatura em cofre e refresh próprio (mais código) |

### 6.5 Universal link, app link e plano B web

| Item | Decisão |
|---|---|
| Domínio do link | Domínio de produção do site (decidir se é o apex ou um subdomínio, D-A13). O `GET /a` serve uma página que lê o fragmento, mostra o botão "Entrar" e só então faz o POST |
| iOS | Universal link: arquivo `apple-app-site-association` em `public/.well-known/` (rota `/a*`) e entitlement de Associated Domains. **Exige conta paga da Apple**; com Apple ID gratuito não há esse recurso |
| Android | App Link: `assetlinks.json` com a impressão digital do certificado do app (a chave de assinatura do EAS/Play) |
| Antes das contas | Esquema `thesemap://a#t=...` só nos builds de desenvolvimento; a página tem o botão "Abrir no app" que tenta o esquema. **O caminho oficial até existirem as contas é a web** |
| App não instalado | A página faz o `exchange` na própria web (sessão em cookie, `@supabase/ssr`) e abre `/mentor` com a mesma jornada (chat, voz, histórico, memória); mostra os botões das lojas (ocultos até haver contas) |
| Voz na web | O mesmo backend de voz (A5) serve a web com o SDK web do ElevenLabs (WebRTC); entrega **A6b** |
| Web para app depois | Quem começou na web e instala o app pede "me manda o link" de novo (sem transferência de sessão no MVP) |
| Quem baixa o app sem link | Tela "Para entrar, peça o link ao Guia no WhatsApp" com botão `wa.me/<número>?text=Quero entrar no app` |
| O app abre o navegador | Para o Mapa no site (6.7): `POST /api/app/handoff` (JWT) devolve um link de web de 2 minutos |

### 6.6 Cadastro mínimo e contexto que chega com a pessoa

| Campo | Origem | Regra |
|---|---|---|
| Nome | Pré-preenchido do perfil do WhatsApp (`whatsapp_contacts`), editável | Tratado como dado, não como instrução (plano 07) |
| E-mail | Digitado | Validado e normalizado; **não verificado**; opcional se a pessoa recusar (nesse caso não há fator de conhecimento nem canal de e-mail) |
| Telefone | Do WhatsApp | Travado, exibido mascarado |

O app chega com o contexto: nome, tipo e Mapa se existirem (plano 07 já liga o teste ao contato; **não há mais pergunta "É seu?"**, porque o número comprovado substitui a prova por e-mail). Resumos e memória das conversas do WhatsApp só aparecem **depois** do consentimento de memória (9.1 do plano 08); antes disso o app mostra só nome e Mapa. O backend resolve pessoa única: `whatsapp_contacts.crm_contact_id` → `crm_contacts` → `crm_contacts.user_id`.

### 6.7 Mapa Inicial dentro da jornada

O link pode ter `purpose = 'map'`: leva ao teste; ao terminar, confirma nome e e-mail e o resultado vai para a conta. Como a pessoa já está autenticada pelo número, o teste grava direto em `assessments` pelo `contact_id` (o formulário do plano 07 deixa de ser necessário nesse caminho). No MVP do app o teste roda **na web** (o app abre o navegador com `handoff`); o teste dentro do app é A14.

### 6.8 LGPD e consentimentos no primeiro acesso

| Ordem | Consentimento | Observação |
|---|---|---|
| 1 | Termos, privacidade, IA e provedores nomeados (Anthropic, ElevenLabs), idade mínima | Obrigatório para usar; texto da Apple 5.1.2(i) |
| 2 | Memória: "Lembrar de mim" ou "Conversar sem memória" | Duas escolhas de peso igual, sem pré-seleção (plano 08, 9.1) |
| 3 | Voz (áudio, voz sintética) | Pedido antes da primeira ligação, não antes |
| 4 | Notificações | Só no pós-MVP, quando houver compromisso com data |

`consents` é append-only e por contato: consentimentos já dados no WhatsApp ou no site com a mesma versão são reaproveitados; o que for nova finalidade é pedido de novo. Quem ainda não aceitou o item 1 não vê conteúdo algum.

### 6.9 Armazenamento e chamadas à API no app

| Item | Decisão |
|---|---|
| Cliente Supabase | Só para sessão: `detectSessionInUrl: false`, `autoRefreshToken: true`, `persistSession: true`; o servidor entrega o par de tokens ao app, que chama `supabase.auth.setSession` |
| Armazenamento | "LargeSecureStore": chave AES-256 em `expo-secure-store` (Keychain/Keystore) e sessão cifrada em `AsyncStorage` (o `SecureStore` limita valores a ~2 KB). `AppState` liga e desliga o refresh automático |
| Chamadas à API | `Authorization: Bearer <access_token>`, `X-Device-Id`, `X-App-Version`. `401` → um refresh → volta à tela "peça o link". Dados só pela nossa API (memória cifrada) |
| RLS | Vale para tudo que o servidor lê com o JWT do usuário |
| Sair | "Sair" limpa a sessão e a chave; "Apagar conta" na seção 9 |

### 6.10 O que muda no plano 08

| Onde | Antes | Agora |
|---|---|---|
| ADR 0012, itens 1, 2, 4, 5, 8 e `MENTOR_ALLOWED_EMAILS` | OTP de 6 dígitos por e-mail, SMTP do Resend, `requestLoginCode`, prova de cookie `ts_guide` e "É seu?", `contact_link_codes` gerado no app | Link pessoal do WhatsApp (ADR 0018). Itens 3, 6 e 7 (pessoa = `crm_contacts`, memória só para quem tem conta, rota `/mentor`) continuam |
| Plano 08, seção 5 e M4 | Login por OTP, claim por cookie e por e-mail, "Conectar WhatsApp" | `app_entry_tokens`, `app_devices`, `sendAppLink`, `isAppLinkRequest`, `/api/app/link/exchange`, `/api/app/onboarding`, página `/a`, `SAIR DO APP`; sem SMTP |
| D5 e R11 do plano 08 | Resend e SMTP próprio | Cancelados (nenhum e-mail transacional no início) |
| Seção 13 (acompanhamento) | E-mail primeiro canal | Primeiro canal: WhatsApp (template aprovado fora da janela) e push; e-mail só se o Resend voltar |
| `MENTOR_ALLOWED_EMAILS` (D17) | Lista de e-mails | `MENTOR_ALLOWED_PHONES` (lista de números) |
| M1 (variáveis) | `RESEND_API_KEY` | Removida; entram `APP_LINK_SECRET` se for usado HMAC extra e `APP_ENTRY_DOMAIN` |
| Plano 07 | `claim_guide_session` e `handoff_code` para ligar sessão e WhatsApp | O vínculo site para WhatsApp (código `TS-` do plano 07) continua; só o fim da linha (entrar no app) muda |

### 6.11 Compatibilidade com a jornada de UX

O desenho das telas está com o `ux-designer`. O plano fixa só os **contratos** e os **estados** para ele desenhar em cima:

| Estado ou tela | Quando aparece | Dado que o UX pode usar |
|---|---|---|
| Página `/a` ("Toque para entrar") | Abertura do link, antes de consumir | Nada de dado pessoal na tela; botão "Entrar" |
| "Entrando..." | Durante o `exchange` | Erro 410: "Esse link venceu. Peça outro ao Guia no WhatsApp" + botão `wa.me` |
| Cadastro mínimo | Primeira vez | Nome pré-preenchido, e-mail, telefone travado e mascarado, consentimento 1 |
| Confirmar e-mail | Aparelho novo com e-mail cadastrado | Campo único, 5 tentativas, depois "peça outro link" |
| Sem link | App aberto sem sessão | Explica a entrada pelo WhatsApp e abre o `wa.me` |
| Mapa | Depois do cadastro | Com Mapa: resumo; sem Mapa: botão que abre o teste na web |
| Aviso de entrada nova | Mensagem de WhatsApp (texto, fora do app) | "Responda SAIR DO APP" |

Isto troca as telas S2 a S5 da seção 7 pelos estados acima. As demais (S1 e S6 a S11) não mudam.

## 7. Telas do MVP

Fluxo: link do WhatsApp → entrando → cadastro mínimo e consentimentos → Mapa → início → (voz | texto) → histórico → "O que o Guia lembra" → configurações.

| # | Tela | Conteúdo e regras |
|---|---|---|
| S1 | Boas-vindas | O que é o Guia (autoconhecimento, **não** terapia nem diagnóstico), que é uma IA, link para os termos. Sem promessa clínica |
| S2 a S5 | Entrada | **Substituídas pelos estados da seção 6.11** (página `/a`, "Entrando...", cadastro mínimo com consentimento 1, confirmar e-mail em aparelho novo, "sem link", Mapa). O desenho é do `ux-designer` |
| S6 | Início | Botão principal "Conversar por voz", secundário "Escrever", último resumo, faixa "Memória pausada" quando for o caso, atalho fixo "Preciso de ajuda agora" (188/192) |
| S7 | Sessão de voz | Estados: conectando, **ouvindo** (anel que acompanha o nível do microfone), **pensando**, **falando** (ondas), interrompida. Legenda ao vivo (ligável, ligada por padrão: acessibilidade e fonte do card de crise), mutar, encerrar, "falar por texto", temporizador e limite, selo "Voz criada por IA", dica de fones (eco no alto-falante). **Card 188/192 fixo no topo** quando acionado (local ou pelo servidor), com `tel:188` e `tel:192`, não dispensável no modo pós-crise. Falha de rede: "voltar por texto". Botão de interromper manual só se o SDK expuser (spike) |
| S8 | Chat de texto | Mesmo cérebro, streaming, "Digitando...", aviso de IA, card de segurança, "Falar com a equipe" (`wa.me`/`mailto`, nada enviado pelo sistema), "Denunciar resposta" |
| S9 | Histórico | Lista de sessões (voz e texto) com data, duração e resumo; abre a transcrição decifrada; apagar uma sessão |
| S10 | O que o Guia lembra | Plano 08 seção 9.2: Mapa (somente leitura), Perfil, Compromissos, Histórico; ver, editar, apagar item, **apagar tudo**, **pausar**, exportar. Disponível quando M5 existir |
| S11 | Configurações | Resposta em voz (sempre, só se eu falar, nunca), legendas, memória, exportar, **apagar conta**, termos, versão do app, contato/denúncia, 188/192 |

Permissões: microfone só ao tocar em "Conversar por voz" (texto em pt-BR e en); notificações só no pós-MVP. iOS: `UIBackgroundModes: audio` para a ligação seguir com a tela bloqueada. Telefonema recebido encerra a sessão com mensagem. Acessibilidade: rótulos em pt-BR, VoiceOver e TalkBack, legendas, `prefers-reduced-motion` desliga o anel pulsante, alvos de 44 px.

**Design system.** Tokens do web (`src/styles.css`): dourado `oklch(0.72 0.13 85)` e `gold-light`, fundo escuro `oklch(0.14 0 0)`, texto sobre dourado `oklch(0.14 0 0)`, Geist em tudo. React Native não lê `oklch`: o pacote `shared/tokens` converte por script para sRGB (não digitar à mão). Decisão: **`StyleSheet` com tokens e um pequeno conjunto de componentes (Button, Card, Text, Sheet)**, não NativeWind, porque o v5 ainda é release candidate e o v4 não foi confirmado no SDK 58 ("libs consolidadas" vale para libs estáveis). Reavaliar quando o NativeWind v5 sair do rc. Fonte: arquivos Geist (licença aberta) com `expo-font`. Telas com direção do `ux-designer`, a partir dos mocks da landing (`app-screens.tsx`).

## 8. Push, builds e testes antes das contas

### 8.1 Como testar antes das contas

| Alvo | Como | Limites |
|---|---|---|
| UI sem voz (S1 a S6, S9 a S11) | Expo Go ou development build | Expo Go só aceita módulos que ele embute |
| **Voz em tempo real** | **Development build** (módulos nativos do WebRTC; o SDK do ElevenLabs "não é compatível com Expo Go") | Exige build próprio |
| iPhone do Jonatan | `npx expo run:ios --device` pelo Xcode com **Apple ID gratuito** (Personal Team) | Assinatura de 7 dias (refazer toda semana), sem push, sem TestFlight, no máximo 3 apps; serve para A0 a A8 |
| Android | EAS Build (plano Free) gerando APK de desenvolvimento, ou `expo run:android` | Sem conta de Play; instalar por cabo ou link |
| **Web (`/mentor` e `/a`)** | Caminho oficial até as contas das lojas existirem: link do WhatsApp, cadastro, chat e voz no navegador | Sem push; universal link só com app instalado |
| Link universal no iPhone | Exige Associated Domains = conta paga da Apple; com Apple ID gratuito use o esquema `thesemap://` ou a web | - |
| Simulador | Serve para layout e fluxo | Não valida eco, latência nem AEC; medir voz só em aparelho |

### 8.2 Builds e distribuição

| Item | Detalhe |
|---|---|
| EAS Build | Plano Free: até 15 builds Android e 15 iOS por mês, baixa prioridade (fila lenta). Starter (US$ 19 por mês + uso, US$ 45 de crédito) só se a fila atrapalhar |
| EAS Submit | Incluído em todos os planos; envia ao TestFlight e ao Play Console |
| TestFlight | Exige Apple Developer Program. Testadores **internos** (até 100, membros da equipe) não passam por revisão; **externos** exigem revisão do beta |
| Google | Teste interno, depois fechado. Conta pessoal nova precisa de 12 testadores por 14 dias contínuos antes de pedir produção; conta de organização é isenta (fonte secundária, conferir) |
| Pipeline | EAS Workflows ou GitHub Actions chamando `eas build`; segredos do EAS fora do repositório |
| Atualizações | `eas update` só para JS; mudança nativa (SDK, WebRTC) pede build novo |
| Push (pós-MVP, A12) | `expo-notifications` + credenciais APNs (conta Apple) e FCM; texto genérico, nunca o conteúdo da tarefa (plano 08, seção 13); permissão pedida no primeiro compromisso com data; no SDK 58 notificação em primeiro plano aparece por padrão, ajustar o handler |

## 9. Requisitos das lojas (app de saúde mental com IA e voz clonada)

### 9.1 Apple

| Regra | Impacto no MVP |
|---|---|
| 5.1.1(v) Exclusão de conta no app | "Apagar minha conta" em S11, apagando conta e todos os dados (cascata por `contact_id`, destruição da DEK, remoção de áudios). Obrigatório antes de submeter |
| 5.1.2(i) IA de terceiros | Tela de consentimento **explícita** nomeando Anthropic e ElevenLabs e dizendo o que é enviado (S2 e consentimento de voz) |
| 5.1.1(ix) Campos regulados | Saúde deve ser enviada por **entidade jurídica**, não por pessoa física. Posicionar como autoconhecimento e **enrolar como organização** (CNPJ, D-U-N-S; o prazo pode ser de dias a semanas). Confirmar se MEI é aceito (D-A2) |
| 1.4.1 e saúde | Não declarar finalidade médica nem diagnóstica; textos de loja, nome e capturas sem "terapia", "tratamento" ou "diagnóstico"; disclaimers visíveis |
| 1.2 Conteúdo (inclui apps de IA) | Filtro, **denúncia de resposta** dentro do app com resposta em prazo, contato publicado. A denúncia envia só o trecho que a pessoa escolher (A-I5) |
| 5.1.3 Dados de saúde | Sem uso para publicidade ou mineração; o app não rastreia (`NSPrivacyTracking` falso) |
| 2.1(a) Conta de demonstração | Ver 9.4 |
| Rótulos de privacidade (nutrition labels) | Declarar: e-mail (contato), áudio e conteúdo do usuário (transcrições), identificadores, uso/diagnóstico; todos **vinculados ao usuário**, não usados para rastreamento. Revisar se voz e transcrição forem "dados de saúde" |
| Privacy Manifest | Declarar APIs de motivo obrigatório; o Expo gera boa parte, conferir o resultado do `prebuild` |
| Voz clonada | Não há regra específica no trecho lido; o consentimento do Jonatan, o selo e a fala de abertura cobrem (4.1(b) e 5.2.1 não se aplicam a voz própria licenciada) |
| Pagamento | O MVP é gratuito e não vende nada. Qualquer cobrança digital futura passa pelo In-App Purchase (3.1.1): decidir o modelo de negócio **antes** de A11 |

### 9.2 Google Play

| Regra | Impacto no MVP |
|---|---|
| Declaração de apps de saúde | Preencher em todas as faixas, inclusive teste fechado; responder que **não** oferece diagnóstico nem Health Connect |
| Data safety | Declarar áudio (voz), e-mail, mensagens, identificadores, coleta e compartilhamento com Anthropic e ElevenLabs, criptografia em trânsito, exclusão pelo usuário |
| Exclusão de conta | No app **e** em página web externa (link informado no Data safety): criar `/mentor/conta/excluir` no site |
| Conteúdo gerado por IA | Esperar exigência de denúncia/sinalização dentro do app (reaproveita a denúncia da Apple); conferir o texto vigente |
| Conta pessoal nova | 12 testadores, 14 dias, depois pedido de produção; planejar 3 semanas antes do lançamento ou usar conta de organização |
| Acesso para revisão | Preencher "App access" com a conta de revisão (9.4) |

### 9.3 Impacto no escopo do MVP

Entram no MVP, sem adiar: exclusão de conta (app e web; ação sensível com link novo), denúncia de resposta, consentimento de IA e voz, conta de revisão, avisos de IA e de não diagnóstico, textos de loja revisados pelo jurídico. Ficam fora: notificações, pagamento, login social.

### 9.4 Armadilha: entrada só pelo WhatsApp na revisão

O revisor da Apple e do Google não passa pelo nosso WhatsApp. Solução: uma conta de revisão (`APP_REVIEW_PHONE`) cujo link de entrada é **fixo**, aceito só por uma função do servidor, ligado a um contato de demonstração com um Mapa de exemplo, **sem dado pessoal real**, com limites baixos e desligável por variável; as credenciais vão nas notas da revisão (App Review Information e "App access"). A Apple aceita "modo de demonstração" com aprovação prévia (2.1(a)). É a única exceção ao fluxo e vira teste (o link fixo não funciona para nenhum outro contato). Registrar também que o login não usa serviço de terceiros (4.8) e que quem não tem o link vê "peça o link ao Guia".

## 10. Entregas (A0 a A15) integradas com M4 a M10

Legenda: **I** = implementável já; **J** = depende do Jonatan (contas, `voice_id`, plano ElevenLabs, textos); **V** = depende de validação jurídica antes de clientes reais; **Mx** = depende de entrega do plano 08.

| # | Entrega | Critério de pronto | Marca | Responsável |
|---|---|---|---|---|
| A0 | **Spikes de voz, monorepo e SDK** | (a) endpoint "eco" Custom LLM com voz padrão do ElevenLabs medindo p50/p90 em pt-BR; (b) identificar usuário por `customLlmExtraBody` ou variável dinâmica + segredo do agente; (c) retenção `0`: nada fica no painel; (d) development build no iPhone e no Android com `@elevenlabs/react-native` (SDK 58 ou fixar 57): AEC, alto-falante, tela bloqueada, interrupção; (e) TTFT do Opus 5.5 versus modelo mais rápido com o prompt real em modo voz; (f) 20 frases de risco faladas, com e sem ruído; (g) pnpm workspace + Metro + Vercel + Lovable; (h) `useChat` no Expo; (i) opcional: baseline LiveKit se (a) a (c) falharem; (j) sessão por `generateLink` + `verifyOtp` no servidor com e-mail sintético (6.4); (k) pré-visualização do WhatsApp não consome o link; universal link e App Link com `assetlinks.json`. Resultado vira seção 16 | I; J: conta ElevenLabs (Free ou Starter US$ 6 se o Custom LLM exigir) | `dev-fullstack`, `architect` |
| A1 | **Monorepo e pacote compartilhado** | `apps/mobile` vazio e `packages/shared` com `crisis.ts` e testes movidos; web com build, lint e testes iguais; CI por caminho; Vercel ignora mudanças só do app; autorização do Jonatan para `tsconfig`/ESLint | I após A0-g e D-A3 | `dev-fullstack`, `devops` |
| A2 | **Casca do app** | Expo Router, tokens, componentes base, cliente da API com `X-App-Version`, tela `426`, Supabase Auth com LargeSecureStore, S1 e S6 com dados falsos, development build no iPhone e no Android | I (contra mock) | `dev-fullstack`, `ux-designer` |
| A3 | **Entrar pelo link do WhatsApp e consentir** (6.11) | Página `/a`, `exchange` atômico, sessão persistida, cadastro mínimo, confirmação de e-mail em aparelho novo, aviso e "SAIR DO APP", consentimento 1, conta de revisão; testes de uso duplo, expiração, revogação, rate limit e pré-visualização | **M4 revisado** (tabelas, `sendAppLink`, trigger de contato), A2, A0-j; V | `dev-fullstack` |
| A4 | **Chat de texto no app** (S8) | Streaming, card 188/192 fixo, modo pós-crise, "Falar com a equipe", aviso de IA, denúncia (stub de A9) | **M3**, **M4** | `dev-fullstack` |
| A5 | **Backend de voz** | `voice_sessions`, `POST /api/voice/sessions`, endpoint de cérebro SSE, `toSpokenStream`, crise antes do modelo, texto de voz de crise, `ai_usage` sem `user_id`, `mentor_usage_daily` (minutos), webhook, cron de órfãs, testes de isolamento; funciona com voz padrão antes do clone | **M2** (V4, `contextBlocks`, bloco `voice`), **M3**, **M4**, A0; J: agente criado, `voice_id`, plano; V | `data-engineer` (tabelas), `dev-fullstack` |
| A6 | **Tela da sessão de voz** (S7) | Estados, legenda, mutar, encerrar, card local, voltar por texto, selo, abertura com aviso de IA; critério de latência do A0 cumprido no aparelho | A2, A5, J (`voice_id` do ElevenLabs confirmado) | `dev-fullstack`, `ux-designer` |
| A6b | **Voz e jornada na web** (`/a` e `/mentor`) | Mesma entrada e mesma sessão de voz no navegador com o SDK web do ElevenLabs; botões das lojas ocultos até haver contas. **É o caminho de lançamento até as contas das lojas existirem** | A3, A5, M4 revisado; V | `dev-fullstack`, `ux-designer` |
| A7 | **Histórico e Mapa** (S5 e S9) | Lista, abrir, apagar; Mapa com asa derivada; `handoff` para o teste na web | M4, A3 | `dev-fullstack` |
| A8 | **O que o Guia lembra** (S10) | Ver, editar, apagar item, apagar tudo, pausar, exportar | **M5**, V | `dev-fullstack`, `qa-engineer` |
| A9 | **Conformidade das lojas** | Exclusão de conta no app e `/mentor/conta/excluir`, denúncia com trecho escolhido, rótulos e Data safety escritos, privacy manifest, textos de loja, notas de revisão | M5 (apagar tudo), M10 (retenção e exclusão do titular), J, V | `dev-fullstack`, `devops`, `qa-engineer` |
| A10 | **Distribuição interna** | TestFlight interno e teste interno do Google com EAS Submit; universal link e App Link ativos (`apple-app-site-association` e `assetlinks.json` no site); fluxo de build documentado | J: Apple Developer (US$ 99), Google Play (US$ 25), entidade jurídica, domínio do link | `devops` |
| A11 | **Beta fechado** | `MENTOR_ALLOWED_PHONES`, 12 testadores por 14 dias (se conta pessoal), métricas de latência, custo e crise, `code-reviewer` e `devkit-security-review` sem críticos | A6, A8, A9, A10, **V**, M10 | todos |
| A12 | **Push** (pós-MVP) | Registro de token, lembretes genéricos, consentimento próprio | **M9** | `dev-fullstack` |
| A13 | **Tarefas e foco** (pós-MVP) | Quadro de 3 colunas e cronômetro no app | **M6** | `dev-fullstack`, `ux-designer` |
| A14 | **Mapa Inicial no app** (pós-MVP) | 162 afirmações, narração local, resultado calculado **no servidor** (I2) | plano 07 (E2, E3), A11 | `dev-fullstack` |
| A15 | **Diário** (pós-MVP) | Plano próprio antes: camada cifrada como C2, regras de exportação | Plano separado, V | `architect` |

Ordem dos pós-MVP e porquê: tarefas e foco (backend do M6 já planejado, pouca regra nova) → push (precisa de M9 e dos compromissos) → Mapa no app (reaproveita o teste e a narração, mas o resultado continua no servidor) → diário (domínio novo e sensível, exige plano próprio).

```mermaid
flowchart TD
  subgraph Plano08["Plano 08 (web e servidor)"]
    M2[M2 V4 + Mapa no rascunho]
    M3[M3 Segurança complementar]
    M4[M4 Link do WhatsApp, conta e chat]
    M5[M5 Memória]
    M6[M6 Tarefas e foco]
    M9[M9 Lembretes]
    M10[M10 Endurecimento e abertura]
    M78["M7 e M8 voz na web<br/>(adiados)"]
  end
  subgraph App["Plano 09 (app)"]
    A0[A0 Spikes]
    A1[A1 Monorepo]
    A2[A2 Casca do app]
    A3[A3 Entrar e consentir]
    A4[A4 Chat de texto]
    A5[A5 Backend de voz]
    A6[A6 Tela de voz]
    A6b[A6b Voz e jornada na web]
    A7[A7 Histórico e Mapa]
    A8[A8 O que o Guia lembra]
    A9[A9 Conformidade]
    A10[A10 Distribuição interna]
    A11[A11 Beta fechado]
    A12[A12 Push]
    A13[A13 Tarefas e foco]
  end
  A0 --> A1 --> A2
  A0 --> A5
  M4 --> A3
  A2 --> A3
  M3 --> A4
  A3 --> A4
  M2 --> A5
  M3 --> A5
  M4 --> A5
  A2 --> A6
  A5 --> A6
  A3 --> A6b
  A5 --> A6b
  A3 --> A7
  M5 --> A8
  A3 --> A8
  M5 --> A9
  M10 --> A9
  A6 --> A10
  A9 --> A10
  A6 --> A11
  A8 --> A11
  A10 --> A11
  M10 --> A11
  M9 --> A12
  M6 --> A13
  A11 --> A12
  A11 --> A13
```

### 10.1 O que anda em paralelo

| Faixa | Itens | Observação |
|---|---|---|
| Já, sem depender de ninguém | A0, A1, A2 (contra mock) | A0 não precisa do clone nem de conta de loja; o `voice_id` do Jonatan só é exigido em A6 |
| Junto com M4 e M5 | A3 e A4 (após M4), A5 (após M2, M3, M4), A6b (após A3 e A5), A7 | O time do servidor e o do app trabalham sobre os contratos do `shared` |
| Depende de M5 | A8 | O app pode ir a beta com "conversar sem memória" antes de A8 |
| Depende do Jonatan e da Apple/Google | A10, A11 | **Abrir o cadastro de entidade e das contas agora**: o prazo é de semanas |
| Adiados | M7 e M8 (voz na web) | A experiência de voz vive no app. `speech.server.ts` do ADR 0014 volta quando o WhatsApp pedir nota de voz |

Caminho crítico até um beta fechado **na web**: A0 → (M2, M3, M4 revisado) → A3 → A5 → A6b → A9 (parte web) → beta, sem depender de nenhuma conta de loja. O caminho nativo (A6 → A10 → A11) segue em paralelo e depende de Apple, Google, entidade jurídica e validação jurídica.

## 11. Segurança, privacidade e jurídico (resumo do que muda)

| Tema | Ação |
|---|---|
| Operadores | Entram na política de privacidade e no registro de operações: ElevenLabs (áudio e texto de saída), Anthropic, OpenAI (embeddings e transcrição do WhatsApp), Meta (WhatsApp, já é operador), Inngest, Supabase, Vercel, Apple e Google (distribuição) |
| Dado sensível (art. 11) | Voz, transcrição e memória: base legal e consentimento específico validados antes do beta com clientes reais; o beta com lista de e-mails usa só contas combinadas |
| Voz sintética de pessoa real | Contrato de licença de voz do Jonatan, retenção do clone e termos do ElevenLabs; revisão jurídica |
| Menores | Idade mínima e tratamento no jurídico; as lojas pedem classificação etária coerente |
| Observabilidade | `ai_usage` com latência por etapa (STT/LLM/TTS quando houver), contadores anônimos de crise e de falha de conexão, sem conteúdo |
| Exclusão | Cascata por `contact_id`, destruição da DEK, remoção de áudios e solicitação de exclusão no ElevenLabs para conversas já retidas |

## 12. Custos mensais estimados

Premissas (todas **estimativas**; confirmar no spike e no contrato): 1 minuto de ligação ~3 turnos; prompt de ~7 mil tokens com cache (ADR 0010: US$ 4 de entrada, US$ 20 de saída e US$ 0,20 de leitura de cache por 1 milhão de tokens); resposta de voz curta (~150 tokens mais o raciocínio com `effort` baixo). Resultado: Claude ~US$ 0,05 por minuto (faixa de US$ 0,03 a 0,08, o histórico longo pesa), mais ~US$ 0,01 por minuto do resumo da sessão (job do plano 08). Mantém-se US$ 0,06 por minuto de IA nossa. Voz do ElevenLabs: US$ 0,08 por minuto (preço de lista; escolhe-se o plano que torna o mês mais barato).

### 12.1 Opção A (recomendada): ElevenLabs Agents + nosso LLM

| Minutos por mês | ElevenLabs (plano mais barato que cobre) | Claude + resumo (US$ 0,06 por min) | Total de voz por mês | Por minuto |
|---|---|---|---|---|
| 100 | Starter US$ 6 (75 min) + 25 x 0,08 = **US$ 8** | US$ 6 | **~US$ 14** | ~US$ 0,14 |
| 1 000 | Creator US$ 22 (275 min) + 725 x 0,08 = **US$ 80** (Pro US$ 99 sairia mais caro) | US$ 60 | **~US$ 140** | ~US$ 0,14 |
| 10 000 | Scale US$ 299 (3 738 min) + 6 262 x 0,08 = **US$ 800** (Business US$ 990 sairia mais caro) | US$ 600 | **~US$ 1 400** | ~US$ 0,14 |

Notas: a clonagem exige plano com clone e uso comercial (Starter ou superior; conferir); acima de 10 000 minutos vale negociar Enterprise (inclui retenção zero e BAA). O texto do chat e as respostas em texto do app **não** estão aqui (custam ~US$ 0,03 a 0,06 por turno, ADR 08 seção 11.3).

### 12.2 Opção B (plano B): LiveKit Agents + Deepgram + ElevenLabs TTS + nosso LLM

| Minutos por mês | LiveKit | STT (Deepgram Nova-3 multilíngue, US$ 0,0058 por min) | TTS ElevenLabs (~540 caracteres por min de ligação, US$ 0,05 a 0,10 por 1 000) | Claude + resumo | Total |
|---|---|---|---|---|---|
| 100 | Build US$ 0 | ~US$ 0,6 (cabe nos US$ 2,50 de crédito) | US$ 3 a 5 | US$ 6 | **~US$ 10 a 12** |
| 1 000 | Build US$ 0 (1 000 min de agente) | US$ 6 | US$ 27 a 54 | US$ 60 | **~US$ 95 a 120** |
| 10 000 | Ship US$ 50 + 5 000 x 0,01 = US$ 100 | US$ 58 | US$ 270 a 540 | US$ 600 | **~US$ 1 030 a 1 300** |

B sai ~US$ 0,01 a 0,04 por minuto mais barato. Em 100 e 1 000 minutos a diferença é de menos de US$ 50 por mês, bem abaixo do custo de escrever e operar o worker; só passa a pesar perto de 10 000 minutos. Preços do ElevenLabs por caractere e do Deepgram vêm de páginas oficiais e de buscas; confirmar antes de contratar.

### 12.3 Custos fixos do app (independem do uso)

| Item | Valor | Quando |
|---|---|---|
| Apple Developer Program | US$ 99 por ano (~US$ 8,25 por mês) | A10 |
| Google Play Console | US$ 25, uma vez | A10 |
| EAS | Free no início; Starter US$ 19 por mês se a fila de build atrapalhar | A2 em diante |
| Supabase, Vercel, Inngest, Meta (WhatsApp) | Os planos atuais; sem Resend; o app **não** acrescenta projeto (o Supabase gratuito só comporta um) | - |
| Cadastro de entidade (CNPJ), contador, jurídico | Fora do escopo técnico; pode ser o item mais caro e lento | Agora |

## 13. Decisões que dependem do Jonatan

| # | Decisão | Recomendação | Impacto |
|---|---|---|---|
| D-A1 | Começar a voz pelo ElevenLabs Agents (opção A) e manter LiveKit como plano B | **Sim** | Menor caminho para uma ligação com a sua voz; critérios de saída na seção 4.6 |
| D-A2 | Cadastrar Apple e Google como **organização** | **Sim, agora** (CNPJ e D-U-N-S) | Evita a barreira 5.1.1(ix) e a regra dos 12 testadores; prazo de semanas. Confirmar se MEI é aceito |
| D-A3 | O Lovable ainda edita este repositório? | Se sim, restringir a `src/` ou ir para o plano B (repo separado) | Define se A1 é monorepo ou repo novo |
| D-A4 | Autorizar a edição de `tsconfig`, ESLint e Prettier na raiz | **Sim, só em A1** | O ambiente bloqueia essas edições sem a sua palavra |
| D-A5 | Conta ElevenLabs e plano | Começar no Free ou Starter (US$ 6) para o A0; Creator ou Pro quando houver beta | Acesso ao Custom LLM e à clonagem a confirmar |
| D-A6 | Voz clonada: informar **a plataforma e o `voice_id`** | Se estiver no Higgsfield, recriar no ElevenLabs a partir de áudio original (o clone não migra, ADR 0014) | Sem o `voice_id` do ElevenLabs, A6 usa uma voz padrão |
| D-V3 | Se o Opus 5.5 não cumprir a latência, usar modelo mais rápido só no modo voz | Decidir após o A0-e | Muda `TEXT_MODEL_IDS` e o ADR 0010 |
| D-A7 | Gravação e retenção no ElevenLabs | Retenção mínima; se não puder apagar, ir ao plano B | Fecha a promessa "equipe não lê" |
| D-A8 | Textos: abertura de voz e fala de crise (seção 4.5), consentimentos de voz e IA, descrição de loja | Samira e jurídico aprovam | Bloqueia A5, A9 |
| D-A9 | Modelo de negócio do app (gratuito ou assinatura) | Gratuito no MVP | Cobrança digital exige In-App Purchase |
| D-A10 | Idade mínima e público | Definir com o jurídico | Classificação etária das lojas |
| D-A11 | NativeWind ou `StyleSheet` com tokens | **`StyleSheet` com tokens** até o NativeWind v5 estabilizar | Evita depender de rc |
| D-A12 | O WhatsApp é a única porta de entrada (sem login alternativo no MVP) | **Sim**, com a web como fallback e conta de revisão para as lojas | Dependência da Meta para entrar de novo; sem Resend |
| D-A13 | Domínio do link (apex ou subdomínio como `app.`) | Subdomínio dedicado, para o `apple-app-site-association` e `assetlinks.json` ficarem isolados | Define os arquivos `.well-known` e o texto do link |
| D-A14 | Confirmar com o Jonatan: onde está a voz clonada e o `voice_id` | Ver D-A6 | Desbloqueia A5 (voz final) e A6 |
| D-A15 | Aceitar o risco residual do link encaminhado (6.3) com os controles propostos (aviso, "SAIR DO APP", e-mail em aparelho novo, link novo em ação sensível) | **Sim**, com revisão de segurança | Jurídico e `code-reviewer` avaliam; sem um segundo fator forte além do WhatsApp |
| D-A16 | Telefone em lista de acesso do beta (`MENTOR_ALLOWED_PHONES`) em vez de e-mails | **Sim** | Substitui D17 do plano 08 |

## 14. Riscos

| # | Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|---|
| R1 | Latência do Opus 5.5 quebra a sensação de ligação | A | Alto | Meta e medição no A0, `effort` baixo, buffer word, `soft_timeout`, modelo mais rápido só na voz |
| R2 | O ElevenLabs guarda áudio e transcrição lidos por quem acessa o painel | M | Crítico | Retenção mínima, acesso restrito, critério de saída para B, Enterprise (retenção zero) no volume |
| R3 | Crise dita e mal transcrita não aciona a regex | M | Crítico | Piso do prompt, detecção na saída, teste de fala real (A0-f), aviso na UI de que não substitui ajuda humana, revisão de segurança |
| R4 | Custom LLM não identifica o usuário de forma segura | M | Alto | Spike A0-b, segredo do agente, token opaco curto; plano B |
| R5 | Reprovação na Apple por saúde (5.1.1(ix)), IA (5.1.2(i)) ou conteúdo (1.2) | M | Alto | Organização, consentimento explícito, denúncia, textos sem linguagem clínica |
| R6 | Revisão da loja não consegue entrar (entrada só pelo WhatsApp) | A | Alto | Conta de revisão com link fixo restrito (9.4) e notas de revisão |
| R7 | Google exige 12 testadores por 14 dias | A (se conta pessoal) | Médio | Conta de organização ou planejar 3 semanas |
| R8 | Monorepo com pnpm, Metro, duas versões de React, Vercel ou Lovable | M | Médio | Spike A0-g; plano B repositório separado |
| R9 | SDK 58 (RN 0.88) sem suporte do pacote do ElevenLabs/LiveKit | M | Médio | Fixar SDK 57; spike A0-d |
| R10 | Eco e AEC no alto-falante, ligação cortada por telefonema | M | Médio | Dica de fones, testes em aparelho, mensagem clara |
| R11 | Custo descontrolado em ligação aberta | M | Médio | `max_duration_seconds`, teto diário de minutos, uma sessão por pessoa, disjuntor global, alerta no ElevenLabs e na Anthropic |
| R12 | App antigo quebra com contrato novo | M | Médio | `X-App-Version`, `426`, mudanças aditivas |
| R13 | Voz de pessoa real sem transparência | M | Alto | Seção 4.5: fala de abertura, selo, persona, contrato de licença |
| R14 | A rede do iPhone com Instagram, VPN ou alto-falante piora a voz | B | Baixo | Voltar por texto sem perder a conversa |
| R15 | Vazamento de token de sessão em log do ElevenLabs | B | Médio | Validade curta, uso único por sessão, só o hash no banco |
| R16 | Dependência do WhatsApp/Meta para entrar de novo (queda, bloqueio do número, mudança de política) | M | Alto | Sessão longa no aparelho; web como fallback; plano de contingência (reabrir login por e-mail com Resend, que é a decisão cancelada) |
| R17 | Link encaminhado ou número reciclado dá acesso a quem não é o dono | M | Alto | 6.3: aviso imediato, "SAIR DO APP", e-mail em aparelho novo, link novo em ação sensível, revisão de segurança |
| R18 | Pré-visualização do WhatsApp consome o link | M | Médio | Fragmento + consumo por POST; teste A0-k |
| R19 | `sync_user_contact` cria contato duplicado para o usuário sintético | M | Médio | Ajuste do trigger pela `data-engineer`; teste de RLS e de vínculo |
| R20 | `generateLink`/`verifyOtp` por token não funciona como previsto | M | Médio | Spike A0-j; opção B (JWT próprio) como contingência |
| R21 | Apple considera o fluxo uma exigência de conta de terceiro ou rejeita o login só por WhatsApp | B | Médio | Notas de revisão, conta de revisão, tela "sem link" clara |

## 15. Trade-offs

| Escolha | Ganha | Perde |
|---|---|---|
| Monorepo com a web na raiz | Um só lugar para crise, contratos e tokens; um PR atravessa tudo | Lockfile e Metro mais frágeis; risco com Lovable; edição de configs bloqueadas |
| ElevenLabs Agents + Custom LLM | Voz do Jonatan e ligação rápida; nosso cérebro; sem worker | Turno, STT e retenção na mão do fornecedor; ~US$ 0,01 a 0,04 por minuto a mais que o plano B |
| Cérebro como endpoint compatível com OpenAI | Troca de provedor de voz sem tocar na persona, no piso e na memória | Um contrato a manter e a versionar |
| Sem ferramentas na voz | Menos latência e menos superfície | Compromissos só pelo chat de texto |
| `StyleSheet` com tokens em vez de NativeWind | Zero dependência em rc | Menos produtividade com classes; mais código de estilo |
| Servidor na região do Supabase (EUA) | Menos idas e voltas ao banco por turno | Dados saem do Brasil (já é assim hoje; jurídico) |
| Entrada pelo WhatsApp com sessão padrão do Supabase | Sem e-mail transacional, sem senha, identidade já comprovada, sessão revogável | Depende da Meta; usuário com e-mail sintético exige ajuste de trigger; e-mail real não verificado |
| Conta de revisão com link fixo | Passa na revisão das lojas | Uma exceção ao fluxo, protegida e testada |
| Histórico do banco como verdade | Segurança e privacidade sob nosso controle | Perde-se o detalhe do que foi realmente falado quando há interrupção |

## 16. Notas de spike

(Preencher no A0.)

## Fontes consultadas em 2026-12-16

- ElevenLabs, Custom LLM: https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm
- ElevenLabs, preço dos agentes: https://elevenlabs.io/pricing/agents
- ElevenLabs, fluxo de conversa: https://elevenlabs.io/docs/eleven-agents/customization/conversation-flow
- ElevenLabs, retenção: https://elevenlabs.io/docs/eleven-agents/customization/privacy/retention e https://elevenlabs.io/docs/eleven-agents/customization/privacy/zrm
- ElevenLabs, pacotes JS e React Native: https://deepwiki.com/elevenlabs/packages
- ElevenLabs, preço da API: https://elevenlabs.io/pricing/api
- LiveKit, planos: https://livekit.com/pricing.md
- LiveKit Agents, nós e plugins: https://docs.livekit.io/agents/logic/nodes/
- Apple, App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Apple, novidades de 13/11/2025 (IA de terceiros): https://developer.apple.com/news/?id=ey6d8onl
- Google Play, teste obrigatório de contas pessoais: https://support.google.com/googleplay/android-developer/answer/14151465
- Google Play, exclusão de conta: https://support.google.com/googleplay/android-developer/answer/13327111
- Expo, preços: https://expo.dev/pricing.md e SDK 58: https://expo.dev/changelog/sdk-58.md
- NativeWind v5: https://www.nativewind.dev/v5/getting-started/installation
- Supabase, autenticação em React Native: documentação oficial (guias de Auth com Expo)
