# Deploy do servidor de voz no Render

Dois serviços, criados de uma vez pelo `render.yaml` da raiz (Blueprint):

| Serviço    | Tipo                                                 | Repo                   | O que é                                                                       |
| ---------- | ---------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| `guia-voz` | Web Service (Docker, Node 24, `virginia`, `starter`) | `heart-path-finder-07` | API `/api/voice/*`, WebSocket `/ws` e `GET /healthz`                          |
| `guia-web` | Static Site                                          | `The-Self-MAP-APP`     | Página web do app (export do Expo), abre na WebView do Expo Go e no navegador |

O serviço `guia-web` usa o campo `repo:` do Blueprint, então um único `render.yaml` cria os dois. O Render precisa de acesso aos dois repos (a conta já está ligada ao GitHub).

## Antes de começar

- O `render.yaml` e o `Dockerfile` precisam estar na `main`: o `guia-voz` tem `branch: main` no Blueprint, então o Render sempre builda a `main`. **Crie o Blueprint depois do merge do PR** que traz esses arquivos.
- O repo do app precisa ter, na `main`, o código com `EXPO_PUBLIC_WEB_APP_URL` e o `package-lock.json` atual. O Render clona a branch padrão desse repo.
- Não use o `ELEVENLABS_SPEECH_ENGINE_ID` do `.env.local`: aquele engine aponta para o ngrok. Usá-lo no Render desviaria as ligações do servidor local para o Render. A produção ganha um engine novo (passo 3).

## 1. Criar o Blueprint

1. Painel do Render, **New**, **Blueprint**, escolha o repo `heart-path-finder-07`. O formulário pede nome e **branch do repo a vincular** (de onde o `render.yaml` é lido): deixe `main`.
2. O Render lista `guia-voz` e `guia-web` e pede os valores das variáveis `sync: false`. Preencha só os nomes abaixo.
3. **Apply**.

> Testar antes do merge: o formulário aceita escolher outra branch (por exemplo `feat/voice-render-deploy`), mas ela só define de onde o `render.yaml` é lido. O `guia-voz` continua com `branch: main` do arquivo e, antes do merge, a `main` não tem `Dockerfile`, então o build falha. Para um teste antes do merge, troque `branch: main` por `branch: feat/voice-render-deploy` só nessa branch e volte para `main` antes do merge. Sem essa troca, espere o merge.

Render só pede os valores `sync: false` nesta criação. Para trocar um valor depois, ou acrescentar uma variável nova, use **Environment** no serviço.

### Variáveis para colar no `guia-voz`

| Variável                        | De onde vem                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Supabase, Project Settings, API (mesmo projeto do `.env.local`)                               |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase, Project Settings, API (chave publishable/anon)                                      |
| `SUPABASE_SERVICE_ROLE_KEY`     | Supabase, Project Settings, API (service role; segredo)                                       |
| `ANTHROPIC_API_KEY`             | Console da Anthropic, API keys                                                                |
| `OPENAI_API_KEY`                | Painel da OpenAI, API keys (só embeddings da base de conhecimento)                            |
| `ELEVENLABS_API_KEY`            | ElevenLabs, API keys                                                                          |
| `ELEVENLABS_SPEECH_ENGINE_ID`   | **Deixe em branco** agora; o ID vem do primeiro deploy (passo 3)                              |
| `PUBLIC_WS_URL`                 | `wss://guia-voz.onrender.com/ws` (confirme a URL real do serviço, ver o aviso abaixo)         |
| `VOICE_ALLOWED_ORIGINS`         | `https://guia-web.onrender.com` (URL real do `guia-web`, sem barra final)                     |
| `VOICE_PHONE_DATA_ENABLED`      | `true` (decisão do dono: memória e histórico ligados; ver "Memória e histórico por telefone") |
| `VOICE_PHONE_HASH_KEY`          | **O dono cria**: `openssl rand -hex 32` (mínimo 32 caracteres). Segredo, só no painel         |
| `VOICE_CALLS_PAUSED`            | Em branco (ou `false`). `true` pausa ligações novas (ver "Pausar novas ligações")             |

Já vêm no Blueprint, não precisa colar:

