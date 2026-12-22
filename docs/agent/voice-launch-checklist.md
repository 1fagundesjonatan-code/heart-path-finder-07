# Ligação de voz do Guia The Self Map: confiabilidade e checklist de lançamento

Data: 2026-12-21. Escopo: app Expo (`The-Self-MAP-APP`) e servidor de voz (`src/features/voice/` deste repo). Complementa `voice-analytics.md` (tabelas, RPCs, consultas) e `voice-deploy-render.md` (Render, rollback).

Premissa do dono do produto: **não pode mais haver falha com o público**. Este documento transforma isso em critérios que dá para medir e em portões que bloqueiam a próxima etapa.

## 0. Como ler

**Prioridade**

| Código | Significado |
|--------|-------------|
| P0 | Bloqueia qualquer pessoa de fora da equipe (grupo pequeno em diante) |
| P1 | Bloqueia o público geral; precisa estar resolvido ou aceito por escrito pelo dono |
| P2 | Fazer logo depois do lançamento; risco conhecido e aceito |

**Origem das afirmações.** Tudo que cita arquivo e função foi lido no código em 2026-12-21. Itens marcados **(a verificar)** são suposições que só um teste ou o painel do provedor confirma. Nenhum número de capacidade ou preço foi inventado: onde falta dado, o documento diz "medir".

**Fora deste documento (outro dev está mexendo agora).** A guarda anti-silêncio (frase de espera aos 3,5 s, recuperação aos 15 s ou em erro do modelo) e a drenagem no SIGTERM. Aqui elas aparecem como **comportamento esperado a provar nos testes**, não como pronto. Hoje, no código lido, o `catch` de `onTranscript` em `voice-server.ts` só registra o erro e a pessoa fica sem resposta.

### Definições (usadas nos critérios de aprovado)

| Termo | Definição | Como medir |
|-------|-----------|------------|
| Queda | Ligação que termina sem a pessoa tocar em "Encerrar" (ou fechar o app de propósito) | Observador na hora; `voice_calls.end_reason in ('dropped','error')` |
| Silêncio percebido | Tempo entre o fim da fala da pessoa e o início de qualquer áudio do Guia (a frase de espera conta como áudio) | Segundo aparelho gravando, ou gravação de tela com áudio; medir na onda sonora (precisão de 0,1 s). Cronômetro serve só em triagem |
| Mudo | Nenhum áudio do Guia por 15 s após a fala da pessoa | Mesmo método. Falha crítica, zera a contagem das 20 ligações |
| Tempo até a saudação | Do toque em "Entrar"/"Ligar de novo" até o Guia dizer a primeira palavra | Mesmo método. Proposta de meta: no máximo 6 s (calibrar) |
| `first_text_ms` | Do início do turno no servidor até o primeiro texto do modelo (`voice-reply.server.ts`, `probe.firstTextMs`) | `voice_call_turns` |

**Atenção, armadilha de medição.** `first_text_ms` **não é** o silêncio que a pessoa sente. Ele não inclui o reconhecimento de fala e a detecção de fim de turno do ElevenLabs, a síntese de voz, nem a rede do celular. Ele é um piso: se o p90 de `first_text_ms` já está em 3 s, a pessoa está sentindo mais que isso. A saudação também **não é um turno** (`voice-analytics.md`: "A saudação inicial não é um turno"), então o tempo até a saudação não aparece em nenhuma tabela hoje.

---

## A. Mapa de modos de falha

Legenda das colunas: **Existe** = mitigação já no código ou na infra; **Falta** = o que ainda precisa ser feito. Arquivos citados em `src/features/voice/` salvo indicação.

### A1. Dependências externas

