import { createHmac } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Route } from "@/routes/api/whatsapp/webhook";
import type { InboundJob } from "./handle-webhook.server";
import { createInMemoryStore } from "./testing/in-memory-store";
import { answerVerification, handleVerifiedWebhook } from "./webhook-endpoint.server";

const SECRET = "app-secret-de-teste";
const VERIFY = "verify-token-de-teste";
const PN = "PN1";

const connection = {
  id: 1,
  status: "connected",
  wabaId: "W1",
  phoneNumberId: PN,
  tokenCiphertext: "x",
  agentEnabled: true,
  allowlist: [],
};

const change = (field: string, value: Record<string, unknown>) => ({
  object: "whatsapp_business_account",
  entry: [
    { id: "W1", changes: [{ field, value: { metadata: { phone_number_id: PN }, ...value } }] },
  ],
});

const textPayload = (id: string, phoneNumberId = PN) => ({
  object: "whatsapp_business_account",
  entry: [
    {
      id: "W1",
      changes: [
        {
          field: "messages",
          value: {
            metadata: { phone_number_id: phoneNumberId },
            contacts: [{ wa_id: "5511999", profile: { name: "Ana" } }],
            messages: [
              { from: "5511999", id, timestamp: "1764676800", type: "text", text: { body: "oi" } },
            ],
          },
        },
      ],
    },
  ],
});

const bytes = (payload: unknown) => new TextEncoder().encode(JSON.stringify(payload));
const sign = (body: Uint8Array) =>
  `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`;

function setup() {
  const memory = createInMemoryStore({ connection });
  const jobs: InboundJob[] = [];
  const makeDeps = () => ({
    store: memory.store,
    enqueue: async (job: InboundJob) => void jobs.push(job),
  });
  return { memory, jobs, makeDeps };
}