| Variável                  | Valor              | Para quê                                                             |
| ------------------------- | ------------------ | -------------------------------------------------------------------- |
| `NODE_ENV`                | `production`       | Em produção o CORS nega o que não estiver em `VOICE_ALLOWED_ORIGINS` |
| `VOICE_TRUSTED_IP_HEADER` | `cf-connecting-ip` | De onde vem o IP real do cliente nos limites de uso                  |

A porta (`PORT`) é injetada pelo Render (padrão `10000`) e o servidor lê essa variável; o `EXPOSE` do `Dockerfile` é só documentação. O Node 24 vem da imagem base (`node:24-slim`), então não existe `NODE_VERSION` neste serviço (resolve o aviso de ML-DSA do Speech Engine).

O Render entrega as variáveis do serviço ao container em tempo de execução. Elas também viram build args, mas o `Dockerfile` não declara nenhum `ARG`, então nenhum segredo entra nas camadas da imagem.

Opcionais: `VOICE_WEB_DIR` (não definir no Render; a página vai no `guia-web`) e `VOICE_SKIP_ENGINE_SYNC=1` (só teste local, ver o fim).

> Se o nome `guia-voz` ou `guia-web` já estiver ocupado no Render, a URL ganha um sufixo (`guia-voz-ab12.onrender.com`). Nesse caso, depois de criar: corrija `PUBLIC_WS_URL` e `VOICE_ALLOWED_ORIGINS` no painel do `guia-voz`, e `EXPO_PUBLIC_VOICE_API_URL` no `guia-web` (Environment, depois **Manual Deploy**; ele é lido na hora do build).

`guia-web` leva `EXPO_PUBLIC_VOICE_API_URL` e `EXPO_PUBLIC_SUPPORT_WHATSAPP` direto do Blueprint (não são segredos).

Se a tela do Blueprint não aceitar `ELEVENLABS_SPEECH_ENGINE_ID` vazio, apague essa variável do `render.yaml` na branch, crie o Blueprint e adicione a variável depois, no passo 3.

## Docker e deploy automático

O `guia-voz` roda de uma imagem Docker (`Dockerfile` na raiz, `runtime: docker` no Blueprint).

| Item              | Como está                                                                                                                                                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Imagem            | `node:24-slim` (Debian/glibc; alpine quebraria os binários do `@ffmpeg-installer`), multi-stage: `pnpm install --frozen-lockfile --prod` via corepack, depois runtime só com `node_modules`, `package.json`, `tsconfig.json` e `src/features/{voice,agent}` + `src/integrations` |
| Processo          | `node --import tsx src/features/voice/voice-server.ts` como PID 1, usuário `node` (não root). O SIGTERM chega direto ao servidor e a drenagem roda (ver "Deploy com drenagem"); `pnpm` ou o CLI do `tsx` no meio atrasariam o sinal                                              |
| Contexto do build | `.dockerignore` em lista de permissão: só entra o que o `Dockerfile` copia. `.env*`, `.git`, `supabase/`, docs, testes e o site nunca vão para a imagem                                                                                                                          |
| Deploy automático | `branch: main` + `autoDeployTrigger: commit`: cada commit na `main` (só chega por merge de PR) rebuilda e troca a instância                                                                                                                                                      |
| Filtro de build   | `buildFilter` só dispara com mudança em `src/features/voice`, `src/features/agent`, `src/integrations`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `Dockerfile`, `.dockerignore` e `tsconfig*.json`. Mudar o site, docs ou `supabase/` não redeploya o servidor    |
| Health check      | `healthCheckPath: /healthz`. O novo deploy só recebe tráfego depois de responder 200                                                                                                                                                                                             |

Se um dia o `Dockerfile` precisar de outra pasta de `src/`, acrescente em três lugares: `COPY` do `Dockerfile`, lista do `.dockerignore` e `buildFilter.paths` do `render.yaml`. Confira o fecho de imports do `voice-server.ts` antes.

Mudanças no próprio `render.yaml` (variáveis, plano) são aplicadas pelo Blueprint na próxima sincronização, com a branch vinculada à `main`.

### Rollback

1. Painel do Render, `guia-voz`, **Deploys**.
2. No último deploy bom, **Rollback**, depois **Rollback to this deploy**. O Render sobe uma instância nova com o artefato daquele deploy, sem rebuildar.
3. O rollback não desfaz o Git: a `main` continua com o commit ruim. Reverta o commit por PR (`git revert`) para o próximo deploy não trazer o problema de volta.

