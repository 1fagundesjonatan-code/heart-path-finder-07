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
import { detectCrisisSignals } from "@/features/agent/domain/crisis";
import {
  CRISIS_FAREWELL_CLOSE_DELAY_MS,
  crisisFarewellFor,
  FAREWELL_CLOSE_DELAY_MS,
  farewellFor,
} from "./domain/call-limits";
import { endRequestSchema } from "./domain/end-request";
import { errorCodeOf, type VoicePlatform } from "./domain/voice-call-records";
import {
  buildModelTurns,
  greetingFor,
  isCallStart,
  resolveConsentVersion,
  sessionRequestSchema,
  type VoiceCaller,
} from "./domain/voice-session";
import {
  countActiveCalls,
  createDrain,
  DRAINING_MESSAGE,
  DRAINING_RETRY_AFTER_SECONDS,
} from "./domain/drain";
import { createRateLimiter } from "./domain/rate-limit";
import { retryWithBackoff } from "./domain/retry";
import { RECOVERY_PHRASE } from "./domain/turn-guard";
import {
  createAttemptRecorder,
  createAttemptSampler,
  phoneHashOf,
  type VoiceAttemptInput,
} from "./domain/voice-attempts";
import { readOrFallback } from "./domain/with-timeout";
import {
  ENGINE_BOOT_RETRY_DELAYS_MS,
  isCallsPaused,
  isNgrokUrl,
  isPhoneDataEnabled,
  parseAllowedOrigins,
  PAUSED_MESSAGE,
  PAUSED_RETRY_AFTER_SECONDS,
  resolveClientIp,
  resolveCorsOrigin,
  resolvePhoneHashKey,
  resolvePort,
  STARTING_MESSAGE,
} from "./domain/voice-config";
import { createVoiceCallTracker, STORE_RETRY_DELAYS_MS } from "./voice-call-tracker.server";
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
/** Cada ligação faz um `/bind` e (no máximo) um `/end`; os limites ficam acima do teto de sessões por IP (10/h) para não barrar uso legítimo. */
const BIND_PER_IP_PER_HOUR = 30;
const END_PER_IP_PER_HOUR = 30;
const RATE_LIMITED_MESSAGE = "Muitas tentativas por enquanto. Tente de novo em alguns minutos.";

const rateLimiter = createRateLimiter({
  sessionIp: { limit: SESSIONS_PER_IP_PER_HOUR, windowMs: HOUR_MS },
  sessionPhone: { limit: SESSIONS_PER_PHONE_PER_HOUR, windowMs: HOUR_MS },
  sessionGlobal: { limit: SESSIONS_GLOBAL_PER_HOUR, windowMs: HOUR_MS },
  historyIp: { limit: HISTORY_PER_IP_PER_HOUR, windowMs: HOUR_MS },
  bindIp: { limit: BIND_PER_IP_PER_HOUR, windowMs: HOUR_MS },
  endIp: { limit: END_PER_IP_PER_HOUR, windowMs: HOUR_MS },
});
const attemptSampler = createAttemptSampler();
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
/** Depois da drenagem (ver `domain/drain.ts`), o tempo máximo para gravar o fim das ligações que sobraram. */
const SHUTDOWN_DRAIN_MS = 5_000;
/** Pula a criação/atualização do Speech Engine (teste local sem desviar as ligações do servidor ativo). */
const SKIP_ENGINE_SYNC = process.env.VOICE_SKIP_ENGINE_SYNC === "1";
/** Manutenção: `VOICE_CALLS_PAUSED=true` recusa ligações novas (503); as em andamento seguem. Mudar o valor no painel faz um deploy, e o deploy drena. */
const CALLS_PAUSED = isCallsPaused(process.env);
/** Chave do HMAC do telefone nas tentativas (`voice_call_attempts.phone_hash`). Sem ela as tentativas ficam sem hash. */
const PHONE_HASH_KEY = resolvePhoneHashKey(process.env);

const historyRequestSchema = sessionRequestSchema.pick({ phone: true });
const bindRequestSchema = z.object({
  sessionKey: z.string().uuid(),
  conversationId: z.string().min(1).max(200),
});

type PendingSession = {
  caller: VoiceCaller;
  platform: VoicePlatform | null;
  /** Versão do aceite da transcrição; `null` = sem consentimento. */
  consentVersion: string | null;
  createdAt: number;
};

