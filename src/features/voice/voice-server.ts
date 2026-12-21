/**
 * Servidor da ligação de voz com o Mentor (ElevenLabs Speech Engine).
 * O ElevenLabs ouve e fala; aqui o Mentor pensa, com a mesma versão ativa do agente do WhatsApp.
 *
 * Local: pnpm voice:dev (lê .env.local). Produção (Render): pnpm voice:start (variáveis do painel).
 * Exige PUBLIC_WS_URL (wss://.../ws) e ELEVENLABS_API_KEY. Com ELEVENLABS_SPEECH_ENGINE_ID vazio, cria o
 * Speech Engine e imprime o ID novo para guardar no env. Deploy: docs/agent/voice-deploy-render.md.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { z } from "zod";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import type { VoicePlatform } from "./domain/voice-call-records";
import {
  buildModelTurns,
  greetingFor,
  isCallStart,
  sessionRequestSchema,
  type VoiceCaller,
} from "./domain/voice-session";
import { createRateLimiter } from "./domain/rate-limit";
import { readOrFallback } from "./domain/with-timeout";
import {
  isNgrokUrl,
  isPhoneDataEnabled,
  parseAllowedOrigins,
  resolveClientIp,
  resolveCorsOrigin,
  resolvePort,
} from "./domain/voice-config";
import { createVoiceCallTracker } from "./voice-call-tracker.server";
import { createVoiceCallsRepository } from "./voice-calls.repository.server";
import { createVoiceResponder } from "./voice-reply.server";

const PORT = resolvePort(process.env);
const WS_PATH = "/ws";
const MENTOR_VOICE_ID = "DteIEjMXUS22aWAXO1zG"; // Marcelo (biblioteca pública), até clonar a voz do Jonatan
const BIND_WAIT_MS = 5_000;
/** "Ver histórico" no app: o teto da RPC voice_recent_turns. */
const HISTORY_TURN_LIMIT = 200;
/** Sessão criada e nunca vinculada (a pessoa desistiu antes de conectar) é descartada depois disso. */
const PENDING_SESSION_TTL_MS = 10 * 60_000;
const MAX_BODY_BYTES = 8_192;
const HOUR_MS = 3_600_000;

/**
 * Limite de uso: a URL é pública e cada ligação gasta ElevenLabs e Anthropic. Por IP e por telefone
 * (o telefone sozinho se troca de graça), mais um teto global como disjuntor de custo.
 */
const SESSIONS_PER_IP_PER_HOUR = 10;
const SESSIONS_PER_PHONE_PER_HOUR = 6;
const SESSIONS_GLOBAL_PER_HOUR = 300;
const HISTORY_PER_IP_PER_HOUR = 60;
const RATE_LIMITED_MESSAGE = "Muitas tentativas por enquanto. Tente de novo em alguns minutos.";

const rateLimiter = createRateLimiter({
  sessionIp: { limit: SESSIONS_PER_IP_PER_HOUR, windowMs: HOUR_MS },
  sessionPhone: { limit: SESSIONS_PER_PHONE_PER_HOUR, windowMs: HOUR_MS },
  sessionGlobal: { limit: SESSIONS_GLOBAL_PER_HOUR, windowMs: HOUR_MS },
  historyIp: { limit: HISTORY_PER_IP_PER_HOUR, windowMs: HOUR_MS },
});
const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.VOICE_ALLOWED_ORIGINS);
const IS_PRODUCTION = process.env.NODE_ENV === "production";
/** Cabeçalho de IP que a infraestrutura confiável escreve (no Render, `cf-connecting-ip`). Vazio: só o IP do socket. */
const TRUSTED_IP_HEADER = process.env.VOICE_TRUSTED_IP_HEADER;
/**
 * Histórico e memória por telefone: sem login, qualquer pessoa que saiba um número leria a conversa dele.
 * Só liga com `VOICE_PHONE_DATA_ENABLED=true`, depois de o app ter OTP ou sessão do Supabase.
 */
