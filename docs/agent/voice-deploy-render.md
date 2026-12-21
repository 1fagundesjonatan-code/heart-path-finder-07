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

| Variável                        | De onde vem                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Supabase, Project Settings, API (mesmo projeto do `.env.local`)                       |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase, Project Settings, API (chave publishable/anon)                              |
| `SUPABASE_SERVICE_ROLE_KEY`     | Supabase, Project Settings, API (service role; segredo)                               |
| `ANTHROPIC_API_KEY`             | Console da Anthropic, API keys                                                        |
| `OPENAI_API_KEY`                | Painel da OpenAI, API keys (só embeddings da base de conhecimento)                    |
| `ELEVENLABS_API_KEY`            | ElevenLabs, API keys                                                                  |
| `ELEVENLABS_SPEECH_ENGINE_ID`   | **Deixe em branco** agora; o ID vem do primeiro deploy (passo 3)                      |
| `PUBLIC_WS_URL`                 | `wss://guia-voz.onrender.com/ws` (confirme a URL real do serviço, ver o aviso abaixo) |
| `VOICE_ALLOWED_ORIGINS`         | `https://guia-web.onrender.com` (URL real do `guia-web`, sem barra final)             |

Já vêm no Blueprint, não precisa colar:

| Variável                   | Valor              | Para quê                                                             |
| -------------------------- | ------------------ | -------------------------------------------------------------------- |
| `NODE_ENV`                 | `production`       | Em produção o CORS nega o que não estiver em `VOICE_ALLOWED_ORIGINS` |
| `VOICE_PHONE_DATA_ENABLED` | `false`            | Histórico e memória por telefone desligados (ver abaixo)             |
| `VOICE_TRUSTED_IP_HEADER`  | `cf-connecting-ip` | De onde vem o IP real do cliente nos limites de uso                  |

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
| Processo          | `node --import tsx src/features/voice/voice-server.ts` como PID 1, usuário `node` (não root). O SIGTERM chega direto ao servidor e o shutdown de 5 s roda; `pnpm` ou o CLI do `tsx` no meio atrasariam o sinal                                                                   |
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

### Deploy derruba ligações

Cada deploy (e rollback) troca a instância: os WebSockets caem. O Render envia SIGTERM e dá 30 s; o servidor usa até 5 s para gravar o fim das ligações abertas como `dropped` e sai. Quem estava falando é cortado e o app precisa ligar de novo. Mergeie fora de horário de uso e avise antes de mudar o servidor em horário de pico.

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

## Dados por telefone: desligados de propósito

O app manda o telefone sem login (não há OTP nem sessão do Supabase). Com `VOICE_PHONE_DATA_ENABLED=true`, quem souber ou adivinhar um número conseguiria ler as conversas dele em `/api/voice/history`, e a ligação carregaria a memória e o tipo do Eneagrama daquele telefone. Numa URL pública isso é vazamento de dado sensível.

Com a flag desligada (valor `false` no Blueprint; só o valor exato `true` liga):

- `/api/voice/history` responde 200 com `{"turns":[]}` (o app não quebra);
- a ligação não lê memória de conversas anteriores nem o resultado do teste: o Guia trata como primeira conversa e pergunta o tipo;
- a gravação da ligação (métricas e transcrição) continua normal.

**Quando ligar:** só depois de o app autenticar a pessoa (OTP no telefone ou sessão do Supabase) e de o servidor validar essa prova em vez de confiar no telefone enviado. Para ligar, mude o valor para `"true"` no `render.yaml` e faça o deploy; trocar só no painel seria desfeito na próxima sincronização do Blueprint. É uma decisão do dono. Localmente o `.env.local` mantém `true`.

## Limites de uso (já ligados)

| Rota                 | Limite por hora                                              |
| -------------------- | ------------------------------------------------------------ |
| `/api/voice/session` | 10 por IP, 6 por telefone, 300 no total (disjuntor de custo) |
| `/api/voice/history` | 60 por IP                                                    |

O IP vem do cabeçalho de `VOICE_TRUSTED_IP_HEADER`; sem ele, só vale o IP da conexão e o `x-forwarded-for` é ignorado (forjável). IPv6 conta por bloco /64. Estourou: HTTP 429 com `retry-after` e a mensagem "Muitas tentativas por enquanto. Tente de novo em alguns minutos." O contador fica na memória: reiniciar o serviço zera tudo. Ajuste as constantes no topo de `src/features/voice/voice-server.ts`.

## Cuidados

- **Redeploy derruba as ligações em andamento** (ver "Deploy derruba ligações"). Todo merge na `main` que mexe em `src/features/voice`, `src/features/agent`, `src/integrations` ou nas dependências dispara deploy.
- Uma só instância: o estado das sessões e os limites ficam na memória. Não escale para 2 instâncias.
- A URL do servidor é pública dentro do app. O CORS (`VOICE_ALLOWED_ORIGINS`) só protege contra outros sites no navegador; quem chama de fora do navegador é contido pelos limites acima.
- Leituras do banco no caminho da fala (memória, tipo, versão ativa do agente) têm prazo de 1,5 s: passou disso, a fala segue sem o dado e o servidor registra o erro.
- Depois do deploy, aponte o app nativo e o EAS para as URLs novas: `EXPO_PUBLIC_VOICE_API_URL` (`guia-voz`) e `EXPO_PUBLIC_WEB_APP_URL` (`guia-web`) em `eas.json`.

## Teste local do `voice:start` sem desviar o engine

(Sem Docker no Mac, este é o teste de fumaça. Com Docker: `docker build -t guia-voz .` e `docker run --rm -p 3103:10000 -e PORT=10000 -e VOICE_SKIP_ENGINE_SYNC=1 --env-file .env.local guia-voz`; o `.dockerignore` já mantém o `.env.local` fora da imagem, as variáveis entram só em execução.)

O servidor atualiza o Speech Engine com `PUBLIC_WS_URL` ao subir. Para subir uma segunda instância sem mexer no engine (o do ngrok continua valendo):

```sh
set -a; . ./.env.local; set +a
unset VOICE_WEB_DIR
PORT=3101 VOICE_SKIP_ENGINE_SYNC=1 pnpm voice:start
```

`VOICE_SKIP_ENGINE_SYNC=1` exige `ELEVENLABS_SPEECH_ENGINE_ID` e não cria nem atualiza nada no ElevenLabs.
