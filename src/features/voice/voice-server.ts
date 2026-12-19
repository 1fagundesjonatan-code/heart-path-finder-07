/**
 * Servidor da ligação de voz com o Mentor (ElevenLabs Speech Engine).
 * O ElevenLabs ouve e fala; aqui o Mentor pensa, com a mesma versão ativa do agente do WhatsApp.
 *
 * Rodar: pnpm voice:dev (lê .env.local). Exige PUBLIC_WS_URL (wss://.../ws) e ELEVENLABS_API_KEY.
 * Na primeira vez cria o Speech Engine e imprime o ELEVENLABS_SPEECH_ENGINE_ID para guardar no env.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { z } from "zod";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import {
  buildModelTurns,
  greetingFor,
  isCallStart,
  transcriptToTurns,
  type SpeechTranscript,
  type VoiceCaller,
  type VoiceTurn,
} from "./domain/voice-session";
import { createVoiceResponder } from "./voice-reply.server";

const PORT = Number(process.env.VOICE_PORT ?? process.env.PORT ?? 3001);
const WS_PATH = "/ws";
const MENTOR_VOICE_ID = "DteIEjMXUS22aWAXO1zG"; // Marcelo (biblioteca pública), até clonar a voz do Jonatan
const BIND_WAIT_MS = 5_000;
// shortcut: memória num arquivo (no Render, disco persistente via VOICE_MEMORY_FILE); trocar por tabela no Supabase antes de abrir ao público.
const MEMORY_FILE =
  process.env.VOICE_MEMORY_FILE ?? join(tmpdir(), "the-self-map-voice-memory.json");

const sessionRequestSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  phone: z.string().regex(/^\d{10,15}$/),
  enneagramType: z.number().int().min(1).max(9).nullable(),
});
const historyRequestSchema = sessionRequestSchema.pick({ phone: true });
const bindRequestSchema = z.object({
  sessionKey: z.string().uuid(),
  conversationId: z.string().min(1).max(200),
});

type Memory = Record<string, VoiceTurn[]>;

async function loadMemory(): Promise<Memory> {
  try {
    return JSON.parse(await readFile(MEMORY_FILE, "utf8")) as Memory;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

const memory = await loadMemory();
const pendingCallers = new Map<string, VoiceCaller>();
const boundCallers = new Map<string, VoiceCaller>();
const lastTranscripts = new Map<string, SpeechTranscript>();

async function saveCall(conversationId: string): Promise<void> {
  const caller = boundCallers.get(conversationId);
  const transcript = lastTranscripts.get(conversationId);
  boundCallers.delete(conversationId);
  lastTranscripts.delete(conversationId);
  if (!caller || !transcript) return;
  memory[caller.key] = [...(memory[caller.key] ?? []), ...transcriptToTurns(transcript)];
  await writeFile(MEMORY_FILE, JSON.stringify(memory));
  console.info("voz: ligação salva", { conversationId, turns: transcript.length });
}

async function waitForCaller(conversationId: string): Promise<VoiceCaller | null> {
  const deadline = Date.now() + BIND_WAIT_MS;
  while (Date.now() < deadline) {
    const caller = boundCallers.get(conversationId);
    if (caller) return caller;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}

const elevenlabs = new ElevenLabsClient();

async function ensureEngine(): Promise<string> {
  const wsUrl = process.env.PUBLIC_WS_URL;
  if (!wsUrl?.startsWith("wss://")) throw new Error("PUBLIC_WS_URL precisa ser wss://.../ws");
  const config = {
    // o ElevenLabs exige os cabeçalhos explícitos ao trocar a URL; o do ngrok pula a página de aviso do plano grátis
    speechEngine: { wsUrl, requestHeaders: { "ngrok-skip-browser-warning": "1" } },
    tts: { voiceId: MENTOR_VOICE_ID, modelId: "eleven_v4_turbo" as const },
    language: "pt",
    // Só voz de verdade interrompe o Guia: "uhum", "tá" e afins não cortam a fala, e ele espera a pessoa terminar.
    turn: {
      turnEagerness: "patient" as const,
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
  const existingId = process.env.ELEVENLABS_SPEECH_ENGINE_ID;
  if (existingId) {
    await elevenlabs.speechEngine.update(existingId, config);
    return existingId;
  }
  const engine = await elevenlabs.speechEngine.create({ name: "Mentor The Self Map", ...config });
  console.info(
    `voz: Speech Engine criado. Guarde no .env.local: ELEVENLABS_SPEECH_ENGINE_ID=${engine.engineId}`,
  );
  return engine.engineId;
}

const engineId = await ensureEngine();
const respond = createVoiceResponder(createServiceRoleClient());

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, ngrok-skip-browser-warning",
  });
  res.end(JSON.stringify(body));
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
  const file = target.startsWith(WEB_DIR) && extname(target) ? target : join(WEB_DIR, "index.html");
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
  if (req.method === "OPTIONS") return send(res, 204, {});
  if (req.method === "GET" && req.url === "/api/voice/health") return send(res, 200, { ok: true });
  try {
    if (req.method === "POST" && req.url === "/api/voice/session") {
      const input = sessionRequestSchema.parse(await readJson(req));
      const caller: VoiceCaller = {
        key: input.phone,
        firstName: input.firstName,
        enneagramType: input.enneagramType,
      };
      const sessionKey = crypto.randomUUID();
      pendingCallers.set(sessionKey, caller);
      const { token } = await elevenlabs.conversationalAi.conversations.getWebrtcToken({
        agentId: engineId,
      });
      return send(res, 200, { token, sessionKey });
    }
    if (req.method === "POST" && req.url === "/api/voice/bind") {
      const input = bindRequestSchema.parse(await readJson(req));
      const caller = pendingCallers.get(input.sessionKey);
      if (!caller) return send(res, 404, { error: "Sessão não encontrada" });
      pendingCallers.delete(input.sessionKey);
      boundCallers.set(input.conversationId, caller);
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST" && req.url === "/api/voice/history") {
      const input = historyRequestSchema.parse(await readJson(req));
      return send(res, 200, { turns: memory[input.phone] ?? [] });
    }
    if (req.method === "GET" && WEB_DIR) return await serveWeb(req, res);
    send(res, 404, { error: "Não encontrado" });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return send(res, 400, { error: "Requisição inválida" });
    console.error("voz: erro na API", { name: error instanceof Error ? error.name : "unknown" });
    send(res, 500, { error: "Erro interno" });
  }
}

const httpServer = createServer((req, res) => void handleHttp(req, res));

const engine = await elevenlabs.speechEngine.get(engineId);
engine.attach(httpServer, WS_PATH, {
  async onTranscript(transcript, signal, session) {
    const conversationId = session.conversationId ?? "";
    lastTranscripts.set(conversationId, transcript);
    const caller = await waitForCaller(conversationId);
    if (!caller) {
      console.error("voz: ligação sem pessoa vinculada", { conversationId });
      await session.sendResponse(
        "Desculpa, não consegui te identificar. Pode encerrar e ligar de novo?",
      );
      return;
    }
    const past = memory[caller.key] ?? [];
    // O Mentor fala primeiro: a pessoa já cai na ligação sendo recebida pelo nome.
    if (isCallStart(transcript)) {
      await session.sendResponse(greetingFor(caller, past.length > 0));
      return;
    }
    const turns = buildModelTurns(past, transcript);
    if (turns.length === 0) return;
    try {
      await session.sendResponse(respond({ caller, isReturning: past.length > 0, turns, signal }));
    } catch (error) {
      if (signal.aborted) return; // a pessoa interrompeu: o turno novo assume
      console.error("voz: falha ao responder", {
        name: error instanceof Error ? error.name : "unknown",
      });
    }
  },
  onClose(session) {
    void saveCall(session.conversationId ?? "");
  },
  onDisconnect(session) {
    void saveCall(session.conversationId ?? "");
  },
  onError(error) {
    console.error("voz: erro no Speech Engine", { message: error.message });
  },
});

httpServer.listen(PORT, () => {
  console.info(`voz: servidor em http://localhost:${PORT} (WebSocket em ${WS_PATH})`);
});