Em incidente, desligue o deploy automático em **Settings, Build & Deploy, Auto-Deploy** enquanto investiga; mas o `autoDeployTrigger` do `render.yaml` volta a valer na próxima sincronização do Blueprint, então ajuste também o arquivo por PR.

### Deploy com drenagem

Cada deploy (e rollback) troca a instância, mas **não corta mais as ligações abertas**. Sequência (Render, [zero-downtime deploys](https://render.com/docs/deploys)): a instância nova fica saudável (`/healthz` 200), recebe todo o tráfego novo e, 60 s depois, a antiga recebe SIGTERM.

Ao receber SIGTERM, o servidor antigo:

1. Passa a responder **503** em `POST /api/voice/session` (`{"error":"Estamos atualizando o Guia. Tente de novo em alguns segundos.","retryAfterSeconds":15}` e cabeçalho `retry-after: 15`). Na prática o tráfego novo já está na instância nova; isso cobre quem ainda chegar na antiga.
2. Continua de pé: `/healthz` segue **200** (agora com `"draining":true`), `/api/voice/bind` e o WebSocket das ligações abertas seguem funcionando. Sessão criada nos últimos 30 s e ainda sem vínculo conta como ligação a caminho.
3. Espera as ligações terminarem sozinhas, conferindo a cada 1 s, até o teto de **240 s** (`DRAIN_MAX_MS` em `src/features/voice/domain/drain.ts`).
4. Só então fecha o servidor HTTP, grava o fim do que sobrou como `dropped` (até 5 s, `SHUTDOWN_DRAIN_MS`) e sai.

O `render.yaml` define `maxShutdownDelaySeconds: 300` (máximo permitido pelo Render, padrão 30; sem isso o Render mandaria SIGKILL aos 30 s e a drenagem seria cortada). Os 240 s de teto mais os 5 s de gravação ficam abaixo dos 300 s. Uma ligação que passe de 240 s depois do SIGTERM ainda é cortada e marcada como `dropped`; ligações curtas terminam sozinhas e nada é cortado.

Outras regras:

- Um segundo SIGTERM/SIGINT (ex.: Ctrl-C de novo no `pnpm voice:dev`) sai na hora, sem drenar.
- O deploy leva até ~5 minutos para a instância antiga sumir; é esperado ver duas instâncias nesse período. O estado de sessões e limites é por instância (memória), então os limites de uso recomeçam do zero na nova.
- Segue valendo mergear fora do horário de pico e conferir os logs: `voz: drenando ligações antes de desligar` e `voz: drenagem terminou` (com `remainingCalls`).

### Subida do Speech Engine e health check

Ao subir, o servidor já escuta a porta, mas só fica **pronto** depois de criar/atualizar o Speech Engine no ElevenLabs e anexá-lo. Se o ElevenLabs falhar nesse momento, ele tenta de novo até 5 vezes, com esperas de 3, 7, 15 e 30 s (~55 s; `ENGINE_BOOT_RETRY_DELAYS_MS` em `domain/voice-config.ts`). Configuração inválida (por exemplo `PUBLIC_WS_URL` sem `wss://`) não repete: sai na hora.

Enquanto não está pronto:

- `GET /healthz` responde **503** `{"ok":false,"ready":false,...}`; pronto, responde 200 `{"ok":true,"ready":true,"draining":false,"paused":false}`;
- `POST /api/voice/session` responde 503 "O Guia está iniciando...";
- esgotadas as 5 tentativas, o processo sai com erro (`voz: não foi possível subir o Speech Engine, encerrando`) e o Render marca o deploy como falho.

**O que a documentação do Render confirma** ([Health Checks](https://render.com/docs/health-checks)): o health check HTTP é saudável com qualquer 2xx ou 3xx em até 5 s, e 4xx/5xx é não saudável. Num deploy novo o Render **não roteia tráfego** para a instância nova até todas passarem nos health checks ao mesmo tempo; se isso não acontecer em **15 minutos**, ele cancela o deploy e **continua mandando tráfego para as instâncias antigas** (e avisa pelas notificações). Ou seja: um 503 no boot segura o deploy novo sem derrubar quem está ligando (deploy sem downtime), e o limite de 15 min cobre folgado os ~55 s de tentativas. Numa instância já no ar, falhas repetidas do health check reiniciam a instância; por isso `ready` só volta a ser falso no boot, nunca durante a operação, e a pausa e a drenagem seguem respondendo 200.

## 2. Primeiro deploy

Com o engine vazio, o servidor **cria** um Speech Engine novo em vez de atualizar. O deploy fica saudável normalmente (`/healthz` responde).

## 3. Copiar o ID do engine e fazer o redeploy

1. `guia-voz`, **Logs**. Procure o bloco:
   ```
   voz: Speech Engine CRIADO. Copie o ID abaixo para a variável ELEVENLABS_SPEECH_ENGINE_ID
   voz: ELEVENLABS_SPEECH_ENGINE_ID=<id>
   ```
2. **Environment**, preencha `ELEVENLABS_SPEECH_ENGINE_ID` com o ID, **Save, rebuild, and deploy**.
3. Nos próximos deploys o servidor só **atualiza** esse engine (URL do WebSocket, voz, turnos).

Não apague essa variável: sem ela, cada deploy cria um engine novo e as ligações vão para o último.

## 4. Testar

```sh
BASE=https://guia-voz.onrender.com

# saúde: 200 {"ok":true}
curl -i $BASE/healthz

# CORS: a origem do site estático volta em access-control-allow-origin
curl -i -X OPTIONS $BASE/api/voice/session \
  -H 'Origin: https://guia-web.onrender.com' -H 'Access-Control-Request-Method: POST'

# sessão: 200 com {token, sessionKey} (não cole a saída em lugar nenhum)
curl -s -o /dev/null -w '%{http_code}\n' -X POST $BASE/api/voice/session \
  -H 'content-type: application/json' \
  -d '{"firstName":"Teste","phone":"5500000000000","platform":"web"}'
```

Cada `/api/voice/session` que dá 200 gera um token no ElevenLabs. Faça poucas.

Limite de uso (conferir que o IP certo está sendo lido): o `/api/voice/history` aceita 60 chamadas por hora por IP e responde 400 a um corpo vazio, sem tocar no banco.

```sh
for i in $(seq 1 61); do curl -s -o /dev/null -w '%{http_code} ' -X POST $BASE/api/voice/history \
  -H 'content-type: application/json' -d '{}'; done
```

Esperado: 60 vezes `400` e a última `429`. Depois, abra o app pela rede do celular (4G): a ligação tem que funcionar. Se o 4G também der 429, o `cf-connecting-ip` não está chegando ao servidor e todos dividem uma cota; avise o time antes de abrir o app ao público.

Por fim, abra `https://guia-web.onrender.com` no navegador e ligue.

## Memória e histórico por telefone: ligados no Render

**Decisão do dono: a memória e o histórico ficam LIGADOS no Render** (`VOICE_PHONE_DATA_ENABLED=true`). A variável é `sync: false` no `render.yaml`: quem controla é o painel do Render (**Environment**), e a sincronização do Blueprint não a sobrescreve. Valor exato `true` liga; qualquer outro desliga.

Com a flag ligada:

- `/api/voice/history` devolve os últimos turnos do telefone;
- a ligação carrega a memória das ligações anteriores e o tipo do Eneagrama (quando há resultado de teste e consentimento `ai_memory`).

Só entram ligações com `transcript_consent = true` (filtro no banco, em `voice_recent_turns`). E, na ligação atual, **sem consentimento na sessão** (`consent: true` com `consentVersion`) a memória não é carregada: o Guia trata como primeira conversa e nenhuma transcrição é gravada.

> [!warning] Risco aceito até existir verificação do telefone
> O app envia o telefone **sem login e sem prova de posse**. Enquanto não houver verificação (OTP por WhatsApp, que vem em seguida), **quem souber o telefone de outra pessoa acessa a memória dela**: lê as conversas dela em `/api/voice/history`, e a ligação carrega a memória e o tipo do Eneagrama daquele número. O consentimento filtra o conteúdo (só conversas consentidas), mas não prova quem está ligando. O limite de 60 consultas por hora por IP em `/history` reduz varredura, não impede o acesso a um número conhecido. Prioridade seguinte: OTP, e o servidor passar a validar a prova em vez de confiar no telefone enviado.

Para desligar numa emergência: **Environment**, `VOICE_PHONE_DATA_ENABLED=false`, **Save and deploy** (o deploy drena as ligações). Localmente o `.env.local` mantém `true`.

## Pausar novas ligações (manutenção)

`VOICE_CALLS_PAUSED=true` faz `POST /api/voice/session` responder **503** com `{"error":"O Guia está em manutenção, volte em alguns minutos","retryAfterSeconds":120}` e `retry-after: 120`. As ligações **em andamento seguem**: `/bind`, o WebSocket e a drenagem não mudam, e `/healthz` continua 200 (`"paused":true`), então o Render não tira o serviço do ar.

Pelo painel do Render:

1. `guia-voz`, **Environment**, edite `VOICE_CALLS_PAUSED` para `true` (crie a variável se não existir).
2. Salve com **Save and deploy** (reaproveita o build; **Save only** não aplica até o próximo deploy). A [documentação do Render](https://render.com/docs/configure-environment-variables) descreve as três opções de salvar. Um "Restart service" **não** pega a mudança de variável.
3. O deploy é sem downtime e **drena**: a instância antiga fica até 240 s esperando as ligações abertas terminarem, e a nova já nasce pausada. Confirme nos logs `voz: VOICE_CALLS_PAUSED=true, ligações novas recusadas` e, no `curl`, `/healthz` com `"paused":true`.
4. Para voltar: `VOICE_CALLS_PAUSED` em branco ou `false`, **Save and deploy**.

Cada recusa fica em `voice_call_attempts` com `outcome = 'paused'`.

## Duração máxima da ligação (30 min)

`MAX_CALL_MS = 30 min` em `src/features/voice/domain/call-limits.ts`. O Speech Engine só deixa o servidor falar em resposta a um turno da pessoa, então tudo acontece no **próximo turno** depois do marco:

- **A partir de 27 min:** no primeiro turno, o Guia recebe no prompt a instrução de avisar, de forma natural, que faltam uns 3 minutos e conduzir para um fechamento; nos turnos seguintes, a de não repetir o aviso.
- **A partir de 30 min:** no primeiro turno, o Guia fala uma despedida fixa (sem chamar o modelo) e, 20 s depois (`FAREWELL_CLOSE_DELAY_MS`; `sendResponse(string)` resolve na hora, então não há sinal de fim do áudio), o servidor fecha a sessão. A ligação termina com `end_reason = 'completed'`. Se a pessoa estiver em crise (sinais detectados na fala), a despedida é a de crise (`crisisFarewellFor`: texto de crise com CVV 188 e SAMU 192) e o fechamento vem 40 s depois (`CRISIS_FAREWELL_CLOSE_DELAY_MS`), para a orientação tocar inteira. A despedida é falada uma só vez por ligação.
- **Pessoa calada depois dos 30 min:** o servidor não pode falar sozinho; fecha a sessão 90 s depois do teto, também como `completed`. Esse timer pula ligação que já está em despedida (o timer da despedida fecha).
- **Fim avisado pelo app:** `POST /api/voice/end` com `{ conversationId, reason: "user" | "time_limit" }` (corpo até 8 KiB, 30 por IP por hora) marca o motivo do fim: `user` vira `user_hangup`, `time_limit` vira `completed`, mesmo que o Speech Engine mande só disconnect. Responde sempre `204` (ligação desconhecida ou já fechada é sem efeito); corpo inválido é `400`, excesso de uso é `429`. O primeiro motivo vale.

O histórico enviado ao modelo é uma janela dos últimos 40 turnos da ligação (`CALL_TURN_WINDOW`), mais a memória de ligações anteriores (40 turnos).

## Consentimento e retenção

- O app envia `consent` (boolean) e `consentVersion` (texto curto da versão do aceite) no `POST /api/voice/session`. A ligação **nunca** é recusada por falta de consentimento. Sem `consent: true` **e** `consentVersion`, o servidor grava só as métricas (sem transcrição) e não carrega memória. O banco também recusa transcrição sem consentimento (SQLSTATE 23514); o servidor trata isso como "não grava", sem log de erro.
- Na abertura da ligação o servidor grava `voice_calls.transcript_consent` e `consent_version`.
- **Retenção** (`voice_purge_expired`, prazo padrão provisório de 180 dias): o `pg_cron` **não está instalado** no projeto, então nada roda sozinho ainda. O dono precisa escolher **uma** das opções:
  1. habilitar a extensão `pg_cron` em **Database, Extensions** do Dashboard do Supabase e rodar uma vez `select cron.schedule('voice_purge_expired', '15 6 * * *', 'select public.voice_purge_expired()');` (a migration já deixou a função pronta, mas só agenda sozinha se a extensão existir no momento em que ela rodou; detalhes em `docs/agent/voice-analytics.md`);
  2. um **Render Cron Job** diário que chama `select voice_purge_expired()` com a service role.
     Até uma das duas existir, as transcrições e telefones não expiram. Esta tarefa não criou nenhum agendamento.

## Tentativas de ligação e `VOICE_PHONE_HASH_KEY`

Cada `POST /api/voice/session` (e cada `/bind` sem sessão) gera uma linha em `voice_call_attempts` com o desfecho (`session_created`, `rate_limited`, `draining`, `paused`, `token_error`, `invalid_request`, `bind_not_found`). A gravação é "dispara e esquece", com até 3 tentativas, e nunca atrasa a resposta. O 503 de "ainda subindo" não é gravado (o banco não tem esse desfecho): fica só no log.

O telefone vai como `phone_hash = HMAC-SHA256(VOICE_PHONE_HASH_KEY, telefone)`. **O dono precisa criar `VOICE_PHONE_HASH_KEY` no painel do Render** (`openssl rand -hex 32`, mínimo 32 caracteres; segredo, nunca no repositório). Sem ela, o servidor sobe, grava as tentativas sem hash e escreve um aviso no log (`voz: VOICE_PHONE_HASH_KEY ausente ou curta`). Trocar a chave quebra o agrupamento entre períodos.

## Limites de uso (já ligados)

| Rota                 | Limite por hora                                              |
| -------------------- | ------------------------------------------------------------ |
| `/api/voice/session` | 10 por IP, 6 por telefone, 300 no total (disjuntor de custo) |
| `/api/voice/history` | 60 por IP                                                    |

O IP vem do cabeçalho de `VOICE_TRUSTED_IP_HEADER`; sem ele, só vale o IP da conexão e o `x-forwarded-for` é ignorado (forjável). IPv6 conta por bloco /64. Estourou: HTTP 429 com `retry-after` e a mensagem "Muitas tentativas por enquanto. Tente de novo em alguns minutos." O contador fica na memória: reiniciar o serviço zera tudo. Ajuste as constantes no topo de `src/features/voice/voice-server.ts`.

## Cuidados

- **Redeploy drena as ligações em andamento** (ver "Deploy com drenagem"; só passa de 240 s é cortado). Todo merge na `main` que mexe em `src/features/voice`, `src/features/agent`, `src/integrations` ou nas dependências dispara deploy.
- Uma só instância: o estado das sessões e os limites ficam na memória. Não escale para 2 instâncias.
- A URL do servidor é pública dentro do app. O CORS (`VOICE_ALLOWED_ORIGINS`) só protege contra outros sites no navegador; quem chama de fora do navegador é contido pelos limites acima.
- Leituras do banco no caminho da fala (memória, tipo, versão ativa do agente) têm prazo de 1,5 s: passou disso, a fala segue sem o dado e o servidor registra o erro.
- Guarda anti-silêncio por turno (`src/features/voice/domain/turn-guard.ts`): se o modelo não fala em 3,5 s, o Guia diz uma frase curta de espera (uma vez por turno, 3 variações) e o texto real segue no mesmo turno; erro retentável do modelo antes de qualquer texto tenta de novo uma vez; sem texto até 15 s, ou falha nas duas tentativas, o Guia diz "Desculpa, me perdi aqui por um segundo. Pode repetir o que você disse por último?". Nada disso acontece se a pessoa interrompeu. Fica em colunas próprias de `voice_call_turns`: `filler`, `retried` e `recovered` (`timeout` ou `model_error`); `error_code` guarda só erro real (nome da classe do erro do modelo). `first_text_ms` é sempre o do modelo, nunca o da frase de espera. O prazo de 15 s só vale até o primeiro texto: com o modelo já falando, uma resposta longa não é cortada. Só tentam de novo falhas 429, 5xx e de rede; 4xx não repete. A nova tentativa reaproveita a busca de conhecimento do turno (não conta nem cobra duas vezes).
- Depois do deploy, aponte o app nativo e o EAS para as URLs novas: `EXPO_PUBLIC_VOICE_API_URL` (`guia-voz`) e `EXPO_PUBLIC_WEB_APP_URL` (`guia-web`) em `eas.json`.

## Staging: `guia-voz-staging` (passo a passo, sem mexer no `render.yaml`)

Objetivo: testar deploy, pausa e mudanças do servidor sem tocar nas ligações reais. **Não crie o serviço pelo `render.yaml`** (o Blueprint de produção segue com um serviço só). Crie à mão no painel:

1. **Branch própria.** No GitHub: `git switch main && git switch -c staging && git push -u origin staging`. Mantenha-a atualizada com a `main` (merge ou rebase) e use-a para validar uma mudança antes do PR.
2. **Engine próprio no ElevenLabs.** Nunca reaproveite o `ELEVENLABS_SPEECH_ENGINE_ID` de produção (o servidor de staging atualizaria o engine de produção com a URL dele e desviaria as ligações reais). Deixe `ELEVENLABS_SPEECH_ENGINE_ID` em branco no primeiro deploy: o servidor cria um engine novo ("Mentor The Self Map") e imprime o ID nos logs. Renomeie-o no ElevenLabs para "Mentor The Self Map STAGING" e cole o ID na variável.
3. **Novo serviço.** Render, **New**, **Web Service**, repositório `heart-path-finder-07`, nome `guia-voz-staging`, **Branch** `staging`, runtime **Docker** (`./Dockerfile`, contexto `.`), região `virginia`, plano `starter`. Em **Advanced**: **Health Check Path** `/healthz`, **Max Shutdown Delay** 300 s, **Auto-Deploy** por commit na `staging`. Opcional: o mesmo filtro de build (**Build Filters**) do `render.yaml`.
4. **Variáveis** (**Environment**): as mesmas de produção, **com valores de staging**:
   - `NODE_ENV=production`;
   - `PUBLIC_WS_URL=wss://guia-voz-staging.onrender.com/ws` (confira a URL real);
   - `ELEVENLABS_API_KEY` (pode ser a mesma conta) e `ELEVENLABS_SPEECH_ENGINE_ID` do passo 2;
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` do **projeto Supabase de staging** (não use as de produção: staging grava ligações e transcrições de teste); as migrations de `supabase/migrations/` precisam estar aplicadas nele;
   - `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` (de preferência chaves com limite de gasto próprio);
   - `VOICE_ALLOWED_ORIGINS` com a origem do site de teste (um `guia-web-staging` ou o ngrok), `VOICE_TRUSTED_IP_HEADER=cf-connecting-ip`, `VOICE_PHONE_DATA_ENABLED=true`, `VOICE_PHONE_HASH_KEY` (uma chave **diferente** da de produção).
5. **App apontando para staging.** Um perfil `staging` no `eas.json` do app com `EXPO_PUBLIC_VOICE_API_URL=https://guia-voz-staging.onrender.com`, ou o site estático de teste com essa URL.
6. **Fumaça.** `curl https://guia-voz-staging.onrender.com/healthz` (200 com `"ready":true`), uma ligação de teste e conferir a linha em `voice_calls` do Supabase de staging.
7. **Fluxo.** Mudança do servidor: branch de feature, merge na `staging`, validar com ligações de teste (inclusive pausa: `VOICE_CALLS_PAUSED=true`), só então PR para a `main`.

Custo: um segundo serviço `starter` ligado o tempo todo. Se não for usar toda semana, suspenda-o (**Settings, Suspend**) e reative quando for testar. Staging e produção não compartilham estado: sessões e limites são por instância.

## Teste local do `voice:start` sem desviar o engine

(Sem Docker no Mac, este é o teste de fumaça. Com Docker: `docker build -t guia-voz .` e `docker run --rm -p 3103:10000 -e PORT=10000 -e VOICE_SKIP_ENGINE_SYNC=1 --env-file .env.local guia-voz`; o `.dockerignore` já mantém o `.env.local` fora da imagem, as variáveis entram só em execução.)

O servidor atualiza o Speech Engine com `PUBLIC_WS_URL` ao subir. Para subir uma segunda instância sem mexer no engine (o do ngrok continua valendo):

```sh
set -a; . ./.env.local; set +a
unset VOICE_WEB_DIR
PORT=3101 VOICE_SKIP_ENGINE_SYNC=1 pnpm voice:start
```

`VOICE_SKIP_ENGINE_SYNC=1` exige `ELEVENLABS_SPEECH_ENGINE_ID` e não cria nem atualiza nada no ElevenLabs.