const pendingSessions = new Map<string, PendingSession>();
/** Conexões do Speech Engine já estabelecidas (`onInit`), com ou sem `/bind`: a drenagem as espera. */
const connectedConversations = new Set<string>();
/** Sessões abertas por conversationId, para o servidor fechar uma ligação (duração máxima). */
const sessions = new Map<string, { close(): void }>();
/** Ligações com despedida já agendada, para não agendar duas vezes. */
const closingConversations = new Set<string>();

/** Ligações abertas e a caminho; ver `countActiveCalls`. */
function activeCallCount(): number {
  return countActiveCalls({
    boundConversationIds: tracker.openConversationIds(),
    connectedConversationIds: connectedConversations,
    pendingCreatedAts: [...pendingSessions.values()].map((pending) => pending.createdAt),
    now: Date.now(),
  });
}

/**
 * Passou o teto mais a folga e a pessoa não falou mais. Ligação que já está em despedida fecha pelo timer
 * da despedida (que dá tempo de o áudio tocar): este timer não pode cortá-la no meio.
 */
function closeOnSilentLimit(conversationId: string): void {
  if (closingConversations.has(conversationId)) return;
  closeByServer(conversationId);
}

/** O servidor encerra a ligação (duração máxima): o fim é `completed`, e o fechamento do WebSocket fecha o registro. */
function closeByServer(conversationId: string): void {
  if (!sessions.has(conversationId)) return;
  console.info("voz: duração máxima, encerrando a ligação", { conversationId });
  tracker.markServerEnded(conversationId);
  sessions.get(conversationId)?.close();
}

const drain = createDrain({ openCalls: activeCallCount });
const admin = createServiceRoleClient();
const repository = createVoiceCallsRepository(admin);
const tracker = createVoiceCallTracker(repository, {
  phoneDataEnabled: PHONE_DATA_ENABLED,
  onSilentLimit: closeOnSilentLimit,
});
const attempts = createAttemptRecorder({
  write: (attempt) =>
    retryWithBackoff(() => repository.recordAttempt(attempt), { delaysMs: STORE_RETRY_DELAYS_MS }),
  onFailure: (error, attempt) =>
    console.error("voz: falha ao gravar tentativa", {
      outcome: attempt.outcome,
      name: error instanceof Error ? error.name : "unknown",
    }),
});

const elevenlabs = new ElevenLabsClient();

/** Pronto para ligações: Speech Engine criado/atualizado e anexado. Enquanto falso, `/healthz` responde 503. */
let isReady = false;
let engineId: string | null = null;

class EngineConfigError extends Error {}

