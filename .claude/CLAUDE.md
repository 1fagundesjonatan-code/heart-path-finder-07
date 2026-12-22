# The Self Map

Plataforma do The Self Map: teste público de autoconhecimento (Eneagrama, sem caráter de diagnóstico), captação de leads/CRM e painel administrativo (17 módulos planejados) no mesmo app. Repositório da conta do cliente (`1fagundesjonatan-code`).

## Stack

- TanStack Start (React 19, Vite 8) com nitro, preset `vercel` (saída em `.vercel/output`)
- Tailwind v4 + shadcn/ui (style `new-york`)
- Supabase: Postgres com RLS, Auth, via `@supabase/ssr` (projeto próprio, staging e prod)
- Zod nas fronteiras, TanStack Query, react-hook-form
- pnpm, Vitest, ESLint + Prettier
- Deploy: Vercel via GitHub Actions (`.github/workflows/pipeline.yml`)

## Estrutura

```
src/
├── routes/                 # Rotas TanStack (finas): /, /entrar, /admin/*
├── features/               # Módulos por contexto: admin-shell, auth, dashboard, eneagrama, users
├── shared/                 # Papéis e regras compartilhadas
├── integrations/supabase/  # Clientes (browser, request, admin), env, tipos gerados
├── components/ hooks/ lib/ data/
├── server.ts               # Entry SSR com wrapper de erro
└── router.tsx / start.ts
supabase/migrations/        # Único lugar de SQL
docs/adr/ docs/arquitetura/ # Decisões e arquitetura
```

## Variáveis de ambiente

Ver `.env.example` (nomes sem valores).

| Variável | Escopo |
|----------|--------|
| `VITE_SUPABASE_URL` | Pública (bundle) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Pública (bundle), protegida por RLS |
| `VITE_ASSESSMENT_CARD_ENABLED` | Pública (bundle), `true` liga o cartão que grava o resultado do teste (fase 0a); ausente = desligado. Trocar exige novo deploy. Só ligar com textos de consentimento validados e `/privacidade` publicada (`docs/agent/assessment-persistence-plan.md`) |
| `ASSESSMENT_IP_HASH_KEY` | Segredo, somente servidor, mínimo 32 caracteres (`openssl rand -hex 32`): chave do HMAC-SHA256 do IP enviado como `p_ip_hash` ao gravar o resultado do teste. Obrigatória com `VITE_ASSESSMENT_CARD_ENABLED=true` (o build recusa sem ela) |
| `SUPABASE_SERVICE_ROLE_KEY` | Segredo, somente servidor |
| `INNGEST_DEV` | Servidor, `1` em dev local (dispensa as chaves) |
| `INNGEST_EVENT_KEY` | Servidor, obrigatória em produção (enviar eventos) |
| `INNGEST_SIGNING_KEY` | Segredo, somente servidor, obrigatória em produção (verifica as chamadas do Inngest em `/api/inngest`) |
| `ANTHROPIC_API_KEY` | Segredo, somente servidor (todo o texto do agente, `claude-opus-5-5`) |
| `OPENAI_API_KEY` | Segredo, somente servidor (só embeddings e transcrição de áudio) |
| `AI_TEXT_EFFORT` | Servidor, `low` (padrão), `medium` ou `high`: profundidade do raciocínio do Claude no admin e no WhatsApp |
| `AI_DAILY_MESSAGE_LIMIT` | Servidor, mensagens por usuário por dia (padrão 50) |
| `META_APP_ID` | Servidor (WhatsApp, devolvida por `getEmbeddedSignupConfigFn`) |
| `META_APP_SECRET` | Segredo, somente servidor (troca do code e HMAC do webhook) |
| `META_CONFIG_ID` | Servidor (config_id do Cadastro Incorporado) |
| `META_GRAPH_VERSION` | Servidor, padrão `v27.0` |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Segredo, somente servidor (GET de verificação do webhook) |
| `WHATSAPP_TOKEN_ENCRYPTION_KEY` | Segredo, somente servidor, 32 bytes em base64 (AES-256-GCM do token do negócio) |
| `WHATSAPP_CONTACT_DAILY_LIMIT` | Servidor, respostas por contato por dia (padrão 30) |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_SPEECH_ENGINE_ID`, `PUBLIC_WS_URL`, `VOICE_ALLOWED_ORIGINS`, `VOICE_PORT`, `VOICE_WEB_DIR`, `VOICE_SKIP_ENGINE_SYNC`, `VOICE_CALLS_PAUSED`, `VOICE_PHONE_DATA_ENABLED`, `VOICE_PHONE_HASH_KEY` (segredo) | Servidor de voz (`pnpm voice:dev` / `voice:start`), fora da Vercel: deploy no Render pelo `render.yaml` (ver `docs/agent/voice-deploy-render.md`) |

No GitHub (secrets do repositório): `VERCEL_TOKEN`, `VERCEL_ORG_ID`. As variáveis do app ficam no projeto da Vercel. O build não exige as variáveis (são validadas em runtime).

## Comandos

```sh
pnpm dev         # desenvolvimento
pnpm build       # build de produção (.vercel/output)
pnpm test        # vitest run
pnpm lint        # eslint
pnpm typecheck   # tsc --noEmit
pnpm voice:dev   # servidor de voz local (lê .env.local); em produção, pnpm voice:start
pnpm inngest:dev # Inngest dev server (UI em :8288); rodar junto com `pnpm dev` e INNGEST_DEV=1
```

## Decisões

- Supabase próprio e gerenciado por nós, migrations versionadas (ADR 0002).
- Admin no mesmo app que o site público (ADR 0001).
- Deploy na Vercel por GitHub Actions: PR roda quality gates, push na `main` publica em produção.
- Repositório do cliente: push e PR só quando combinado com o responsável; nunca push direto na `main`.
- Versões de `@tanstack/react-router`, `@tanstack/react-start` e `@tanstack/router-plugin` fixadas (exatas): versões mais novas mudaram a API de server functions (`inputValidator`). Atualizar de forma deliberada.
- `pnpm-workspace.yaml` declara todo build script em `allowBuilds` (esbuild e protobufjs desligados; `@ffmpeg-installer/linux-x64` ligado pra dar permissão de execução ao ffmpeg na Vercel, e `darwin-arm64`/`darwin-x64` ligados pelo mesmo motivo no desenvolvimento em Mac): o pnpm 11 falha o `install` com script não declarado.
- `src/routeTree.gen.ts` e `src/integrations/supabase/types.ts` são gerados: não editar à mão.
- Identificadores em inglês; textos de UI em pt-BR.