describe("GET de verificação", () => {
  const url = (query: string) => new URL(`https://x.test/api/whatsapp/webhook?${query}`);

  test("devolve o challenge em texto puro quando o token confere", async () => {
    const res = answerVerification(
      url(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=1158201444`),
      VERIFY,
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("1158201444");
  });

  test.each([
    ["token errado", "hub.mode=subscribe&hub.verify_token=outro&hub.challenge=1"],
    ["modo errado", `hub.mode=unsubscribe&hub.verify_token=${VERIFY}&hub.challenge=1`],
    ["sem challenge", `hub.mode=subscribe&hub.verify_token=${VERIFY}`],
    ["sem parâmetros", ""],
  ])("403 com %s", (_name, query) => {
    expect(answerVerification(url(query), VERIFY).status).toBe(403);
  });
});

describe("POST processado", () => {
  test("grava a mensagem e enfileira o job com wamid, messageId e conversationId", async () => {
    const { memory, jobs, makeDeps } = setup();
    const res = await handleVerifiedWebhook(bytes(textPayload("wamid.1")), makeDeps);
    expect(res.status).toBe(200);
    expect(memory.messages).toHaveLength(1);
    expect(jobs).toEqual([
      { wamid: "wamid.1", messageId: 1, conversationId: memory.messages[0]?.conversationId },
    ]);
  });

  test("entrega duplicada não duplica a mensagem; reenfileira só enquanto não respondida", async () => {
    const { memory, jobs, makeDeps } = setup();
    await handleVerifiedWebhook(bytes(textPayload("wamid.1")), makeDeps);
    await handleVerifiedWebhook(bytes(textPayload("wamid.1")), makeDeps);
    expect(memory.messages).toHaveLength(1);
    expect(jobs).toHaveLength(2);

    memory.messages[0]!.status = "read";
    await handleVerifiedWebhook(bytes(textPayload("wamid.1")), makeDeps);
    expect(jobs).toHaveLength(2);
  });

  test("phone_number_id desconhecido é descartado com 200", async () => {
    const { memory, jobs, makeDeps } = setup();
    const res = await handleVerifiedWebhook(bytes(textPayload("wamid.1", "OUTRO")), makeDeps);
    expect(res.status).toBe(200);
    expect(memory.messages).toHaveLength(0);
    expect(jobs).toHaveLength(0);
  });

  test("eco do app grava a mensagem da equipe e pausa o agente por 12 h", async () => {
    const { memory, jobs, makeDeps } = setup();
    await handleVerifiedWebhook(bytes(textPayload("wamid.1")), makeDeps);
    const echo = change("smb_message_echoes", {
      message_echoes: [
        { id: "wamid.echo", to: "5511999", timestamp: "1764676900", text: { body: "equipe aqui" } },
      ],
    });
    const before = Date.now();
    expect((await handleVerifiedWebhook(bytes(echo), makeDeps)).status).toBe(200);

    const conversation = [...memory.conversations.values()][0]!;
    const pausedUntil = new Date(conversation.pausedUntil ?? 0).getTime();
    expect(pausedUntil - before).toBeGreaterThan(11.9 * 3600_000);
    expect(memory.messages[1]).toMatchObject({
      direction: "out",
      origin: "business_app",
      status: "sent",
    });
    expect(jobs).toHaveLength(1);
  });

  test("status de entrega atualiza a mensagem e não retrocede", async () => {
    const { memory, makeDeps } = setup();
    await handleVerifiedWebhook(bytes(textPayload("wamid.1")), makeDeps);
    const conversationId = memory.messages[0]!.conversationId;
    const { message } = await memory.store.insertMessage({
      conversationId,
      wamid: "wamid.out",
      direction: "out",
      origin: "agent",
      kind: "text",
      body: "x",
      status: "sent",
      waTimestamp: null,
    });
    const status = (value: string) =>
      change("messages", { statuses: [{ id: "wamid.out", status: value, timestamp: "1" }] });
    await handleVerifiedWebhook(bytes(status("read")), makeDeps);
    await handleVerifiedWebhook(bytes(status("delivered")), makeDeps);
    expect(memory.messages.find((m) => m.id === message.id)?.status).toBe("read");
  });

  test("account_update PARTNER_REMOVED desconecta a conexão", async () => {
    const { memory, makeDeps } = setup();
    const payload = change("account_update", {
      event: "PARTNER_REMOVED",
      waba_info: { waba_id: "W1" },
    });
    await handleVerifiedWebhook(bytes(payload), makeDeps);
    expect(memory.connection.status).toBe("disconnected");
  });

  test("falha ao processar devolve 500 para a Meta retentar; JSON inválido, 400", async () => {
    const { memory, makeDeps } = setup();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    memory.store.touchConversation = () => Promise.reject(new Error("db fora"));
    expect((await handleVerifiedWebhook(bytes(textPayload("wamid.1")), makeDeps)).status).toBe(500);
    expect(
      (await handleVerifiedWebhook(new TextEncoder().encode("{nao-json"), makeDeps)).status,
    ).toBe(400);
  });
});

describe("rota /api/whatsapp/webhook", () => {
  afterEach(() => vi.unstubAllEnvs());

  const handlers = Route.options.server?.handlers as unknown as {
    GET: (ctx: { request: Request }) => Response;
    POST: (ctx: { request: Request }) => Promise<Response>;
  };

  function stubEnv() {
    vi.stubEnv("META_APP_SECRET", SECRET);
    vi.stubEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", VERIFY);
  }
  const post = (body: Uint8Array, signature: string | null) =>
    new Request("https://x.test/api/whatsapp/webhook", {
      method: "POST",
      body: body as BodyInit,
      headers: signature ? { "x-hub-signature-256": signature } : {},
    });

  test("assinatura válida: 200", async () => {
    stubEnv();
    const body = bytes({ object: "whatsapp_business_account", entry: [] });
    expect((await handlers.POST({ request: post(body, sign(body)) })).status).toBe(200);
  });

  test("assinatura inválida, ausente ou de outro corpo: 401", async () => {
    stubEnv();
    const body = bytes({ entry: [] });
    for (const signature of [`sha256=${"0".repeat(64)}`, null, sign(bytes({ outro: 1 }))]) {
      expect((await handlers.POST({ request: post(body, signature) })).status).toBe(401);
    }
  });

  test("GET responde o challenge", async () => {
    stubEnv();
    const request = new Request(
      `https://x.test/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=42`,
    );
    expect(await handlers.GET({ request }).text()).toBe("42");
  });

  test("sem env configurada: 500, nunca aceita sem validar", async () => {
    vi.stubEnv("META_APP_SECRET", "");
    vi.stubEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const body = bytes({ entry: [] });
    expect((await handlers.POST({ request: post(body, sign(body)) })).status).toBe(500);
  });
});