async function ensureEngine(): Promise<string> {
  const existingId = process.env.ELEVENLABS_SPEECH_ENGINE_ID?.trim();
  if (SKIP_ENGINE_SYNC) {
    if (!existingId) {
      throw new EngineConfigError("VOICE_SKIP_ENGINE_SYNC=1 exige ELEVENLABS_SPEECH_ENGINE_ID");
    }
    console.info("voz: VOICE_SKIP_ENGINE_SYNC=1, Speech Engine não foi criado nem atualizado");
    return existingId;
  }
  const wsUrl = process.env.PUBLIC_WS_URL;
  if (!wsUrl?.startsWith("wss://")) {
    throw new EngineConfigError("PUBLIC_WS_URL precisa ser wss://.../ws");
  }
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

/** Tentativa de tráfego anônimo: amostrada por IP e com teto global (ver `createAttemptSampler`), nunca uma linha por requisição. */
function recordAttempt(req: IncomingMessage, input: VoiceAttemptInput): void {
  if (attemptSampler.shouldRecord(input.outcome, clientKey(req))) attempts.record(input);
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

/** Corpo do `/session` lido sem lançar: quem chama decide o que fazer com um corpo inválido. */
async function readSessionBody(req: IncomingMessage) {
  return sessionRequestSchema.safeParse(await readJson(req));
}

// shortcut: sem login ainda, a identidade vem do app sem verificação; exigir sessão do Supabase antes de produção.
async function handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const pathname = new URL(req.url ?? "/", "http://local").pathname;
  if (req.method === "OPTIONS") return send(req, res, 204, {});
  // 503 enquanto o Speech Engine sobe: o Render só manda tráfego (e só conclui o deploy) com 2xx/3xx.
  // 200 também na drenagem e na pausa: o health check não pode tirar do ar quem ainda está numa ligação.
  if (req.method === "GET" && pathname === "/healthz") {
    const body = { ready: isReady, draining: drain.isDraining(), paused: CALLS_PAUSED };
    return isReady
      ? send(req, res, 200, { ok: true, ...body })
      : send(req, res, 503, { ok: false, ...body });
  }
  try {
    if (req.method === "POST" && pathname === "/api/voice/session") {
      const parsed = await readSessionBody(req);
      if (!parsed.success) {
        recordAttempt(req, { outcome: "invalid_request" });
        return send(req, res, 400, { error: "Requisição inválida" });
      }
      const input = parsed.data;
      const attempt = {
        platform: input.platform ?? null,
        phoneHash: phoneHashOf(input.phone, PHONE_HASH_KEY),
      };
      if (CALLS_PAUSED) {
        recordAttempt(req, { ...attempt, outcome: "paused" });
        return send(
          req,
          res,
          503,
          { error: PAUSED_MESSAGE, retryAfterSeconds: PAUSED_RETRY_AFTER_SECONDS },
          { "retry-after": String(PAUSED_RETRY_AFTER_SECONDS) },
        );
      }
      if (drain.isDraining()) {
        recordAttempt(req, { ...attempt, outcome: "draining" });
        return send(
          req,
          res,
          503,
          { error: DRAINING_MESSAGE, retryAfterSeconds: DRAINING_RETRY_AFTER_SECONDS },
          { "retry-after": String(DRAINING_RETRY_AFTER_SECONDS) },
        );
      }
      if (!isReady || !engineId) {
        console.warn("voz: sessão recusada, o Speech Engine ainda não está pronto");
        // sem desfecho próprio no banco: `draining` + error_code "starting" (mesmo 503 de deploy)
        recordAttempt(req, { ...attempt, outcome: "draining", errorCode: "starting" });
        return send(
          req,
          res,
          503,
          { error: STARTING_MESSAGE, retryAfterSeconds: DRAINING_RETRY_AFTER_SECONDS },
          { "retry-after": String(DRAINING_RETRY_AFTER_SECONDS) },
        );
      }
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
        recordAttempt(req, { ...attempt, outcome: "rate_limited" });
        return sendRateLimited(req, res, limit.retryAfterMs);
      }
      let token: string;
      try {
        ({ token } = await elevenlabs.conversationalAi.conversations.getWebrtcToken({
          agentId: engineId,
        }));
      } catch (error) {
        console.error("voz: falha ao pedir o token ao ElevenLabs", {
          name: error instanceof Error ? error.name : "unknown",
        });
        attempts.record({ ...attempt, outcome: "token_error", errorCode: errorCodeOf(error) });
        return send(req, res, 502, {
          error: "Não foi possível iniciar a ligação agora. Tente de novo.",
        });
      }
      const sessionKey = crypto.randomUUID();
      dropExpiredPendingSessions(now);
      const consentVersion = resolveConsentVersion(input);
      if (input.consent && !consentVersion) {
        console.warn("voz: consent sem consentVersion, a transcrição não será gravada");
      }
      pendingSessions.set(sessionKey, {
        caller: { key: input.phone, firstName: input.firstName },
        platform: input.platform ?? null,
        consentVersion,
        createdAt: now,
      });
      attempts.record({ ...attempt, outcome: "session_created" });
      return send(req, res, 200, { token, sessionKey });
    }
    if (req.method === "POST" && pathname === "/api/voice/bind") {
      const bindLimit = rateLimiter.check([{ scope: "bindIp", key: clientKey(req) }], Date.now());
      if (!bindLimit.allowed) {
        console.warn("voz: limite de bind atingido");
        return sendRateLimited(req, res, bindLimit.retryAfterMs);
      }
      const input = bindRequestSchema.parse(await readJson(req));
      const pending = pendingSessions.get(input.sessionKey);
      if (!pending) {
        // servidor reiniciou ou a sessão expirou: a ligação vai falar sem pessoa vinculada
        console.warn("voz: bind sem sessão pendente", { conversationId: input.conversationId });
        recordAttempt(req, { outcome: "bind_not_found", conversationId: input.conversationId });
        return send(req, res, 404, { error: "Sessão não encontrada" });
      }
      pendingSessions.delete(input.sessionKey);
      tracker.bind({
        conversationId: input.conversationId,
        caller: pending.caller,
        platform: pending.platform,
        consentVersion: pending.consentVersion,
      });
      return send(req, res, 200, { ok: true });
    }
    if (req.method === "POST" && pathname === "/api/voice/end") {
      const endLimit = rateLimiter.check([{ scope: "endIp", key: clientKey(req) }], Date.now());
      if (!endLimit.allowed) {
        console.warn("voz: limite de end atingido");
        return sendRateLimited(req, res, endLimit.retryAfterMs);
      }
      const input = endRequestSchema.parse(await readJson(req));
      // desconhecida ou já fechada: sem efeito e sem erro (o app ignora 404 e isto não é falha)
      const marked = tracker.requestEnd(input.conversationId, input.reason);
      if (!marked) console.info("voz: aviso de fim para ligação desconhecida ou já fechada");
      return send(req, res, 204, {});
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
    if (error instanceof BodyTooLargeError) {
      if (pathname === "/api/voice/session") recordAttempt(req, { outcome: "invalid_request" });
      return send(req, res, 413, { error: "Requisição grande demais" });
    }
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      if (pathname === "/api/voice/session") recordAttempt(req, { outcome: "invalid_request" });
      return send(req, res, 400, { error: "Requisição inválida" });
    }
    console.error("voz: erro na API", { name: error instanceof Error ? error.name : "unknown" });
    send(req, res, 500, { error: "Erro interno" });
  }
}