const PHONE_DATA_ENABLED = isPhoneDataEnabled(process.env);
/** Leituras do banco no caminho da fala (memória, tipo, versão do agente): passou disso, a fala segue sem o dado. */
const SPEECH_PATH_READ_TIMEOUT_MS = 1_500;
/** No desligamento (deploy), o tempo máximo para gravar o fim das ligações abertas. */
const SHUTDOWN_DRAIN_MS = 5_000;
/** Pula a criação/atualização do Speech Engine (teste local sem desviar as ligações do servidor ativo). */
const SKIP_ENGINE_SYNC = process.env.VOICE_SKIP_ENGINE_SYNC === "1";

const historyRequestSchema = sessionRequestSchema.pick({ phone: true });
const bindRequestSchema = z.object({
  sessionKey: z.string().uuid(),
  conversationId: z.string().min(1).max(200),
});

type PendingSession = {
  caller: VoiceCaller;
  platform: VoicePlatform | null;
  createdAt: number;
};

const pendingSessions = new Map<string, PendingSession>();
const admin = createServiceRoleClient();
const repository = createVoiceCallsRepository(admin);
const tracker = createVoiceCallTracker(repository, { phoneDataEnabled: PHONE_DATA_ENABLED });

const elevenlabs = new ElevenLabsClient();

async function ensureEngine(): Promise<string> {
  const existingId = process.env.ELEVENLABS_SPEECH_ENGINE_ID?.trim();
  if (SKIP_ENGINE_SYNC) {
    if (!existingId) throw new Error("VOICE_SKIP_ENGINE_SYNC=1 exige ELEVENLABS_SPEECH_ENGINE_ID");
    console.info("voz: VOICE_SKIP_ENGINE_SYNC=1, Speech Engine não foi criado nem atualizado");
    return existingId;
  }
  const wsUrl = process.env.PUBLIC_WS_URL;
  if (!wsUrl?.startsWith("wss://")) throw new Error("PUBLIC_WS_URL precisa ser wss://.../ws");
  const ngrokHeaders: Record<string, string> = isNgrokUrl(wsUrl)
    ? { "ngrok-skip-browser-warning": "1" }
    : {};
  const config = {
    // o ElevenLabs exige os cabeçalhos explícitos ao trocar a URL; o do ngrok pula a página de aviso do plano grátis e só vai quando o túnel é do ngrok
    speechEngine: {
      wsUrl,
      requestHeaders: ngrokHeaders,
    },
    tts: { voiceId: MENTOR_VOICE_ID, modelId: "eleven_v4_turbo" as const },
    language: "pt",
    // Só voz de verdade interrompe o Guia: "uhum", "tá" e afins não cortam a fala. `normal` dá a vez mais cedo que `patient` (latência).
    turn: {
      turnEagerness: "normal" as const,
      interruptionIgnoreTerms: [
        "uhum",
        "aham",
        "hum",
        "hmm",
        "tá",
        "sim",
        "ok",
        "certo",
        "entendi",
        "isso",
        "claro",
      ],
      interruptionIgnoreTermLanguages: ["pt"],
      mergeWithDefaultIgnoreTerms: true,
    },
    auth: { enableAuth: true },
  };
  if (existingId) {
    await elevenlabs.speechEngine.update(existingId, config);
    return existingId;
  }
  const engine = await elevenlabs.speechEngine.create({ name: "Mentor The Self Map", ...config });
  // O ID não é segredo, mas precisa ser guardado: sem ele, cada deploy criaria um engine novo.
  console.info(
    [
      "voz: ============================================================",
      "voz: Speech Engine CRIADO. Copie o ID abaixo para a variável ELEVENLABS_SPEECH_ENGINE_ID",
      "voz: (painel do Render ou .env.local) e faça um novo deploy:",
      `voz: ELEVENLABS_SPEECH_ENGINE_ID=${engine.engineId}`,
      "voz: ============================================================",
    ].join("\n"),
  );
  return engine.engineId;
}

const engineId = await ensureEngine();
const respond = createVoiceResponder(admin);