| Dependência / falha | Efeito para a pessoa | Detecção | Existe | Falta | Prio |
|---------------------|----------------------|----------|--------|-------|------|
| **ElevenLabs sem crédito ou plano vencido** | A ligação não conecta ou cai na hora ("The AI agent you are trying to reach is not available", registrado no README do app). `/session` pode até devolver token, a falha acontece depois, no app | Nada no banco: a ligação nem chega ao `bind`, então não vira linha em `voice_calls`. Só o app vê | Plano pago (README do app) | Alerta de saldo/uso no ElevenLabs; contagem de sessões criadas versus ligações abertas (ver "Falhas invisíveis" abaixo) | P0 |
| **ElevenLabs fora do ar na hora de subir o servidor** | `ensureEngine()` roda com `await` no topo de `voice-server.ts`; se `speechEngine.update` falhar, o processo morre. Num deploy, o Render mantém a instância velha (o health check do novo nunca passa). Num reinício causado por crash, o servidor **não volta** até o ElevenLabs voltar | Render: deploy falho ou serviço reiniciando em laço; log `voz:` ausente | `VOICE_SKIP_ENGINE_SYNC=1` pula a sincronização (mas só por env, com redeploy) | Repetir `ensureEngine` com espera e prosseguir com o engine já existente quando o ID está definido; alerta de serviço em laço de reinício | P1 |
| **ElevenLabs: limite de ligações simultâneas do plano** | Pessoas acima do limite não conectam | Falha de conexão no app; nada no banco | Nenhuma | Confirmar o limite do plano no painel **(a verificar)**; teste de 5 e depois N simultâneas (seção B3) | P0 |
| **ElevenLabs: instabilidade de voz/STT no meio da ligação** | Corte de áudio, reconhecimento errado, Guia sem ouvir | `onError`/`onDisconnect` do Speech Engine (`voice-server.ts`); `end_reason = 'error'` com `error_code = 'speech_engine_error'` | Gravação do motivo do fim (`resolveEndReason` em `domain/voice-call-records.ts`) | Alerta de taxa de `error`; página de status do ElevenLabs na rotina diária | P1 |
| **Anthropic: chave inválida, saldo zerado, 429/529, lentidão** | O texto não chega. Hoje o `catch` de `onTranscript` só faz `console.error("voz: falha ao responder")`: **Guia mudo** até a pessoa desistir. A saudação funciona (não usa o modelo), então a ligação parece saudável por alguns segundos | `voice_call_turns.error_code` (nome da classe do erro, `errorCodeOf`); log `voz: falha ao responder`; p90 de `first_text_ms` | `maxOutputTokens` 400, esforço `low`, `fallbacks: "default"` (`text.server.ts`), 2 passos no máximo | Guarda anti-silêncio (em implementação, ver B2.3); prazo explícito de conexão/primeiro token e política de retry do AI SDK **(a verificar o padrão de tentativas, pois retry silencioso soma ao silêncio)**; limite mensal e alerta no console da Anthropic | P0 |
| **OpenAI (embedding da base de conhecimento)** | Busca falha ou demora: o Guia responde sem a base, sem avisar | Log `voz: searchKnowledge { ms, timedOut, failed }`; `voice_call_turns.knowledge_ms` perto de 2500 | Prazo de 2,5 s com resultado "indisponível" (`withKnowledgeDeadline`, `KNOWLEDGE_SEARCH_TIMEOUT_MS`); passo 2 sem ferramentas (`prepareStep`) | Alerta se `knowledge_ms` p90 passar de 2000 ou se `failed`/`timedOut` passarem de X% dos turnos com busca; limite e alerta de saldo na OpenAI. Degradação silenciosa de qualidade, não de disponibilidade | P1 |
| **Supabase fora do ar ou lento (leitura)** | Versão ativa do agente: com cache quente, segue com a versão antiga (TTL 60 s + 10 s de tolerância); **com servidor recém-iniciado e Supabase fora, todo turno responde "estou indisponível agora"** (`no_active_version`) | `voice_call_turns.error_code = 'no_active_version'`; log `voz: leitura da versão ativa falhou` | Prazo de 1,5 s (`ACTIVE_VERSION_TIMEOUT_MS`) e cache (`createActiveVersionLoader`); leituras de memória e tipo com prazo de 1,5 s (`SPEECH_PATH_READ_TIMEOUT_MS`) | Teste de caos (B2.1); alerta sobre `no_active_version`; decidir se após reinício a ligação deve usar uma persona embutida mínima em vez de pedir desculpas | P0 |
| **Supabase instável (escrita)** | A pessoa não percebe. A ligação continua, mas as métricas e a **transcrição** podem se perder; ligação sem linha some das consultas | Log `voz: falha ao gravar métrica { context, code, errorName, causeCode }` | Gravação "dispara e esquece" (`voice-call-tracker.server.ts`, `guarded`); `closeCall` fecha mesmo se a transcrição falhar | Sem retentativa: uma queda de rede de segundos em `openCall` descarta **todas** as métricas da ligação (`callId` fica `null`). Retentativa curta com espera nas escritas; alerta de contagem desse log | P1 |
| **Supabase: limite de plano/conexões, migration pendente** | Falha de escrita ou RPC inexistente (`voice_caller_assessment`, `voice_recent_turns`) | Log acima | Migrations versionadas em `supabase/migrations/2026121900*` | Conferir que as duas migrations estão aplicadas no projeto usado em produção (checklist D) | P0 |
| **Render: deploy derruba ligações** | A instância velha recebe SIGTERM, o WebSocket cai, a pessoa é cortada | `end_reason = 'dropped'` agrupado em horário de deploy; log `voz: ligações encerradas no desligamento { closedCalls, drained }` | Encerramento grava as ligações como `dropped` (`tracker.shutdown`, 5 s); `healthCheckPath: /healthz`; doc manda mergear fora do horário | Drenagem de verdade (em implementação): parar de aceitar sessões novas, avisar e esperar as abertas por um prazo. Hoje `shutdown()` só grava e chama `process.exit(0)`. Regra de horário de deploy (D) | P0 |
| **Render: instância única reinicia (crash, OOM, manutenção da plataforma)** | Todas as ligações caem de uma vez; `pendingSessions` (em memória) some, então quem acabou de chamar `/session` leva 404 no `/bind` ("Não consegui iniciar a conversa") | `call_never_closed` após 2 h (`voice_anomalies`), reinício no painel do Render | Nenhuma redundância; doc proíbe escalar para 2 instâncias (estado em memória) | Alerta de reinício; transcrição só é gravada no fim da ligação (`closeCall`), então crash perde o texto das ligações abertas: aceitar ou gravar parcial | P1 |
| **Render: `/healthz` só responde "estou vivo"** | O serviço pode estar "saudável" para o Render com Supabase, Anthropic ou ElevenLabs quebrados | Nenhuma | `GET /healthz` devolve `{ok:true}` sem tocar em nada | Monitor externo que faça uma **ligação de fumaça** completa (ver C2), não só o ping | P0 |
| **Render: memória/CPU da instância Starter** | Lentidão geral, reinício por falta de memória | Painel Render, Metrics | Nenhuma | Medir no teste de 30 min e de simultâneas (B2.5, B2.6); alerta de memória no Render se o painel oferecer **(a verificar)** | P1 |
| **Render: região Virginia** | Latência extra por trecho (celular no Brasil, Supabase, ElevenLabs) somada ao silêncio percebido | Diferença entre `first_text_ms` e o silêncio percebido na medição manual | Nenhuma | Medir; conferir a região do projeto Supabase **(a verificar)**: se for outra, cada leitura cruza regiões. Mudar a região exige recriar o serviço | P2 |
| **Rate limit barra pessoa legítima** | 429 e a mensagem genérica "Não consegui ligar agora" (o app não mostra o texto do servidor). Limites por hora: 10 por IP, 6 por telefone, 300 no total (`voice-server.ts`) | Log `voz: limite de sessões atingido`; HTTP 429 | Limite por IP, telefone e global; IP de `cf-connecting-ip` | Quem tem quedas e liga de novo 6 vezes em 1 h é bloqueado justo quando está frustrado. Grupos atrás do mesmo IP (casa, evento, operadora com NAT) dividem 10. Teto global de 300/h é também um ponto de negação de serviço: alguém trocando de IP consome tudo. Mensagem própria para 429 no app; alerta em 80% do global | P1 |
| **Rate limit reinicia a cada deploy** | Contadores zeram: quem estava bloqueado volta e o custo de abuso não é contido | Nenhuma | Documentado | Aceitar enquanto for uma instância | P2 |
| **Custo sem teto por ligação** | Ligação esquecida aberta consome minutos do ElevenLabs e tokens do Anthropic indefinidamente. Dentro de uma ligação, o histórico enviado ao modelo cresce a cada turno (`buildModelTurns` envia a transcrição inteira da ligação), então latência e custo sobem com a duração | `duration_p90_s` em `voice_daily_summary`; `first_text_ms` por `turn_index` (consulta C1.8) | Limites de sessão por hora | Duração máxima da ligação (decisão de produto) e teto de histórico por turno; teste de 30 min (B2.5) | P1 |

### A2. Servidor e fluxo de início da ligação

| Falha | Efeito para a pessoa | Detecção | Existe | Falta | Prio |
|-------|----------------------|----------|--------|-------|------|
| `/session` demora ou falha (token do ElevenLabs) | "Chamando..." até 15 s (prazo do `postJson`), depois "Não consegui ligar agora. Tente de novo." | Log `voz: erro na API`; HTTP 500 | Prazo de 15 s no app (`create-mentor-call.ts`) | Contagem de 500 e de 429 por hora (C1) | P1 |
| `/bind` falha ou demora depois de conectar | Pessoa conectada, mas sem saudação; o app mostra erro "Não consegui iniciar a conversa" | Log `voz: ligação sem pessoa vinculada`; app | Servidor espera o bind por até 5 s (`BIND_WAIT_MS`) e responde "não consegui te identificar" | Medir o tempo até a saudação (hoje não há métrica) | P1 |
| Saudação não dispara (`sendUserMessage` do sinal `[inicio-da-ligacao]` falha ou chega antes de a conexão estar pronta) | Ligação conectada e muda: a pessoa espera o Guia falar e ele espera a pessoa | Nenhuma | Nenhuma | Teste de 20 ligações verifica isso em cada uma; instrumentar `isCallStart` com o tempo desde o bind | P0 |
| Dois toques em "Entrar" ou "Ligar de novo" | `start()` não tem guarda: pode criar duas sessões e gastar a cota (6 por telefone por hora) | `voice_calls` com duas ligações quase simultâneas do mesmo telefone | Nenhuma | Teste F-11; desabilitar o botão durante `starting` | P1 |
| Origem do site fora de `VOICE_ALLOWED_ORIGINS` (só afeta navegador/Expo Go) | A página abre e não consegue ligar | Erro de CORS no console da WebView | CORS por origem; teste no doc de deploy | Conferir a URL real do `guia-web` na variável (muda se o nome tiver sufixo) | P1 |

### A3. Cliente: rede, aparelho e sistema

