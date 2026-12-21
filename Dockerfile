# Servidor de voz (src/features/voice/voice-server.ts): HTTP + WebSocket /ws.
# Deploy: render.yaml (serviço guia-voz). Passo a passo: docs/agent/voice-deploy-render.md
#
# Debian slim (glibc) e não alpine: o @ffmpeg-installer traz binários linux-x64 compilados
# para glibc, e libs nativas das dependências também costumam assumir glibc.

# ---- deps: só as dependências de produção (o tsx está em dependencies) ----
FROM node:24-slim AS deps
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app
# O pnpm vem do campo packageManager do package.json (pnpm@11.21.0)
RUN corepack enable
# pnpm-workspace.yaml guarda allowBuilds e minimumReleaseAgeExclude
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

# ---- runtime ----
FROM node:24-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json tsconfig.json ./
# Fecho de imports do voice-server.ts: voice, agent e integrations (alias @/ resolvido pelo tsconfig.json)
COPY --chown=node:node src/features/voice ./src/features/voice
COPY --chown=node:node src/features/agent ./src/features/agent
COPY --chown=node:node src/integrations ./src/integrations
USER node

# Só documentação: a porta real vem de PORT (o Render injeta; padrão 10000)
EXPOSE 10000

# Sem curl na imagem: usa o fetch do Node. O Render usa healthCheckPath do render.yaml.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/healthz',{signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

# node como PID 1 com o tsx carregado por --import: o SIGTERM chega direto ao processo
# (pnpm ou o CLI do tsx no meio engoliriam ou atrasariam o sinal) e o shutdown de 5 s roda.
CMD ["node", "--import", "tsx", "src/features/voice/voice-server.ts"]