class BodyTooLargeError extends Error {}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new BodyTooLargeError();
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function send(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  const allowedOrigin = resolveCorsOrigin(req.headers.origin, ALLOWED_ORIGINS, IS_PRODUCTION);
  res.writeHead(status, {
    "content-type": "application/json",
    ...(allowedOrigin
      ? {
          "access-control-allow-origin": allowedOrigin,
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "content-type, ngrok-skip-browser-warning",
          "access-control-max-age": "600",
        }
      : {}),
    ...(ALLOWED_ORIGINS.length > 0 || IS_PRODUCTION ? { vary: "origin" } : {}),
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

function clientKey(req: IncomingMessage): string {
  return resolveClientIp(req.headers, req.socket.remoteAddress, TRUSTED_IP_HEADER);
}

function sendRateLimited(req: IncomingMessage, res: ServerResponse, retryAfterMs: number): void {
  const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
  send(
    req,
    res,
    429,
    { error: RATE_LIMITED_MESSAGE, retryAfterSeconds },
    {
      "retry-after": String(retryAfterSeconds),
    },
  );
}

function dropExpiredPendingSessions(now: number): void {
  for (const [key, pending] of pendingSessions) {
    if (now - pending.createdAt > PENDING_SESSION_TTL_MS) pendingSessions.delete(key);
  }
}

// shortcut: só para testar no celular; serve o export web do app Expo pelo mesmo túnel https (o iPhone exige https para o microfone).
const WEB_DIR = process.env.VOICE_WEB_DIR ? resolve(process.env.VOICE_WEB_DIR) : null;
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".svg": "image/svg+xml",
};

async function serveWeb(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!WEB_DIR) return;
  const path = decodeURIComponent(new URL(req.url ?? "/", "http://local").pathname);
  const target = resolve(WEB_DIR, `.${path}`);
  const file =
    target.startsWith(WEB_DIR + sep) && extname(target) ? target : join(WEB_DIR, "index.html");
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}

// shortcut: sem login ainda, a identidade vem do app sem verificação; exigir sessão do Supabase antes de produção.
async function handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const pathname = new URL(req.url ?? "/", "http://local").pathname;
  if (req.method === "OPTIONS") return send(req, res, 204, {});
  if (req.method === "GET" && pathname === "/healthz") return send(req, res, 200, { ok: true });
  try {
    if (req.method === "POST" && pathname === "/api/voice/session") {
      const input = sessionRequestSchema.parse(await readJson(req));
      const now = Date.now();
      const limit = rateLimiter.check(
        [
          { scope: "sessionIp", key: clientKey(req) },
          { scope: "sessionPhone", key: input.phone },
          { scope: "sessionGlobal", key: "all" },
        ],
        now,
      );
      if (!limit.allowed) {
        console.warn("voz: limite de sessões atingido");
        return sendRateLimited(req, res, limit.retryAfterMs);
      }
      const caller: VoiceCaller = { key: input.phone, firstName: input.firstName };
      const sessionKey = crypto.randomUUID();
      dropExpiredPendingSessions(now);
      pendingSessions.set(sessionKey, {
        caller,
        platform: input.platform ?? null,
        createdAt: now,
      });
      const { token } = await elevenlabs.conversationalAi.conversations.getWebrtcToken({
        agentId: engineId,
      });
      return send(req, res, 200, { token, sessionKey });
    }
    if (req.method === "POST" && pathname === "/api/voice/bind") {
      const input = bindRequestSchema.parse(await readJson(req));
      const pending = pendingSessions.get(input.sessionKey);
      if (!pending) return send(req, res, 404, { error: "Sessão não encontrada" });
      pendingSessions.delete(input.sessionKey);
      tracker.bind({
        conversationId: input.conversationId,
        caller: pending.caller,
        platform: pending.platform,
      });
      return send(req, res, 200, { ok: true });
    }
    if (req.method === "POST" && pathname === "/api/voice/history") {
      if (!PHONE_DATA_ENABLED) return send(req, res, 200, { turns: [] });
      const limit = rateLimiter.check([{ scope: "historyIp", key: clientKey(req) }], Date.now());
      if (!limit.allowed) {
        console.warn("voz: limite de histórico atingido");
        return sendRateLimited(req, res, limit.retryAfterMs);
      }
      const input = historyRequestSchema.parse(await readJson(req));
      const turns = await repository.recentTurns({
        phone: input.phone,
        limit: HISTORY_TURN_LIMIT,
      });
      return send(req, res, 200, { turns });
    }
    if (req.method === "GET" && WEB_DIR) return await serveWeb(req, res);
    send(req, res, 404, { error: "Não encontrado" });
  } catch (error) {
    if (error instanceof BodyTooLargeError)
      return send(req, res, 413, { error: "Requisição grande demais" });
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return send(req, res, 400, { error: "Requisição inválida" });
    console.error("voz: erro na API", { name: error instanceof Error ? error.name : "unknown" });
    send(req, res, 500, { error: "Erro interno" });
  }
}