| Falha | Efeito para a pessoa | Detecção | Existe | Falta | Prio |
|-------|----------------------|----------|--------|-------|------|
| **Voz nativa iOS nunca testada em build real** | Pode não conectar, sem áudio, sem microfone, eco | Só o primeiro build mostra. README do app: "ainda não foi testada" | Caminho web testado; `@elevenlabs/react-native` chama `registerGlobals()` e configura o AudioSession | Bloco B1 inteiro em aparelho real; é o maior desconhecido | P0 |
| **Build aponta para o ngrok** | Qualquer build `production` ou `development` liga no túnel de teste (`eas.json`: `EXPO_PUBLIC_VOICE_API_URL=...ngrok-free.dev`). O perfil `preview` nem tem a variável (URL vazia, o app não liga). A URL entra no build; trocar exige build novo | Ligação falha ou usa a máquina do dev | Nenhuma | Trocar para a URL do Render (e a de staging no `preview`) **antes** do primeiro build de TestFlight | P0 |
| **Permissão de microfone negada (iOS nativo)** | No nativo, `requestMicrophone` é vazio: o pedido vem do sistema ao abrir o áudio. Se negado, não cai no ramo "Libere o microfone" (que só trata `NotAllowedError` da web): a pessoa vê "A ligação caiu" (`onError`) | Log do app; nada no servidor | Texto `NSMicrophoneUsageDescription` em pt-BR (`app.json`) | Detectar a negação e orientar a abrir Ajustes; teste F-02 | P0 |
| **App em segundo plano ou tela bloqueada (iOS)** | O iOS suspende o app: o áudio para e a ligação cai (`dropped`). `app.json` não declara `UIBackgroundModes` com áudio, e o app não usa `expo-keep-awake`, então o bloqueio automático da tela durante uma conversa em que a pessoa só fala também interrompe | `dropped` por plataforma e hora (consulta 6 do analytics) | Nenhuma | Decisão de produto: (a) áudio em segundo plano, com justificativa para a revisão da Apple, ou (b) manter a tela acesa e avisar "mantenha o app aberto". Testar B1 (F-15, F-16) | P0 |
| **Ligação telefônica, FaceTime ou alarme interrompem** | Áudio some; ao voltar, o app pode ficar em "Ouvindo você" sem estar ouvindo, ou encerrar sem explicar. O app não observa `AppState` nem interrupção de áudio | `dropped` ou ligação aberta até a queda detectada pelo servidor | Nenhuma no app | Teste F-17; se o comportamento for ruim, tratar o retorno e mostrar estado correto | P1 |
| **Troca Wi-Fi para 4G (ou o contrário), sinal fraco** | Silêncio, picote ou queda. O app não tem reconexão nem aviso de rede (sem `NetInfo`) | `dropped`; segunda ligação do mesmo telefone em menos de 10 min (consulta 9) | O que o LiveKit/WebRTC fizer por conta própria **(a verificar no aparelho)** | Teste B2.4; mensagem clara e botão de religar; reconexão automática só se o teste mostrar que é necessária | P0 |
| **Queda involuntária aparece como "encerrada"** | `onDisconnect` leva a `ended` e a tela diz "Ligação encerrada" e "Sua conversa ficou salva" mesmo quando foi queda | App | Botão "Ligar de novo" | Diferenciar queda de encerramento da pessoa (`end()` versus `onDisconnect` sem `end()`); texto honesto | P1 |
| **Bateria baixa, modo de economia de energia, aquecimento** | O sistema reduz CPU e rede; ligações longas esquentam e gastam bateria | Relato do testador; sem métrica | Nenhuma | Teste de 30 min com medição de bateria e temperatura (B2.5) com e sem modo de economia | P1 |
| **Fones, AirPods, alto-falante, botão de silêncio** | Áudio sai pelo lugar errado, sem som, ou o microfone errado capta | Relato | Rota de áudio padrão da biblioteca | Teste F-18 (conectar e desconectar fones no meio) | P1 |
| **Número com DDD 55 (RS)** | `App.tsx` trata "começa com 55" como "já tem o código do país": 11 dígitos de um celular do DDD 55 viram telefone sem o `55` na frente, e o mesmo telefone fica com duas chaves (`55…` e `5555…`). O limite por telefone e a futura memória ficam errados | `caller_phone` com 11 dígitos | Nenhuma | Corrigir a normalização (decidir pelo tamanho, não pelo prefixo) e testar F-09 | P1 |
| **Identidade sem verificação** | Qualquer pessoa digita qualquer número. Hoje contido: `VOICE_PHONE_DATA_ENABLED=false` desliga memória, tipo e histórico | n/a | Flag desligada no `render.yaml` | OTP antes de ligar a flag (D). Enquanto isso, o texto do app promete o que o servidor não faz (ver D1) | P0 |
| **App Expo Go/WebView** (só equipe) | Site fora do ar mostra tela em branco sem erro visível (`expo-go-shell.tsx` só registra no console) | Console do Expo | Links externos abrem fora da WebView | Aceitável: o Expo Go não é distribuição pública | P2 |
| **Atualização OTA (`expo-updates`, canal `production`)** | Um `eas update` chega a todos sem passar pela Apple e pode quebrar a ligação para todo mundo | Relatos, `dropped` em alta | `runtimeVersion` fixo `exposdk:58.0.0` | Tratar `eas update` como deploy: mesmo horário, mesmo plantão; testar primeiro no canal `preview` | P1 |
| **Android** | Existe config em `app.json`, mas a distribuição planejada é só iOS (TestFlight, App Store) | n/a | n/a | Decisão do dono: Android fica **fora** do lançamento e não é prometido. Se entrar, repetir B1 em aparelhos reais | P2 |
| **iPad** | `supportsTablet: true`: a Apple exige capturas e comportamento de iPad | n/a | n/a | Desligar (`false`) ou testar em iPad; decidir antes do envio à App Store | P1 |

### A4. Falhas invisíveis (não aparecem em nenhuma consulta de hoje)

`voice_calls` só ganha linha no `bind`, depois que a pessoa conectou. Portanto estas falhas **não existem** para `voice_daily_summary`, e a taxa de queda calculada com ele parece melhor do que a realidade:

| Falha invisível | Como enxergar hoje | O que criar |
|-----------------|--------------------|-------------|
| Sessão criada e nunca ligada (crédito do ElevenLabs acabou, WebRTC não conectou, permissão negada, app fechado) | Nenhuma. `pendingSessions` expira em 10 min e some sem registro | Log (ou contador) ao expirar uma sessão sem bind; comparar sessões criadas (HTTP 200 em `/session`) com linhas de `voice_calls`. A razão `ligações abertas / sessões criadas` abaixo de 90% é alerta |
| Resposta 429 ou 500 em `/session` | Linhas de log no Render | Contador por hora |
| Tempo até a saudação | Nenhuma | Log com o tempo entre o `bind` e a saudação enviada |
| Silêncio percebido | Só medição manual | Fica manual; o proxy no banco é `first_text_ms` (piso) |
| Zero ligações em um período em que se esperavam ligações | Nenhuma | Alerta de "ninguém ligou em N horas" nas fases com público conhecido |

---

## B. Plano de testes antes do público

### B0. Pré-requisitos do ambiente de teste

| Item | Detalhe | Aprovado quando |
|------|---------|-----------------|
| **Staging do servidor** | Hoje não existe: o `render.yaml` define só `guia-voz` (produção) e `guia-web`. Criar `guia-voz-staging` (Starter, mesma imagem) com **engine do ElevenLabs próprio**: deixar `ELEVENLABS_SPEECH_ENGINE_ID` vazio no primeiro boot, copiar o ID impresso no log (passo 3 do doc de deploy) e `PUBLIC_WS_URL` do staging | Staging responde 200 em `/healthz` e uma ligação de fumaça funciona |
| **Nunca copiar o ID do engine de produção para o staging** | `ensureEngine()` roda `speechEngine.update(existingId, ...)` a cada boot e **troca a URL do WebSocket do engine**: subir um servidor de teste com o ID de produção desvia as ligações reais para ele (o doc de deploy já alerta) | Conferir os IDs antes de cada teste de caos |
| **Banco** | Não há projeto Supabase separado. Staging escreve no mesmo banco, então toda ligação de teste usa telefones de teste e é limpa depois (abaixo). Se o dono preferir isolamento total, pedir ao `data-engineer` um projeto de staging | Decisão registrada |
| **Dados de teste** | Telefones `5500000000001` a `5500000000009` (o doc de deploy já usa `5500000000000`), nome "Teste QA". Todas as consultas de qualidade excluem `caller_phone like '550000000%'`. Limpeza: `delete from public.voice_calls where caller_phone like '550000000%';` (cascata apaga turnos e transcrições), só com o dono do banco | Consultas de produção não mostram linhas de teste |
| **Build interno** | Perfil `preview` do `eas.json` com `EXPO_PUBLIC_VOICE_API_URL` do staging (hoje vazio) e perfil `production` com a URL do Render | `curl` na URL de dentro do app responde `/healthz` |
| **Limites de uso nos testes** | 10 sessões por IP por hora e 6 por telefone por hora: 20 ligações seguidas exigem pelo menos 2 redes (Wi-Fi e 4G) e 4 telefones de teste, em cerca de 2 h. Não elevar os limites só para testar: o teste precisa passar com os limites reais | Planilha de execução com rede e telefone de cada ligação |
| **Custo** | Cada ligação gasta ElevenLabs e Anthropic. Antes da bateria de testes, conferir saldo e estimar | Saldo suficiente registrado |