const httpServer = createServer((req, res) => void handleHttp(req, res));

/**
 * Fala a despedida e fecha a sessão depois do áudio (uma vez por ligação). A ligação entra em
 * `closingConversations` e o timer de fechamento é armado ANTES do `await`: dois turnos seguidos não
 * falam a despedida duas vezes, e uma falha no envio não deixa a ligação sem fechar (o timer do teto
 * pula ligações em fechamento).
 */
async function endWithFarewell(
  conversationId: string,
  text: string,
  closeDelayMs: number,
  session: { sendResponse(text: string): Promise<void> },
): Promise<void> {
  if (closingConversations.has(conversationId)) return;
  closingConversations.add(conversationId);
  tracker.markServerEnded(conversationId);
  setTimeout(() => closeByServer(conversationId), closeDelayMs).unref();
  try {
    await session.sendResponse(text);
  } catch (error) {
    console.error("voz: falha ao falar a despedida", {
      conversationId,
      name: error instanceof Error ? error.name : "unknown",
    });
  }
}

/** Anexa o Speech Engine ao servidor HTTP (WebSocket). Só roda com o engine pronto. */
async function attachEngine(id: string): Promise<void> {
  const engine = await elevenlabs.speechEngine.get(id);
  type TranscriptHandler = NonNullable<Parameters<typeof engine.attach>[2]["onTranscript"]>;
  const handleTranscript = async (
    ...[transcript, signal, rawSession]: Parameters<TranscriptHandler>
  ) => {
    const conversationId = rawSession.conversationId ?? "";
    // tudo o que sai para o Speech Engine passa por aqui: a transcrição gravada leva o que o Guia de fato falou
    const session = tracker.recordedSession(conversationId, transcript, rawSession);
    sessions.set(conversationId, rawSession);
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
    const time = tracker.checkTime(conversationId);
    // Passou de 30 min: despedida fixa e fecha. Em crise, a despedida traz a orientação de apoio (CVV 188).
    if (time.status === "over") {
      const inCrisis = detectCrisisSignals(turns.at(-1)?.content ?? "");
      await endWithFarewell(
        conversationId,
        inCrisis ? crisisFarewellFor(call.caller) : farewellFor(call.caller),
        inCrisis ? CRISIS_FAREWELL_CLOSE_DELAY_MS : FAREWELL_CLOSE_DELAY_MS,
        session,
      );
      return;
    }
    const hooks = tracker.turnHooks(conversationId);
    if (!hooks) return;
    try {
      await session.sendResponse(
        respond({
          caller: call.caller,
          enneagramType,
          isReturning: past.length > 0,
          timeNotice: time.notice,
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
      // último recurso (a guarda do turno não lança, então isto é um bug): nunca deixar a pessoa no vácuo
      try {
        await session.sendResponse(RECOVERY_PHRASE);
      } catch (recoveryError) {
        console.error("voz: falha ao falar a recuperação", {
          name: recoveryError instanceof Error ? recoveryError.name : "unknown",
        });
      }
    }
  };
  engine.attach(httpServer, WS_PATH, {
    onInit(conversationId, session) {
      connectedConversations.add(conversationId);
      sessions.set(conversationId, session);
    },
    // Nunca rejeita: a guarda do turno já recuperou a fala, e uma rejeição o SDK repassaria a `onError`,
    // que marcaria a ligação como `error` sem ter sido erro de sessão.
    async onTranscript(transcript, signal, session) {
      try {
        await handleTranscript(transcript, signal, session);
      } catch (error) {
        if (signal.aborted) return;
        console.error("voz: falha ao tratar a fala", {
          name: error instanceof Error ? error.name : "unknown",
        });
      }
    },
    onClose(session) {
      releaseSession(session.conversationId);
      tracker.finish(session.conversationId ?? "", { cleanClose: true });
    },
    onDisconnect(session) {
      releaseSession(session.conversationId);
      tracker.finish(session.conversationId ?? "", { cleanClose: false });
    },
    onError(error, session) {
      tracker.noteSessionError(session.conversationId ?? "");
      console.error("voz: erro no Speech Engine", { message: error.message });
    },
  });
}

function releaseSession(conversationId: string | undefined): void {
  if (!conversationId) return;
  connectedConversations.delete(conversationId);
  sessions.delete(conversationId);
  closingConversations.delete(conversationId);
}

/**
 * Sobe o Speech Engine com até 5 tentativas (~55 s). Enquanto isso o servidor já escuta e `/healthz`
 * responde 503 (`ready: false`): o Render segura o deploy novo e o antigo segue com o tráfego.
 * Config inválida não repete. Esgotadas as tentativas, sai com erro para o Render marcar o deploy como falho.
 */
async function bootEngine(): Promise<void> {
  const retry = <T>(task: () => Promise<T>) =>
    retryWithBackoff(task, {
      delaysMs: ENGINE_BOOT_RETRY_DELAYS_MS,
      shouldRetry: (error) => !(error instanceof EngineConfigError),
      onRetry: (error, attempt) =>
        console.warn("voz: Speech Engine indisponível, tentando de novo", {
          attempt,
          name: error instanceof Error ? error.name : "unknown",
        }),
    });
  try {
    const id = await retry(ensureEngine);
    await retry(() => attachEngine(id));
    engineId = id;
    isReady = true;
    console.info("voz: Speech Engine pronto", { engineId: id });
  } catch (error) {
    console.error("voz: não foi possível subir o Speech Engine, encerrando", {
      name: error instanceof Error ? error.name : "unknown",
      message: error instanceof Error ? error.message : undefined,
    });
    process.exit(1);
  }
}

if (IS_PRODUCTION && ALLOWED_ORIGINS.length === 0) {
  console.warn(
    "voz: VOICE_ALLOWED_ORIGINS vazia em produção, nenhuma origem de navegador vai passar no CORS",
  );
}
if (!PHONE_HASH_KEY) {
  console.warn(
    "voz: VOICE_PHONE_HASH_KEY ausente ou curta (mínimo 32 caracteres): as tentativas de ligação serão gravadas sem phone_hash",
  );
}
if (CALLS_PAUSED) {
  console.warn("voz: VOICE_CALLS_PAUSED=true, ligações novas recusadas (as em andamento seguem)");
}
if (!PHONE_DATA_ENABLED) {
  console.info(
    "voz: acesso por telefone DESLIGADO (histórico vazio, sem memória e sem tipo do Eneagrama); ligue com VOICE_PHONE_DATA_ENABLED=true só depois de ter login",
  );
}

let isShuttingDown = false;
/**
 * Deploy (SIGTERM): não encerra as ligações abertas. O servidor continua de pé (sessões novas
 * recebem 503, `/healthz` segue 200), espera as ligações terminarem sozinhas até `DRAIN_MAX_MS` e só
 * então grava o fim do que sobrou e sai. O Render precisa de `maxShutdownDelaySeconds` maior que o teto.
 */
async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    // segundo sinal (ex.: Ctrl-C de novo no dev): sai já, sem esperar a drenagem
    console.warn("voz: segundo sinal de desligamento, saindo sem drenar", { signal });
    process.exit(1);
  }
  isShuttingDown = true;
  console.info("voz: drenando ligações antes de desligar", {
    signal,
    openCalls: activeCallCount(),
  });
  const { remainingCalls, waitedMs } = await drain.start();
  console.info("voz: drenagem terminou", { remainingCalls, waitedMs });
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
  void bootEngine();
});