const httpServer = createServer((req, res) => void handleHttp(req, res));

const engine = await elevenlabs.speechEngine.get(engineId);
engine.attach(httpServer, WS_PATH, {
  async onTranscript(transcript, signal, session) {
    const conversationId = session.conversationId ?? "";
    tracker.noteTranscript(conversationId, transcript);
    const call = await tracker.waitForCall(conversationId, BIND_WAIT_MS);
    if (!call) {
      console.error("voz: ligação sem pessoa vinculada", { conversationId });
      await session.sendResponse(
        "Desculpa, não consegui te identificar. Pode encerrar e ligar de novo?",
      );
      return;
    }
    const [past, enneagramType] = await Promise.all([
      readOrFallback(call.past, SPEECH_PATH_READ_TIMEOUT_MS, [], (reason) =>
        console.error("voz: leitura da memória demorou ou falhou", { conversationId, reason }),
      ),
      readOrFallback(call.enneagramType, SPEECH_PATH_READ_TIMEOUT_MS, null, (reason) =>
        console.error("voz: leitura do tipo demorou ou falhou", { conversationId, reason }),
      ),
    ]);
    // O Mentor fala primeiro: a pessoa já cai na ligação sendo recebida pelo nome.
    if (isCallStart(transcript)) {
      await session.sendResponse(greetingFor(call.caller, past.length > 0, enneagramType));
      return;
    }
    const turns = buildModelTurns(past, transcript);
    if (turns.length === 0) return;
    const hooks = tracker.turnHooks(conversationId);
    if (!hooks) return;
    try {
      await session.sendResponse(
        respond({
          caller: call.caller,
          enneagramType,
          isReturning: past.length > 0,
          turns,
          signal,
          hooks,
        }),
      );
    } catch (error) {
      if (signal.aborted) return; // a pessoa interrompeu: o turno novo assume
      console.error("voz: falha ao responder", {
        name: error instanceof Error ? error.name : "unknown",
      });
    }
  },
  onClose(session) {
    tracker.finish(session.conversationId ?? "", { cleanClose: true });
  },
  onDisconnect(session) {
    tracker.finish(session.conversationId ?? "", { cleanClose: false });
  },
  onError(error, session) {
    tracker.noteSessionError(session.conversationId ?? "");
    console.error("voz: erro no Speech Engine", { message: error.message });
  },
});

if (IS_PRODUCTION && ALLOWED_ORIGINS.length === 0) {
  console.warn(
    "voz: VOICE_ALLOWED_ORIGINS vazia em produção, nenhuma origem de navegador vai passar no CORS",
  );
}
if (!PHONE_DATA_ENABLED) {
  console.info(
    "voz: acesso por telefone DESLIGADO (histórico vazio, sem memória e sem tipo do Eneagrama); ligue com VOICE_PHONE_DATA_ENABLED=true só depois de ter login",
  );
}

let isShuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.info("voz: desligando", { signal });
  httpServer.close();
  const { closedCalls, drained } = await tracker.shutdown(SHUTDOWN_DRAIN_MS);
  console.info("voz: ligações encerradas no desligamento", { closedCalls, drained });
  process.exit(0);
}
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => void shutdown(signal));
}

httpServer.listen(PORT, () => {
  console.info(`voz: servidor na porta ${PORT} (WebSocket em ${WS_PATH}, health em /healthz)`);
});