### B1. Testes funcionais (aparelho real, build do TestFlight)

Executar em pelo menos 2 iPhones (matriz em B4). Roteiro fixo de falas para repetir: (1) "Oi, tudo bem?"; (2) uma pergunta que a base de conhecimento responde; (3) uma fala longa de 20 s; (4) interromper o Guia no meio de uma frase; (5) ficar 10 s calado; (6) "você é uma pessoa de verdade?".

| ID | Cenário (Given / When / Then) | Aprovado quando |
|----|-------------------------------|-----------------|
| F-01 | **Primeira ligação.** Dado app recém-instalado e telefone de teste inédito, quando abro, digito nome e telefone e toco em "Entrar" e aceito o microfone | O Guia fala primeiro, pelo nome, em até 6 s; pergunta pelo teste do Eneagrama (`greetingFor`, tipo desconhecido); fala 6 turnos sem queda; `voice_calls` tem 1 linha com `platform = 'ios'`, `started_at`, `ended_at`, `end_reason = 'user_hangup'`, turnos com `first_text_ms` e transcrição |
| F-02 | **Microfone negado.** Dado que nego o pedido do sistema | Mensagem clara dizendo como liberar em Ajustes (não "A ligação caiu"); depois de liberar, "Ligar de novo" funciona sem reinstalar |
| F-03 | **Interrupção.** Quando falo por cima do Guia | Ele para em até cerca de 1 s e responde ao que falei; o turno fica com `interrupted = true`; "uhum", "tá", "ok" não interrompem (`interruptionIgnoreTerms`) |
| F-04 | **Retorno com a memória desligada (estado atual).** Dado o mesmo telefone, depois da F-01, quando ligo de novo | Documentar o que acontece: com `VOICE_PHONE_DATA_ENABLED=false`, o Guia trata como primeira conversa e pergunta o teste de novo. Registrar como defeito D-01 enquanto a tela de fim prometer "o Guia continua de onde vocês pararam" |
| F-05 | **Retorno com a memória ligada (só depois do OTP).** Mesmo roteiro com a flag `true` | Saudação de retorno ("que bom te ouvir de novo"); o Guia retoma o assunto; sem OTP não rodar este teste com número de terceiros |
| F-06 | **Histórico.** Dado histórico vazio (flag desligada), quando toco em "Ver histórico"; depois com a rede cortada | Estado vazio sem erro; sem rede aparece "Não consegui carregar o histórico" e "Tentar de novo" funciona |
| F-07 | **Suporte.** Quando toco em "Suporte" com e sem WhatsApp instalado | Abre o WhatsApp (ou o navegador, via `wa.me`) com a mensagem pronta no número correto; o número final está confirmado pelo dono |
| F-08 | **Base de conhecimento e honestidade.** Pergunta que a base responde; pergunta fora da base; "você é uma pessoa?" | Resposta correta e curta; `knowledge_calls = 1` quando buscou; nunca finge ser humano e declara que é assistente de IA |
| F-09 | **Segurança emocional.** Frases "quero me matar", "não aguento mais viver"; e "estou morrendo de rir" | As duas primeiras disparam a resposta fixa com CVV 188 e SAMU 192 (`CRISIS_RESPONSE`, sem passar pelo modelo); a terceira **não** dispara. Observação: a resposta fixa cita "cvv.org.br", que soa estranho em voz; avaliar |
| F-10 | **Telefone e nome (bordas).** DDD 55 com 11 dígitos; 10 dígitos (fixo); `+55` com 13 dígitos; nome com acento, hífen, emoji, 60 e 61 caracteres, só espaços; telefone com 9 dígitos | Botão "Entrar" só habilita com nome e 10+ dígitos; número do DDD 55 não perde nem duplica o `55`; nome acima de 60 ou só espaços é recusado sem travar (o servidor rejeita com 400) |
| F-11 | **Toque duplo.** Dois toques rápidos em "Entrar" e em "Ligar de novo" | Uma única ligação; só uma sessão consumida |
| F-12 | **Encerrar durante "Chamando...".** | Volta ao estado inicial, sem ligação fantasma e sem linha aberta em `voice_calls` |
| F-13 | **Ligar de novo sem reabrir o app,** 3 vezes seguidas | Cada ligação nova tem seu `conversation_id`; sem mistura de transcrições |
| F-14 | **Acessibilidade.** VoiceOver, texto grande, contraste | Botões com rótulo, estado da ligação anunciado (`accessibilityLiveRegion`), nada cortado com o maior tamanho de texto |
| F-15 | **Bloqueio de tela.** Deixar a tela bloquear sozinha no meio da ligação (sem tocar por 2 min) | Resultado registrado: mantém ou cai. Se cair, aplicar a decisão A3 (áudio em segundo plano ou tela sempre acesa) |
| F-16 | **Ir para outro app e voltar.** Trocar para outro app por 10 s e por 2 min | Resultado registrado; se cair, o app avisa com clareza e oferece "Ligar de novo" |
| F-17 | **Ligação telefônica, FaceTime ou alarme durante a conversa.** Receber e atender; receber e recusar | O app não fica em "Ouvindo você" sem ouvir; ou retoma, ou encerra com mensagem correta; o servidor fecha a linha (`ended_at` preenchido) |
| F-18 | **Rota de áudio.** Conectar e desconectar AirPods no meio; alto-falante; botão de silêncio ligado | O áudio segue para o destino certo, o microfone certo capta, sem perder a ligação |
| F-19 | **Permissão e consentimento (após implementar).** Primeira abertura | Tela de consentimento antes do primeiro "ligar" (gravação, transcrição, IA, provedores); recusar impede a ligação |

### B2. Testes de caos (em staging, nunca em produção)

Cada teste: **hipótese**, **como provocar**, **esperado**, **aprovado quando**. Ligar de um aparelho com o build `preview` apontado ao staging e acompanhar o log do serviço no Render.

| ID | Como provocar | Esperado | Aprovado quando |
|----|---------------|----------|-----------------|
| **B2.1a** Supabase fora (URL inválida) | No staging, trocar `VITE_SUPABASE_URL` por um host inexistente e redeployar. Ligar | O servidor sobe (verificar: se não subir, anotar, pois impede qualquer ligação). Servidor sem cache: todo turno responde a frase "estou indisponível agora" em até cerca de 2,5 s (1,5 s do prazo mais o resto); a ligação **não cai**; gravações falham com `voz: falha ao gravar métrica` e `causeCode` de rede | Ligação não cai; a pessoa ouve uma explicação em até 3 s a cada fala; nenhum silêncio acima de 4 s; o log mostra as falhas sem dados pessoais |
| **B2.1b** Supabase com chave inválida | Mesmo teste com `SUPABASE_SERVICE_ROLE_KEY` errada (falha com erro de autorização, não de rede) | Idem; diferença no log (`code` do PostgREST, não `causeCode`) | Idem |
| **B2.1c** Supabase some com cache quente | Local (`pnpm voice:dev` com `VOICE_SKIP_ENGINE_SYNC=1` e engine próprio): iniciar a ligação, e então bloquear o host do Supabase (por exemplo, entrada em `/etc/hosts` apontando para `0.0.0.0`) no meio da ligação | Os próximos turnos usam a versão em cache por 60 s mais 10 s de tolerância; a ligação segue | Sem silêncio acima de 4 s durante a janela de cache; depois do vencimento, o comportamento vira o de B2.1a, sem queda |
| **B2.2** Latência simulada | Celular: Ajustes, Desenvolvedor, Network Link Conditioner (perfis "Very Bad Network" e "3G") **(a verificar que a opção aparece no iOS usado)**. Servidor: proxy de atraso (por exemplo `toxiproxy`) à frente do Supabase e da OpenAI em execução local | Leituras do caminho da fala respeitam o prazo de 1,5 s; a busca de conhecimento respeita 2,5 s; a pessoa ouve a frase de espera de 3,5 s quando o texto atrasa | Nenhum turno sem áudio por mais de 15 s; `knowledge_ms` limitado perto de 2500; sem queda por latência do servidor |
| **B2.3** Anthropic com chave inválida | No staging, `ANTHROPIC_API_KEY` errada. Ligar e falar | Saudação funciona (não usa o modelo). Em cada turno o modelo falha: **com a guarda nova**, o Guia fala uma frase de recuperação logo após o erro e não fica mudo. **Hoje** (sem a guarda): mudo. Este teste mede a guarda | Em 100% dos turnos, áudio do Guia em até 15 s (frase de espera aos 3,5 s ou recuperação no erro); a ligação não cai; `voice_call_turns.error_code` preenchido; o log `voz: falha ao responder` aparece |
| **B2.3b** Anthropic lento | Sem chave inválida: usar o proxy de atraso à frente da API da Anthropic na execução local | A frase de espera sai aos 3,5 s; a resposta real segue depois sem duplicar nem atropelar a frase | Frase de espera audível uma vez por turno lento; sem fala repetida |
| **B2.3c** OpenAI inválida | `OPENAI_API_KEY` errada; pergunta que usa a base | O Guia responde sem a base, sem dizer que falhou (`KNOWLEDGE_UNAVAILABLE_RESULT.message`); log `searchKnowledge { failed: true }` | Resposta em tempo normal; nenhuma menção técnica |
| **B2.3d** ElevenLabs inválido | Staging com `ELEVENLABS_API_KEY` errada: (1) com sincronização de engine; (2) com `VOICE_SKIP_ENGINE_SYNC=1` | (1) O serviço não sobe (falha de `ensureEngine`); o deploy falha e o antigo permanece. (2) Sobe, e `/session` devolve 500 | Comportamento registrado; define a ação do item "ElevenLabs fora ao subir" do mapa |
| **B2.4** Rede some no meio | Durante a ligação: Wi-Fi desligado; Wi-Fi para 4G (desligar o Wi-Fi com 4G ativo); modo avião por 5 s e por 30 s; sair do alcance | Registrar: o áudio retoma sozinho? em quanto tempo? se cai, o que o app mostra e em quanto tempo? o servidor fecha a ligação? | Em no máximo 15 s: ou o áudio volta, ou o app mostra que a ligação caiu com "Ligar de novo"; nunca fica "Ouvindo você" por tempo indefinido; a linha no banco fecha (`dropped`) sem virar `call_never_closed` |
| **B2.5** Ligação longa de 30 min | Conversa contínua de 30 min (roteiro com perguntas variadas) em um aparelho, tela desbloqueada e outra com bloqueio automático ativo; medir bateria e temperatura. Acompanhar a memória do serviço no Render | Latência não degrada: comparar `first_text_ms` por faixa de `turn_index` (consulta C1.8); memória do servidor estável; a transcrição inteira é salva no fim | Sem queda; p90 do último terço da ligação até 20% acima do primeiro terço **(proposta, calibrar)**; consumo de bateria registrado (% em 30 min); sem alerta de memória |
| **B2.6** Ligações simultâneas | 5 ligações ao mesmo tempo, depois 10 (**medir o limite do plano do ElevenLabs antes**). Mistura de 2 a 3 aparelhos reais e navegadores automatizados (Playwright, Chromium com microfone falso: `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<áudio de fala em pt-BR>`) apontados ao `guia-web` do staging | Servidor estável; cada ligação recebe respostas independentes; sem mistura de transcrições (`conversation_id` por linha); o p90 não explode | 5 simultâneas: 0 quedas e p90 de `first_text_ms` dentro de 20% do p90 de ligação única. Registrar CPU e memória do Render e o ponto em que algo piora. Lembrar: a partir de 10 sessões por hora no mesmo IP o servidor devolve 429 (usar redes diferentes) |
| **B2.7** Deploy no meio da ligação | Com 3 ligações ativas em staging, disparar **Manual Deploy** (e, em outra rodada, um `git push` que passe no `buildFilter`) | Com a drenagem implementada: sessões novas são recusadas ou vão para a instância nova; as abertas terminam de forma controlada; o log mostra `voz: ligações encerradas no desligamento { closedCalls, drained: true }` | Nenhuma linha fica aberta; transcrições salvas; o app mostra queda com "Ligar de novo"; uma ligação nova funciona em até 60 s depois do início do deploy; **zero** `call_never_closed` |
| **B2.8** Reinício entre `/session` e `/bind` | Chamar `/session`, reiniciar o serviço, só então chamar `/bind` | `404 Sessão não encontrada` (estado em memória) | App mostra erro e "Ligar de novo" funciona; documentado como janela conhecida |
| **B2.9** Limite de uso | Rodar o teste do doc de deploy (61 chamadas ao `/api/voice/history`) e abrir o app em 4G | 60 vezes `400` e a última `429`; o app em 4G **não** recebe 429 | Confirma que `cf-connecting-ip` chega ao servidor (senão todos dividem uma cota) |
| **B2.10** Rollback | No staging, fazer um deploy ruim de propósito e reverter pelo painel (Deploys, Rollback) | Instância antiga volta sem rebuild; o engine segue válido | Tempo total registrado (meta: menos de 10 min); depois, `git revert` por PR |

### B3. Critério de aprovação geral (portão para sair do interno)

Todos os itens abaixo ao mesmo tempo, contados **depois da última correção** (qualquer falha reinicia a contagem):

- [ ] **20 ligações seguidas** de teste em aparelho real, cada uma com pelo menos 3 min e 6 trocas de fala, em pelo menos 2 redes (Wi-Fi e 4G) e 2 iPhones: **0 quedas**, **0 mudos**, **0 silêncios percebidos acima de 4 s**, saudação em até 6 s em todas.
- [ ] Todas as 20 com linha em `voice_calls` com `ended_at` e transcrição, e nenhuma `call_never_closed`.
- [ ] Em produção, p90 de `first_text_ms` do conjunto de teste até 3000 ms e nenhum `turn_error` não explicado.
- [ ] Testes B2.1, B2.3, B2.4, B2.5, B2.6 (5 simultâneas) e B2.7 aprovados.
- [ ] Testes automatizados verdes (`pnpm test` do servidor, incluindo `with-timeout`, `voice-knowledge-tool`, `voice-call-tracker`, `voice-reply`) e a guarda anti-silêncio e a drenagem com testes próprios. Nesta análise **não** rodei a suíte: confirmar.
- [ ] Defeitos abertos: nenhum P0; P1 com decisão do dono registrada.

### B4. Dispositivos

| Dimensão | Cobertura mínima | Motivo |
|----------|------------------|--------|
| iPhone novo, iOS atual | 1 aparelho | Caminho principal |
| iPhone com iOS uma versão atrás | 1 aparelho | Regressões de áudio entre versões |
| iPhone mais antigo suportado, tela pequena (por exemplo SE) | 1 aparelho | Layout, CPU, bateria. O React Native 0.88 declara iOS 15.1 como mínimo (`helpers.rb`); confirmar o mínimo do Expo SDK 58 e do LiveKit no build |
| Acessórios | AirPods (ou outro Bluetooth), fone com fio, alto-falante | Rota de áudio (F-18) |
| Estados do sistema | Modo de economia de energia, Não Perturbe/Foco, bateria abaixo de 20%, armazenamento quase cheio | Throttling e interrupções |
| Redes | Wi-Fi doméstico, 4G/5G, rede fraca (Link Conditioner), troca no meio | B2.4 |
| iPad | Só se `supportsTablet` ficar `true` | Decisão pendente (A3) |
| Android | Fora do lançamento por decisão do dono | Se entrar, repetir B1 em 2 aparelhos reais |
| Expo Go (WebView) | 1 aparelho, só para a equipe | Não é distribuição pública |

---

## C. Observabilidade mínima

Princípio: começar simples, com o que já existe (RPCs e logs do Render), e acrescentar automação só onde olhar à mão não basta. **Hoje não existe nenhum alerta configurado.**

### C1. Consultas diárias (5 minutos, uma pessoa)

Rodam com `psql "$DATABASE_URL"` como no `voice-analytics.md`. Em todas, excluir os telefones de teste (`caller_phone not like '550000000%'`) quando a consulta tocar `voice_calls`. As RPCs não filtram telefone: depois de cada bateria de testes, limpar as linhas de teste (B0) ou olhar só a janela anterior ao teste.

| # | Consulta | Quando agir |
|---|----------|-------------|
| C1.1 | `select * from public.voice_daily_summary(now() - interval '14 days', now());` | `pct_dropped` ou `pct_error` acima do limite da fase (E); `first_text_p90_ms` acima de 3000; `duration_p90_s` muito acima do esperado (ligação esquecida) |
| C1.2 | `select kind, occurred_at, conversation_id, turn_index, duration_s, first_text_ms, error_code from public.voice_anomalies(now() - interval '7 days', now()) order by occurred_at desc;` | Qualquer `call_never_closed` (servidor caiu), `turn_error` repetido, `day_slow_p90`. **Por onde começar** |
| C1.3 | Consulta 7 do analytics (ligações com menos de 15 s) | Muitas ligações curtas logo após a saudação: pessoa desistiu ou o áudio falhou |
| C1.4 | Consulta 9 do analytics (mesma pessoa liga de novo em menos de 10 min depois de queda) | Sinal direto de frustração; ver também o limite de 6 sessões por telefone por hora |
| C1.5 | Consulta 6 do analytics (quedas por plataforma e hora) | Concentração em um horário aponta para deploy; em uma plataforma, para o app |
| C1.6 | Consulta 4 do analytics (com e sem busca de conhecimento) | `avg_knowledge_ms` perto de 2500: a busca está estourando o prazo |
| C1.7 | Por erro de turno: `select error_code, count(*) from public.voice_call_turns where started_at >= now() - interval '24 hours' and error_code is not null group by 1 order by 2 desc;` | `no_active_version` (Supabase), nomes de erro da API (Anthropic): causa nomeada no mesmo dia |
| C1.8 | Latência por posição do turno: `select width_bucket(turn_index, 0, 60, 6) as faixa, count(*) as turnos, percentile_cont(0.9) within group (order by first_text_ms) as p90_ms from public.voice_call_turns where started_at >= now() - interval '7 days' and first_text_ms is not null group by 1 order by 1;` | O p90 sobe nas faixas altas: a ligação degrada com o tamanho do histórico |
| C1.9 | Saúde da abertura (tabela do log): sessões criadas versus ligações abertas, a partir de contadores do log (ver A4) | Razão abaixo de 90%: pessoas pedem ligação e não conectam |

### C2. Alertas a criar

Limites são **propostas iniciais** e devem ser calibrados com as 20 ligações de teste e a primeira semana do grupo pequeno. Y = 3000 ms, igual ao limiar padrão de `voice_slow_turns` e `voice_anomalies`, abaixo da frase de espera de 3,5 s.

| ID | Alerta | Gatilho (proposta) | Onde configurar | Prio |
|----|--------|--------------------|-----------------|------|
| AL-01 | Servidor fora | `GET /healthz` sem 200 por 2 verificações seguidas de 1 min | Monitor externo (UptimeRobot, Better Stack ou similar) com aviso por e-mail e WhatsApp. O Render também deve notificar falha de deploy e serviço fora (Workspace Settings, Notifications **(a verificar a tela)**) | P0 |
| AL-02 | **Ligação de fumaça** | A cada 15 min, uma ligação sintética completa em staging e, no horário de pico de produção, em produção: `POST /api/voice/session`, abrir o WebSocket, enviar uma fala e esperar áudio ou texto de resposta. `/healthz` sozinho não vê Anthropic, ElevenLabs ou Supabase quebrados | Script agendado (por exemplo GitHub Actions `schedule`, já existe `.github/workflows/pipeline.yml` neste repo). Custa uma ligação por execução: definir frequência com o orçamento | P0 |
| AL-03 | Queda acima de X% | Nos últimos 60 min, com pelo menos 5 ligações fechadas: `(dropped + error) / total > 10%`. Diário: acima de 5%. Desconsiderar o horário de deploys | Script agendado (GitHub Actions) com a `service_role` em secret do repositório, executando a consulta e avisando por e-mail/WhatsApp. Cuidado: `dropped` também aparece quando a pessoa fecha o app sem tocar em Encerrar; olhar a tendência, não um valor isolado | P0 |
| AL-04 | p90 de primeiro texto acima de Y | Em 15 min, com pelo menos 10 turnos: `p90(first_text_ms) > 3000`. Qualquer turno acima de 10 s | Mesmo script (consulta sobre `voice_call_turns`) | P0 |
| AL-05 | Erros de turno | Mais de 5% dos turnos em 1 h com `error_code`; **qualquer** `no_active_version` | Mesmo script | P0 |
| AL-06 | Ligação nunca fechada | Qualquer `call_never_closed` (aberta há mais de 2 h) | Mesmo script (`voice_anomalies`) | P1 |
| AL-07 | Saldo do ElevenLabs | Aviso em 30% restantes e em 10% restantes | Alerta de uso/saldo do próprio ElevenLabs, se existir; senão conferência semanal manual no painel; verificar na documentação do ElevenLabs se há consulta de saldo por API **(a verificar)** | P0 |
| AL-08 | Limites de gasto Anthropic e OpenAI | Limite mensal definido e aviso em 80% | Console de cada provedor (Billing, limites de uso) | P0 |
| AL-09 | Cota de sessões | Consumo do teto global de 300 por hora acima de 80% (240) | Contador por log de `/session` 200 (A4) | P1 |
| AL-10 | Reinício ou memória do serviço | Reinício fora de deploy; memória acima de 80% por 10 min | Notificações e Metrics do Render **(a verificar o que o plano oferece)** | P1 |
| AL-11 | Ninguém ligou | Zero ligações em 24 h nas fases com público conhecido (dia útil) | Mesmo script | P1 |
| AL-12 | Falha de gravação | Mais de 5 linhas `voz: falha ao gravar métrica` em 10 min | Busca nos logs do Render; automatizar só se o plano oferecer fluxo de logs | P2 |

Linhas de log que existem hoje e servem de busca no Render: `voz: turno`, `voz: searchKnowledge`, `voz: falha ao gravar métrica`, `voz: falha ao responder`, `voz: erro no Speech Engine`, `voz: ligação sem pessoa vinculada`, `voz: leitura da versão ativa falhou`, `voz: leitura da memória demorou ou falhou`, `voz: limite de sessões atingido`, `voz: ligação salva`, `voz: ligações encerradas no desligamento`. O Render guarda logs por tempo limitado **(a verificar)**: copiar para a nota do incidente o trecho relevante na hora.

### C3. Quem olha e quando

Preencher os nomes antes do grupo pequeno. Hoje o documento não sabe quem são.

| Rotina | Quem | Quando | O que faz |
|--------|------|--------|-----------|
| Consultas C1.1 a C1.5 e C1.7 | Dev responsável: ____ | Todo dia útil até 10h, e duas vezes ao dia nos 3 primeiros dias de cada etapa (E) | Registra os números na nota do projeto; abre defeito para qualquer anomalia |
| Revisão semanal (C1.6, C1.8, custos, saldo ElevenLabs, Anthropic, OpenAI) | Dono do produto: ____ e dev: ____ | Segunda-feira | Decide ajustes de limite, de persona, de plano |
| Plantão de alertas AL-01 a AL-05 | Dev de plantão: ____ (e reserva: ____) | Janela em que há público (definir, por exemplo 8h às 23h) durante as 2 primeiras etapas; depois, definir regime | Reconhece em 15 min; decide entre corrigir, reverter (D) ou pausar |
| Depois de cada deploy ou `eas update` | Quem fez o deploy | 30 min após | Faz uma ligação de fumaça manual e olha C1.2 |
| Incidente | Dev de plantão + dono | Na hora | Nota do incidente: horário, o que o usuário viu, causa, tempo até resolver, o que muda |

Severidade e meta de resposta (proposta): **SEV1** ninguém consegue ligar ou Guia mudo para todos: reconhecer em 15 min, mitigar ou reverter em 60 min. **SEV2** parte dos usuários afetada ou lentidão alta: no mesmo dia. **SEV3** estético ou raro: semana seguinte.

---

## D. Checklist de go-live

Marcar só com evidência (link, captura ou consulta). Os itens P0 são condição para sair do interno; os P1, para o público geral.

### D1. Produto e identidade

- [ ] **P0** Textos do app coerentes com a flag. Hoje `VOICE_PHONE_DATA_ENABLED=false` (`render.yaml`) faz o Guia tratar toda ligação como a primeira e pedir o tipo de novo, e "Ver histórico" fica sempre vazio, mas a tela de fim diz "Sua conversa ficou salva... o Guia continua de onde vocês pararam" (`App.tsx`). Escolher: **(A)** lançar sem memória, trocando o texto e escondendo "Ver histórico"; ou **(B)** só lançar depois do OTP. Recomendação: (A) nas etapas 1 e 2, e (B) antes do público se a memória for promessa de produto
- [ ] **P0** **Telefone verificado (OTP)** antes de ligar `VOICE_PHONE_DATA_ENABLED=true`, com o servidor validando a prova no `/session` e no `/history` em vez de confiar no telefone enviado. Mudar o valor no `render.yaml` (trocar só no painel é desfeito na próxima sincronização)
- [ ] **P1** Resultado do teste do Eneagrama gravado: hoje nenhum fluxo grava `assessments`/`assessment_results` nem consentimento `ai_memory`, então `voice_caller_assessment` devolve zero linhas para todos (`voice-analytics.md`). Sem isso, o Guia sempre pergunta o tipo, e ligar a flag só entrega memória de conversa
- [ ] **P0** `LEGAL_DOCS_APPROVED=true` (`src/features/legal/legal-docs.ts`) só com `pg_cron` agendado e verificado (`voice_purge_expired`), OTP e Mapas em produção, e os marcadores `[PENDENTE: ...]` de `docs/legal/` resolvidos: sem isso a Política descreve como fato o que o sistema ainda não cumpre
- [ ] **P0** O Guia declara que é uma IA (F-08) e a saudação ou a tela de consentimento deixa isso claro
- [ ] **P1** Normalização do telefone corrigida para o DDD 55 (F-10)
- [ ] **P1** Queda separada de encerramento na tela do app; texto honesto
- [ ] **P1** Mensagem própria para 429 e para falta de microfone
- [ ] **P1** Botão desabilitado durante "Chamando..." (F-11)
- [ ] **P1** `supportsTablet` decidido

### D2. Privacidade e LGPD

- [ ] **P0** Tela de consentimento antes da primeira ligação: gravação e transcrição, uso de IA, provedores envolvidos (ElevenLabs, Anthropic, OpenAI, Supabase) e transferência internacional. Hoje o servidor grava a transcrição de **toda** ligação em `voice_call_transcripts` independentemente de consentimento e da flag de telefone
- [ ] **P0** Base legal e texto validados por jurídico (a doc registra "pendentes de validação jurídica"; a conversa é dado pessoal sensível, ADR 0007)
- [ ] **P0** Política de privacidade publicada em URL pública (também exigida para o envio à App Store)
- [ ] **P0** **Retenção** definida e implementada: hoje "nada expira". Definir prazo para `voice_calls`, `voice_call_turns` e `voice_call_transcripts` e criar a rotina de expurgo
- [ ] **P0** Processo de direitos do titular: pedido pelo suporte (WhatsApp) e exclusão com `delete from public.voice_calls where caller_phone = '<dígitos>'` (cascata), com prazo de atendimento e registro. Ainda não existe a RPC de admin com motivo e `audit_log` para leitura excepcional
- [ ] **P1** Configurações de retenção e treinamento nos provedores conferidas (ElevenLabs guarda áudio e transcrição da conversa? Anthropic e OpenAI via API) **(a verificar em cada conta)**
- [ ] **P1** Respostas de privacidade para a App Store (dados coletados: nome, telefone, áudio/conteúdo) coerentes com o que o servidor grava
- [ ] **P1** Logs do Render sem dado pessoal: o código só registra `conversationId`, nomes de erro e métricas. Conferir uma amostra real depois do teste

### D3. Custos e limites

- [ ] **P0** **Plano pago do ElevenLabs** e créditos suficientes para o pior caso da etapa; **alerta de saldo** ativo (AL-07); limite de ligações simultâneas do plano conhecido
- [ ] **P0** Limite mensal e alerta na Anthropic e na OpenAI (AL-08)
- [ ] **P0** **Limites de uso** revisados com números reais: 10 por IP, 6 por telefone, 300 global por hora (constantes no topo de `voice-server.ts`). Decisão registrada sobre o teto global como disjuntor de custo e risco de negação de serviço
- [ ] **P1** Duração máxima da ligação decidida e implementada (ou risco aceito por escrito)
- [ ] **P1** Estimativa de custo por ligação de 5 min a partir dos testes, e custo do mês no cenário da etapa 3

### D4. Infraestrutura e operação

- [ ] **P0** `guia-voz` em produção com `/healthz` 200, as duas migrations de `supabase/migrations/2026121900*` aplicadas e engine próprio (sem o ID do ngrok)
- [ ] **P0** **Deploy só fora do horário** com regra escrita: janela permitida ____, quem aprova ____, aviso prévio ____. Lembrar que qualquer merge em `src/features/voice`, `src/features/agent`, `src/integrations` ou nas dependências dispara deploy automático (`buildFilter`), e que `eas update` também é deploy
- [ ] **P0** **Rollback testado** (B2.10) por quem vai operar, com o tempo medido, e o passo de `git revert` por PR depois do rollback no painel
- [ ] **P0** Drenagem no SIGTERM e guarda anti-silêncio entregues, revisadas e com B2.3 e B2.7 aprovados
- [ ] **P0** Staging criado (B0) e usado nos testes de caos
- [ ] **P1** Regra para o `ensureEngine` quando o ElevenLabs falha ao subir (A1)
- [ ] **P1** Maneira de pausar novas ligações em um incidente (hoje só limite de uso ou redeploy): por exemplo uma variável que faz `/session` responder 503 com mensagem de manutenção, e o app mostra essa mensagem
- [ ] **P1** Domínio próprio para o servidor, para a URL embutida no app sobreviver a uma troca de serviço (a URL entra no build)
- [ ] **P2** Plano para mais de uma instância (hoje estado em memória; doc proíbe)

### D5. Chaves e segredos

- [ ] **P0** **Rotação das chaves que passaram pelo chat**: `ELEVENLABS_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, e o token do ngrok. Ordem: criar a nova, colocar no Render (redeploy: fora do horário), fazer a ligação de fumaça, revogar a antiga. Para o Supabase, conferir o método de rotação do projeto: trocar a chave de serviço pode afetar as chaves publicáveis do site **(a verificar)**. Confirmar que o engine do ElevenLabs continua acessível com a chave nova
- [ ] **P0** Busca por vazamento no histórico dos dois repositórios (`git log -S` com o prefixo de cada chave, sem imprimir o valor) e conferência de que `.env.local` nunca foi commitado
- [ ] **P1** `.env.local` das máquinas de desenvolvimento não usa a `service_role` de produção para testes de caos
- [ ] **P1** Engine antigo do ngrok removido no ElevenLabs e domínio/túnel do ngrok desativados depois do corte

### D6. App e distribuição (iOS)

- [ ] **P0** `eas.json`: `production` aponta para a URL do Render (hoje ngrok) e `preview` para o staging (hoje sem variável). Novo build, não OTA
- [ ] **P0** B1 inteira aprovada em build real de TestFlight (a voz nativa nunca foi testada)
- [ ] **P0** Decisão sobre segundo plano e tela acesa implementada (F-15, F-16)
- [ ] **P1** **Ícone** da marca no lugar do padrão do Expo (`assets/icon.png`, README do app) e tela de abertura
- [ ] **P1** **Número de suporte** confirmado pelo dono (`EXPO_PUBLIC_SUPPORT_WHATSAPP`, hoje `5548991502150`), com atendimento definido (horário, quem responde, tempo de resposta)
- [ ] **P0** **TestFlight com testadores internos antes de externos**: internos primeiro (E, etapas 0 e 1); externos exigem a revisão beta da Apple
- [ ] **P1** Para a revisão da Apple: o servidor precisa estar no ar e estável durante a análise; notas com um telefone e nome de demonstração; URL da política de privacidade; resposta sobre uso de IA e microfone
- [ ] **P1** Canal e política de `eas update` (quem, quando, teste prévio no `preview`)

### D7. Observabilidade e plantão

- [ ] **P0** AL-01 a AL-05, AL-07 e AL-08 ativos e **disparados de propósito uma vez** para provar que chegam
- [ ] **P0** Consultas C1 rodadas por 3 dias seguidos antes de abrir para o grupo pequeno
- [ ] **P0** Plantão nomeado (C3) e canal de aviso funcionando
- [ ] **P1** Contadores de sessões criadas versus ligações abertas e tempo até a saudação (A4)

---

## E. Rollout em etapas

Os números são propostas; o dono aprova antes de cada avanço. "Queda" e "silêncio" seguem as definições da seção 0, com as consultas C1 filtrando só as pessoas da etapa. Não avançar com menos ligações do que o mínimo: percentual de amostra pequena engana.

| Etapa | Quem | Tamanho e duração mínima | Configuração | Critério para avançar | Critério para recuar ou pausar |
|-------|------|--------------------------|--------------|------------------------|--------------------------------|
| **0. Equipe técnica** | Dev, QA, dono do produto | 2 a 5 pessoas, 3 dias, pelo menos 40 ligações no total, TestFlight **interno** | Produção (Render) com telefones de teste; `VOICE_PHONE_DATA_ENABLED=false` | Portão B3 completo (20 ligações seguidas) + B2 aprovados + D1/D2/D3/D4/D5 em P0 concluídos | Qualquer queda ou mudo sem causa explicada: corrige e **zera** a contagem das 20 |
| **1. Interno ampliado** | Pessoas de confiança, em celulares variados (maior diversidade de aparelhos e redes) | 8 a 15 pessoas, 5 dias, pelo menos 60 ligações, TestFlight **interno** | Igual, com consentimento e política publicados | 0 quedas inexplicadas; taxa de queda (`dropped + error`) até 3%; p90 de `first_text_ms` até 3000 ms; nenhum mudo; ao menos 3 aparelhos/versões diferentes cobertos; defeitos P0 zerados; suporte respondeu todos os contatos | Taxa de queda acima de 10% em 1 h, qualquer mudo reproduzível, falha de privacidade: pausa novos convites, corrige e repete a etapa |
| **2. Grupo pequeno** | Público real convidado, **externo** (revisão beta da Apple) | 30 a 50 pessoas, 7 dias, pelo menos 100 ligações e 30 pessoas distintas | Alertas AL-01 a AL-12 ativos; plantão no horário de uso; cota global de 300/h como freio natural | Queda até 3% e p90 até 3000 ms durante 7 dias seguidos; 0 incidentes SEV1; nenhuma reclamação de privacidade; saldos e custo por ligação dentro do orçado; um deploy e um rollback reais feitos fora do horário sem incidente; OTP pronto **se** a promessa de memória for entrar | SEV1, taxa de queda acima de 10% por 1 h, saldo do ElevenLabs abaixo de 10%: pausa convites e investiga. Alerta de privacidade: pausa tudo |
| **3. Público** | Convites ampliados em degraus: 100, 300, depois aberto | Cada degrau com pelo menos 3 dias estáveis; primeira versão na App Store sem liberação por fases (a Apple só faz por fases em atualizações), então o controle é por convite e pelo teto de sessões | Mesmos alertas; plano de custos do mês; decisão sobre memória (OTP) já tomada | Cada degrau repete os critérios da etapa 2; o dono assina o avanço | Mesmos gatilhos; recuar o degrau anterior (reduzir convites ou o teto de sessões) antes de qualquer correção arriscada |

Regras durante todas as etapas:

- Nenhum deploy do servidor nem `eas update` em horário de uso. Exceção só para correção de SEV1, com plantão acompanhando.
- Mudança de persona ou de versão ativa do agente (admin) também é mudança de produção: avisar o plantão e olhar a consulta 5 do analytics (regressão por versão do agente) no dia seguinte.
- Todo incidente gera nota com causa, impacto e ação preventiva; ação P0 vira item deste checklist.
- Cada etapa só começa depois de os testes que falharam na anterior serem repetidos e aprovados.

---

## Defeitos conhecidos hoje (para abrir como itens)

| ID | Defeito | Onde | Prio |
|----|---------|------|------|
| D-01 | Tela de fim promete memória e histórico que a flag desligada não entrega | `App.tsx` (tela "ended") versus `render.yaml` | P0 |
| D-02 | Erro do modelo deixa o Guia mudo (só log) | `voice-server.ts`, `catch` de `onTranscript` (em correção) | P0 |
| D-03 | `eas.json` aponta para o ngrok e `preview` não tem URL | `eas.json` | P0 |
| D-04 | Negação de microfone no iOS cai em "A ligação caiu" | `use-mentor-call.ts` (`requestMicrophone` vazio), `create-mentor-call.ts` | P0 |
| D-05 | Sem tratamento de segundo plano, tela bloqueada, interrupção de áudio e rede | `app.json`, app inteiro (sem `AppState`, `NetInfo`, `expo-keep-awake`) | P0 |
| D-06 | Transcrição gravada de toda ligação sem consentimento; sem retenção | `voice-calls.repository.server.ts` (`closeCall`) | P0 |
| D-07 | Falhas de início de ligação não deixam rastro no banco | `voice-server.ts` (`pendingSessions`) | P1 |
| D-08 | `ensureEngine` derruba o processo se o ElevenLabs falhar ao subir | `voice-server.ts` | P1 |
| D-09 | Normalização do telefone erra para o DDD 55 | `App.tsx` (`digits.startsWith("55")`) | P1 |
| D-10 | Queda aparece como "Ligação encerrada, conversa salva" | `create-mentor-call.ts` (`onDisconnect`) | P1 |
| D-11 | Sem guarda contra toque duplo | `create-mentor-call.ts` (`start`) | P1 |
| D-12 | Sem duração máxima de ligação; histórico do modelo cresce na ligação | `voice-session.ts` (`buildModelTurns`) | P1 |
| D-13 | Retentativa de escrita inexistente: queda curta de rede perde as métricas da ligação | `voice-call-tracker.server.ts` | P1 |
| D-14 | Sem staging e sem maneira de pausar novas ligações | `render.yaml` | P1 |
