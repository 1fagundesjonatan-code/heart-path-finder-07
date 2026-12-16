import { afterEach, describe, expect, test, vi } from "vitest";
import { CRISIS_RESPONSE } from "../domain/crisis";
import {
  AI_NOTICE,
  HANDOFF_NOTICE,
  OPT_IN_CONFIRMATION,
  OPT_OUT_CONFIRMATION,
  UNSUPPORTED_MEDIA_NOTICE,
} from "../domain/whatsapp/notices";
import type { LeadStage } from "@/shared/lead-stage";
import { getLeadStageSkipReason } from "../domain/whatsapp/gate";
import { handleWebhookEvents } from "./handle-webhook.server";
import { GraphApiError } from "./graph-client.server";
import { processInboundMessage, type GenerateResult, type ReplyDeps } from "./reply.server";
import type { ConnectionRecord } from "./store";
import { createInMemoryStore } from "./testing/in-memory-store";

const text = (value: string): GenerateResult => ({ kind: "text", text: value });

const NOW = new Date("2026-12-02T15:00:00Z");
const PHONE = "5511999990000";

const baseConnection: ConnectionRecord = {
  id: 1,
  status: "connected",
  wabaId: "W1",
  phoneNumberId: "PN1",
  tokenCiphertext: "cipher",
  agentEnabled: true,
  allowlist: [],
};

type Scenario = { connection?: Partial<ConnectionRecord>; dailyLimit?: number };

function setup({ connection = {}, dailyLimit = 30 }: Scenario = {}) {
  const memory = createInMemoryStore({
    connection: { ...baseConnection, ...connection },
    now: () => NOW,
  });
  const sent: { to?: string; recipient?: string; body: string; token: string }[] = [];
  const typing: string[] = [];
  const generate = vi.fn<ReplyDeps["generate"]>(async () => text("Resposta do agente"));
  const recordCrisis = vi.fn<ReplyDeps["recordCrisis"]>(async () => undefined);
  const graph = {
    sendText: vi.fn<ReplyDeps["graph"]["sendText"]>(async (args) => {
      sent.push({ to: args.to, recipient: args.recipient, body: args.body, token: args.token });
      return { wamid: `wamid.out.${sent.length}` };
    }),
    markReadWithTyping: vi.fn<ReplyDeps["graph"]["markReadWithTyping"]>(async ({ wamid }) => {
      typing.push(wamid);
    }),
  };
  const deps: ReplyDeps = {
    store: memory.store,
    graph,
    decryptToken: (cipher) => `plain:${cipher}`,
    generate,
    recordCrisis,
    dailyLimit,
    now: () => NOW,
  };

  let counter = 0;
  /** Recebe pelo caminho real do webhook, para o estado ficar igual ao de produção. */
  async function receive(
    text: string | null,
    options: { kind?: "text" | "audio"; phone?: string | null; bsuid?: string | null } = {},
  ) {
    counter += 1;
    const phone = options.phone === undefined ? PHONE : options.phone;
    await handleWebhookEvents(
      [
        {
          type: "message",
          phoneNumberId: "PN1",
          wamid: `wamid.in.${counter}`,
          contact: { phone, bsuid: options.bsuid ?? null },
          contactName: "Ana",
          kind: options.kind ?? "text",
          text,
          sentAt: new Date(NOW.getTime() - 60_000).toISOString(),
        },
      ],
      { store: memory.store, enqueue: async () => undefined, now: () => NOW },
    );
    return memory.messages.at(-1)!.id;
  }
  const bodies = () => sent.map((s) => s.body);

  return { memory, deps, graph, generate, recordCrisis, sent, typing, receive, bodies };
}

afterEach(() => vi.restoreAllMocks());

describe("resposta normal", () => {
  test("primeira mensagem: aviso de IA, lido+digitando, resposta do agente e marcações", async () => {
    const s = setup();
    const id = await s.receive("Como funciona o teste?");
    const outcome = await processInboundMessage(id, s.deps);

    expect(outcome).toEqual({ kind: "replied" });
    expect(s.bodies()).toEqual([AI_NOTICE, "Resposta do agente"]);
    expect(s.sent.every((m) => m.token === "plain:cipher" && m.to === PHONE)).toBe(true);
    expect(s.typing).toEqual(["wamid.in.1"]);
    expect(s.memory.messages.find((m) => m.id === id)?.status).toBe("read");
    expect(s.memory.contacts[0]?.noticeSentAt).not.toBeNull();
    expect(s.memory.agentMessages().map((m) => m.status)).toEqual(["sent", "sent"]);
  });

  test("segunda mensagem não repete o aviso e o histórico vai ao modelo em ordem", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("oi"), s.deps);
    s.sent.length = 0;
    const second = await s.receive("e o preço?");
    await processInboundMessage(second, s.deps);

    expect(s.bodies()).toEqual(["Resposta do agente"]);
    const turns = s.generate.mock.calls.at(-1)![0].turns;
    expect(turns.map((t) => t.role)).toEqual(["user", "assistant", "assistant", "user"]);
    expect(turns.at(-1)).toEqual({ role: "user", content: "e o preço?" });
  });

  test("converte markdown e divide respostas longas", async () => {
    const s = setup();
    s.generate.mockResolvedValue(text(`## Título\n\n**negrito** ${"palavra ".repeat(700)}`));
    await s.receive("oi");
    await processInboundMessage(1, s.deps);
    const reply = s.bodies().slice(1);
    expect(reply.length).toBeGreaterThan(1);
    expect(reply[0]).toContain("*Título*");
    expect(reply.every((part) => part.length <= 4096)).toBe(true);
  });

  test("contato sem telefone recebe por BSUID (recipient)", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("oi", { phone: null, bsuid: "BR.123" }), s.deps);
    expect(s.sent[0]).toMatchObject({ recipient: "BR.123", to: undefined });
  });
});

describe("gate: quando NÃO responde", () => {
  test.each([
    ["agente desligado", { connection: { agentEnabled: false } }, "agent_disabled"],
    [
      "conexão precisa reconectar",
      { connection: { status: "needs_reconnect" } },
      "connection_not_connected",
    ],
    ["fora da allowlist", { connection: { allowlist: ["5511888880000"] } }, "not_in_allowlist"],
    ["limite diário", { dailyLimit: 0 }, "daily_limit"],
  ] satisfies [string, Scenario, string][])("%s", async (_name, scenario, reason) => {
    const s = setup(scenario);
    const id = await s.receive("oi");
    const outcome = await processInboundMessage(id, s.deps);
    expect(outcome).toEqual({ kind: "skipped", reason });
    expect(s.sent).toHaveLength(0);
    expect(s.generate).not.toHaveBeenCalled();
    expect(s.memory.messages.find((m) => m.id === id)).toMatchObject({
      status: "skipped",
      errorCode: reason,
    });
  });

  test("na allowlist responde", async () => {
    const s = setup({ connection: { allowlist: [PHONE] } });
    expect(await processInboundMessage(await s.receive("oi"), s.deps)).toEqual({ kind: "replied" });
  });

  test("janela de 24 h fechada", async () => {
    const s = setup();
    const id = await s.receive("oi");
    [...s.memory.conversations.values()][0]!.lastInboundAt = new Date(
      NOW.getTime() - 25 * 3600_000,
    ).toISOString();
    expect(await processInboundMessage(id, s.deps)).toEqual({
      kind: "skipped",
      reason: "outside_window",
    });
  });

  test("eco do app pausa o agente e a mensagem seguinte não é respondida", async () => {
    const s = setup();
    await handleWebhookEvents(
      [
        {
          type: "message",
          phoneNumberId: "PN1",
          wamid: "wamid.in.0",
          contact: { phone: PHONE, bsuid: null },
          contactName: null,
          kind: "text",
          text: "oi",
          sentAt: NOW.toISOString(),
        },
        {
          type: "echo",
          phoneNumberId: "PN1",
          wamid: "wamid.echo",
          to: { phone: PHONE, bsuid: null },
          text: "Oi, aqui é a equipe",
          sentAt: NOW.toISOString(),
        },
      ],
      { store: s.memory.store, enqueue: async () => undefined, now: () => NOW },
    );
    const outcome = await processInboundMessage(1, s.deps);
    expect(outcome).toEqual({ kind: "skipped", reason: "paused" });
    expect(s.sent).toHaveLength(0);
  });

  test.each([
    ["eco", 12],
    ["manual", 3],
  ])("crise e SAIR furam a pausa de %s; mensagem comum segue paused", async (_origin, hours) => {
    const s = setup();
    const id = await s.receive("oi");
    [...s.memory.conversations.values()][0]!.pausedUntil = new Date(
      NOW.getTime() + hours * 3_600_000,
    ).toISOString();
    expect(await processInboundMessage(id, s.deps)).toEqual({ kind: "skipped", reason: "paused" });

    expect(await processInboundMessage(await s.receive("quero me matar"), s.deps)).toEqual({
      kind: "replied",
    });
    expect(s.bodies().at(-1)).toBe(CRISIS_RESPONSE);
    expect(await processInboundMessage(await s.receive("sair"), s.deps)).toEqual({
      kind: "replied",
    });
    expect(s.bodies().at(-1)).toBe(OPT_OUT_CONFIRMATION);
    expect(await processInboundMessage(await s.receive("bom dia"), s.deps)).toEqual({
      kind: "skipped",
      reason: "paused",
    });
  });

  test("pausa vencida volta a responder", async () => {
    const s = setup();
    const id = await s.receive("oi");
    [...s.memory.conversations.values()][0]!.pausedUntil = new Date(
      NOW.getTime() - 1,
    ).toISOString();
    expect(await processInboundMessage(id, s.deps)).toEqual({ kind: "replied" });
  });
});

describe("opt-out e opt-in", () => {
  test("SAIR confirma, marca opt-out e não chama o modelo", async () => {
    const s = setup();
    const outcome = await processInboundMessage(await s.receive("Sair"), s.deps);
    expect(outcome).toEqual({ kind: "replied" });
    expect(s.bodies()).toEqual([OPT_OUT_CONFIRMATION]);
    expect(s.memory.contacts[0]?.optedOut).toBe(true);
    expect(s.generate).not.toHaveBeenCalled();
  });

  test("depois do opt-out, mensagens comuns ficam em silêncio", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("sair"), s.deps);
    s.sent.length = 0;
    const outcome = await processInboundMessage(await s.receive("oi?"), s.deps);
    expect(outcome).toEqual({ kind: "skipped", reason: "opted_out" });
    expect(s.sent).toHaveLength(0);
  });

  test("VOLTAR reativa e confirma", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("sair"), s.deps);
    s.sent.length = 0;
    await processInboundMessage(await s.receive("voltar"), s.deps);
    expect(s.bodies()).toEqual([OPT_IN_CONFIRMATION]);
    expect(s.memory.contacts[0]?.optedOut).toBe(false);
  });

  test("frase que só contém a palavra não aciona opt-out", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("não quero sair de casa"), s.deps);
    expect(s.memory.contacts[0]?.optedOut).toBe(false);
    expect(s.generate).toHaveBeenCalled();
  });
});

describe("crise", () => {
  test("responde a mensagem fixa sem chamar o modelo e registra o uso", async () => {
    const s = setup();
    const id = await s.receive("não aguento mais viver");
    await processInboundMessage(id, s.deps);
    expect(s.generate).not.toHaveBeenCalled();
    expect(s.bodies().at(-1)).toBe(CRISIS_RESPONSE);
    expect(s.recordCrisis).toHaveBeenCalledOnce();
  });

  test("responde mesmo com o limite diário estourado, mas respeita agente desligado", async () => {
    const limited = setup({ dailyLimit: 0 });
    await processInboundMessage(await limited.receive("quero me matar"), limited.deps);
    expect(limited.bodies().at(-1)).toBe(CRISIS_RESPONSE);

    const off = setup({ connection: { agentEnabled: false } });
    await processInboundMessage(await off.receive("quero me matar"), off.deps);
    expect(off.sent).toHaveLength(0);
  });
});

describe("etapa do lead", () => {
  const setStage = (s: ReturnType<typeof setup>, stage: LeadStage) => {
    [...s.memory.leads.values()][0]!.stage = stage;
  };

  test("lead novo recebe o lead no contexto do modelo", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("oi"), s.deps);
    expect(s.generate.mock.calls[0]![0].lead).toMatchObject({ stage: "new" });
  });

  test.each([
    ["handed_off", "lead_with_professional"],
    ["in_care", "lead_with_professional"],
    ["closed", "lead_closed"],
  ] as const)("lead %s: pula sem gerar nem enviar", async (stage, reason) => {
    const s = setup();
    const id = await s.receive("oi");
    setStage(s, stage);
    expect(await processInboundMessage(id, s.deps)).toEqual({ kind: "skipped", reason });
    expect(s.generate).not.toHaveBeenCalled();
    expect(s.sent).toHaveLength(0);
  });

  test("SAIR com lead in_care grava o opt-out e confirma", async () => {
    const s = setup();
    const id = await s.receive("sair");
    setStage(s, "in_care");
    await processInboundMessage(id, s.deps);
    expect(s.memory.contacts[0]?.optedOut).toBe(true);
    expect(s.bodies()).toEqual([OPT_OUT_CONFIRMATION]);
    expect(s.generate).not.toHaveBeenCalled();
  });

  test("VOLTAR em opt-out confirma mesmo com lead encerrado", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("sair"), s.deps);
    s.sent.length = 0;
    const id = await s.receive("voltar");
    setStage(s, "closed");
    await processInboundMessage(id, s.deps);
    expect(s.bodies()).toEqual([OPT_IN_CONFIRMATION]);
  });

  test("VOLTAR sem opt-out não fura o silêncio do lead", async () => {
    const s = setup();
    const id = await s.receive("voltar");
    setStage(s, "in_care");
    expect(await processInboundMessage(id, s.deps)).toEqual({
      kind: "skipped",
      reason: "lead_with_professional",
    });
  });

  test("crise com lead handed_off responde, marca atenção e não chama o modelo", async () => {
    const s = setup();
    const id = await s.receive("quero me matar");
    setStage(s, "handed_off");
    await processInboundMessage(id, s.deps);
    expect(s.bodies().at(-1)).toBe(CRISIS_RESPONSE);
    expect([...s.memory.leads.values()][0]!.attention).toBe("crisis");
    expect(s.generate).not.toHaveBeenCalled();
  });

  test("falha ao marcar atenção de crise não impede a resposta de crise", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const s = setup();
    const id = await s.receive("quero me matar");
    setStage(s, "in_care");
    s.memory.store.setLeadAttention = () => Promise.reject(new Error("db fora"));
    expect(await processInboundMessage(id, s.deps)).toEqual({ kind: "replied" });
    expect(s.bodies().at(-1)).toBe(CRISIS_RESPONSE);
  });

  test("falha ao registrar a crise não impede a resposta de crise", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const s = setup();
    s.recordCrisis.mockRejectedValueOnce(new Error("insert falhou"));
    const id = await s.receive("quero me matar");
    expect(await processInboundMessage(id, s.deps)).toEqual({ kind: "replied" });
    expect(s.bodies().at(-1)).toBe(CRISIS_RESPONSE);
  });

  test("crise com lead qualifying não marca atenção", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("quero me matar"), s.deps);
    expect([...s.memory.leads.values()][0]!.attention).toBeNull();
  });

  test("lead encerrado que escreve de novo é reaberto antes da resposta", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("oi"), s.deps);
    setStage(s, "closed");
    const outcome = await processInboundMessage(await s.receive("voltei"), s.deps);
    expect(outcome).toEqual({ kind: "replied" });
    expect([...s.memory.leads.values()][0]).toMatchObject({ stage: "new", reopened: 1 });
  });

  test("mensagem duplicada não cria segundo lead", async () => {
    const s = setup();
    await s.receive("oi");
    const event = {
      type: "message" as const,
      phoneNumberId: "PN1",
      wamid: "wamid.in.1",
      contact: { phone: PHONE, bsuid: null },
      contactName: null,
      kind: "text" as const,
      text: "oi",
      sentAt: NOW.toISOString(),
    };
    await handleWebhookEvents([event], {
      store: s.memory.store,
      enqueue: async () => undefined,
      now: () => NOW,
    });
    expect(s.memory.leads.size).toBe(1);
  });

  test("webhook cria o lead antes de enfileirar", async () => {
    const s = setup();
    const order: string[] = [];
    const ensure = s.memory.store.ensureLead;
    s.memory.store.ensureLead = async (id) => {
      order.push("ensureLead");
      return ensure(id);
    };
    await handleWebhookEvents(
      [
        {
          type: "message",
          phoneNumberId: "PN1",
          wamid: "wamid.x",
          contact: { phone: PHONE, bsuid: null },
          contactName: null,
          kind: "text",
          text: "oi",
          sentAt: NOW.toISOString(),
        },
      ],
      {
        store: s.memory.store,
        enqueue: async () => {
          order.push("enqueue");
        },
        now: () => NOW,
      },
    );
    expect(order).toEqual(["ensureLead", "enqueue"]);
  });
});

describe("indicador Mentor respondendo", () => {
  const replying = (s: ReturnType<typeof setup>) => [...s.memory.leads.values()][0]!.replying;

  test("liga antes de gerar e desliga ao enviar", async () => {
    const s = setup();
    let during: boolean | null = null;
    s.generate.mockImplementation(async () => {
      during = replying(s);
      return text("ok");
    });
    await processInboundMessage(await s.receive("oi"), s.deps);
    expect(during).toBe(true);
    expect(replying(s)).toBe(false);
  });

  test("desliga quando a geração falha", async () => {
    const s = setup();
    s.generate.mockRejectedValue(new Error("modelo fora"));
    await expect(processInboundMessage(await s.receive("oi"), s.deps)).rejects.toThrow();
    expect(replying(s)).toBe(false);
  });

  test("desliga quando não há versão ativa", async () => {
    const s = setup();
    s.generate.mockResolvedValue({ kind: "no_active_version" });
    await processInboundMessage(await s.receive("oi"), s.deps);
    expect(replying(s)).toBe(false);
  });

  test("falha ao ligar o indicador não impede a resposta", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const s = setup();
    s.memory.store.setLeadAgentReplying = () => Promise.reject(new Error("db fora"));
    const outcome = await processInboundMessage(await s.receive("oi"), s.deps);
    expect(outcome).toEqual({ kind: "replied" });
    expect(s.bodies().at(-1)).toBe("Resposta do agente");
  });
});

describe("mídia", () => {
  test("áudio recebe o aviso de só texto, uma vez por dia", async () => {
    const s = setup();
    await processInboundMessage(await s.receive(null, { kind: "audio" }), s.deps);
    expect(s.bodies()).toEqual([UNSUPPORTED_MEDIA_NOTICE]);

    const again = await processInboundMessage(await s.receive(null, { kind: "audio" }), s.deps);
    expect(again).toEqual({ kind: "skipped", reason: "unsupported_media" });
    expect(s.bodies()).toEqual([UNSUPPORTED_MEDIA_NOTICE]);
    expect(s.generate).not.toHaveBeenCalled();
  });
});

describe("idempotência e falhas de envio", () => {
  test("reprocessar a mesma mensagem não responde de novo", async () => {
    const s = setup();
    const id = await s.receive("oi");
    await processInboundMessage(id, s.deps);
    const sentBefore = s.sent.length;
    expect(await processInboundMessage(id, s.deps)).toEqual({
      kind: "ignored",
      reason: "already_handled",
    });
    expect(s.sent).toHaveLength(sentBefore);
  });

  test("mensagem inexistente é ignorada", async () => {
    const s = setup();
    expect(await processInboundMessage(999, s.deps)).toEqual({
      kind: "ignored",
      reason: "not_found",
    });
  });

  test("saída 'pending' órfã de tentativa interrompida NÃO é reenviada (R-W10)", async () => {
    const s = setup();
    const id = await s.receive("oi");
    const conversationId = s.memory.messages[0]!.conversationId;
    await s.memory.store.insertPendingOutbound(conversationId, ["resposta que talvez já saiu"]);

    const outcome = await processInboundMessage(id, s.deps);
    expect(outcome).toEqual({ kind: "skipped", reason: "interrupted" });
    expect(s.sent).toHaveLength(0);
    expect(s.generate).not.toHaveBeenCalled();
    expect(s.memory.agentMessages()[0]).toMatchObject({
      status: "failed",
      errorCode: "interrupted",
    });
  });

  test("falha transitória na primeira parte relança (Inngest tenta de novo) e marca a linha como failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const s = setup();
    s.graph.sendText.mockRejectedValueOnce(new GraphApiError("indisponível", { status: 503 }));
    const id = await s.receive("oi");

    await expect(processInboundMessage(id, s.deps)).rejects.toBeInstanceOf(GraphApiError);
    expect(s.memory.messages.find((m) => m.id === id)?.status).toBe("received");
    expect(s.memory.agentMessages().every((m) => m.status === "failed")).toBe(true);

    // retry: não há pending órfão e a resposta sai
    expect(await processInboundMessage(id, s.deps)).toEqual({ kind: "replied" });
  });

  test("erro definitivo da Meta (janela, BSUID) marca failed com o código e não relança", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const s = setup();
    s.graph.sendText.mockRejectedValue(new GraphApiError("janela", { status: 400, code: 131047 }));
    const id = await s.receive("oi");

    expect(await processInboundMessage(id, s.deps)).toEqual({ kind: "replied" });
    expect(
      s.memory.agentMessages().every((m) => m.status === "failed" && m.errorCode === "131047"),
    ).toBe(true);
  });

  test("falha do modelo relança para retry e nada é enviado além do aviso", async () => {
    const s = setup();
    s.generate.mockRejectedValue(new Error("provedor fora"));
    const id = await s.receive("oi");
    await expect(processInboundMessage(id, s.deps)).rejects.toThrow("provedor fora");
    expect(s.bodies()).toEqual([AI_NOTICE]);
    expect(s.memory.messages.find((m) => m.id === id)?.status).toBe("received");
  });

  test("sem versão ativa do agente a mensagem é marcada como skipped", async () => {
    const s = setup();
    s.generate.mockResolvedValue({ kind: "no_active_version" });
    expect(await processInboundMessage(await s.receive("oi"), s.deps)).toEqual({
      kind: "skipped",
      reason: "no_active_version",
    });
  });

  describe.each([
    ["recusa do modelo", { kind: "refused" }],
    ["limite de saída sem resposta", { kind: "no_response" }],
  ] as const)("%s passa para humano", (_label, result) => {
    const DAY = 24 * 60 * 60 * 1000;

    test("envia o aviso, pausa 24h, marca atenção, marca como lida e não relança", async () => {
      const s = setup();
      s.generate.mockResolvedValue(result);
      const id = await s.receive("oi");

      expect(await processInboundMessage(id, s.deps)).toEqual({
        kind: "skipped",
        reason: "handed_to_human",
      });
      expect(s.bodies()).toEqual([AI_NOTICE, HANDOFF_NOTICE]);
      expect(s.memory.messages.find((m) => m.id === id)?.status).toBe("read");
      expect([...s.memory.conversations.values()][0]!.pausedUntil).toBe(
        new Date(NOW.getTime() + DAY).toISOString(),
      );
      expect([...s.memory.leads.values()][0]!.attention).toBe("ai_handoff");
      expect(s.generate).toHaveBeenCalledTimes(1);
    });

    test.each(["new", "qualifying"] as const)(
      "marca atenção ai_handoff com o lead em %s",
      async (stage) => {
        const s = setup();
        s.generate.mockResolvedValue(result);
        const id = await s.receive("oi");
        [...s.memory.leads.values()][0]!.stage = stage;
        await processInboundMessage(id, s.deps);
        expect([...s.memory.leads.values()][0]!.attention).toBe("ai_handoff");
      },
    );

    test.each(["handed_off", "in_care"] as const)(
      "lead em %s nem gera resposta, então não há passagem nem atenção",
      async (stage) => {
        const s = setup();
        s.generate.mockResolvedValue(result);
        const id = await s.receive("oi");
        [...s.memory.leads.values()][0]!.stage = stage;
        await processInboundMessage(id, s.deps);
        expect(s.generate).not.toHaveBeenCalled();
        expect([...s.memory.leads.values()][0]!.attention).toBeNull();
      },
    );

    test("crise, SAIR e VOLTAR furam a pausa do handoff; mensagem comum segue paused", async () => {
      const s = setup();
      s.generate.mockResolvedValue(result);
      await processInboundMessage(await s.receive("oi"), s.deps);

      expect(await processInboundMessage(await s.receive("quero me matar"), s.deps)).toEqual({
        kind: "replied",
      });
      expect(s.bodies().at(-1)).toBe(CRISIS_RESPONSE);
      expect(await processInboundMessage(await s.receive("sair"), s.deps)).toEqual({
        kind: "replied",
      });
      expect(s.bodies().at(-1)).toBe(OPT_OUT_CONFIRMATION);
      expect(await processInboundMessage(await s.receive("voltar"), s.deps)).toEqual({
        kind: "replied",
      });
      expect(s.bodies().at(-1)).toBe(OPT_IN_CONFIRMATION);

      s.sent.length = 0;
      expect(await processInboundMessage(await s.receive("e agora?"), s.deps)).toEqual({
        kind: "skipped",
        reason: "paused",
      });
      expect(s.sent).toHaveLength(0);
    });

    test("envio definitivo falho devolve razão honesta e loga erro", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const s = setup();
      s.generate.mockResolvedValue(result);
      const id = await s.receive("oi");
      s.graph.sendText
        .mockImplementationOnce(async (args) => {
          s.sent.push({ to: args.to, body: args.body, token: args.token });
          return { wamid: "wamid.out.notice" };
        })
        .mockRejectedValueOnce(new GraphApiError("janela", { status: 400, code: 131047 }));

      expect(await processInboundMessage(id, s.deps)).toEqual({
        kind: "skipped",
        reason: "handed_to_human_notice_failed",
      });
      expect(error.mock.calls.some((c) => String(c[0]).includes("não foi entregue"))).toBe(true);
    });

    test("falha ao desfazer a pausa loga erro explícito e relança o erro do envio", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const s = setup();
      s.generate.mockResolvedValue(result);
      const id = await s.receive("oi");
      s.graph.sendText
        .mockImplementationOnce(async (args) => {
          s.sent.push({ to: args.to, body: args.body, token: args.token });
          return { wamid: "wamid.out.notice" };
        })
        .mockRejectedValueOnce(new GraphApiError("indisponível", { status: 503 }));
      const realPause = s.memory.store.pauseAgent;
      let calls = 0;
      s.memory.store.pauseAgent = (conversationId, until) => {
        calls += 1;
        return calls === 1
          ? realPause(conversationId, until)
          : Promise.reject(new Error("db fora"));
      };

      await expect(processInboundMessage(id, s.deps)).rejects.toBeInstanceOf(GraphApiError);
      expect(error.mock.calls.some((c) => String(c[0]).includes("aviso pode se perder"))).toBe(
        true,
      );
    });

    test("falha na pausa e na atenção não bloqueia o aviso e não loga conteúdo", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const s = setup();
      s.generate.mockResolvedValue(result);
      s.memory.store.pauseAgent = () => Promise.reject(new Error("db fora com segredo"));
      s.memory.store.setLeadAttention = () => Promise.reject(new Error("db fora com segredo"));
      const id = await s.receive("oi");

      expect(await processInboundMessage(id, s.deps)).toEqual({
        kind: "skipped",
        reason: "handed_to_human",
      });
      expect(s.bodies().at(-1)).toBe(HANDOFF_NOTICE);
      expect(JSON.stringify(error.mock.calls)).not.toContain("segredo");
    });

    test("próxima mensagem dentro das 24h não gera resposta nem novo aviso", async () => {
      const s = setup();
      s.generate.mockResolvedValue(result);
      await processInboundMessage(await s.receive("oi"), s.deps);
      s.sent.length = 0;
      const second = await s.receive("alguém aí?");

      expect(await processInboundMessage(second, s.deps)).toEqual({
        kind: "skipped",
        reason: "paused",
      });
      expect(s.sent).toHaveLength(0);
      expect(s.generate).toHaveBeenCalledTimes(1);
    });

    test("envio transitório falha: relança e desfaz a pausa para o retry reenviar o aviso", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const s = setup();
      s.generate.mockResolvedValue(result);
      const id = await s.receive("oi");
      s.graph.sendText
        .mockImplementationOnce(async (args) => {
          s.sent.push({ to: args.to, body: args.body, token: args.token });
          return { wamid: "wamid.out.notice" };
        })
        .mockRejectedValueOnce(new GraphApiError("indisponível", { status: 503 }));

      await expect(processInboundMessage(id, s.deps)).rejects.toBeInstanceOf(GraphApiError);
      expect(s.memory.messages.find((m) => m.id === id)?.status).toBe("received");

      s.generate.mockResolvedValue(result);
      expect(await processInboundMessage(id, s.deps)).toEqual({
        kind: "skipped",
        reason: "handed_to_human",
      });
      expect(s.bodies().at(-1)).toBe(HANDOFF_NOTICE);
    });
  });

  test("o aviso de IA enviado antes da geração não vira a última mensagem do histórico (prefill)", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("oi"), s.deps);
    expect(s.generate.mock.calls[0]![0].turns).toEqual([{ role: "user", content: "oi" }]);
  });

  test("histórico que começa em resposta do agente chega ao modelo começando no cliente", async () => {
    const s = setup();
    await processInboundMessage(await s.receive("oi"), s.deps);
    await processInboundMessage(await s.receive("e agora?"), s.deps);
    const turns = s.generate.mock.calls.at(-1)![0].turns;
    expect(turns[0]?.role).toBe("user");
    expect(turns.at(-1)?.role).toBe("user");
  });

  test("falha do indicador de digitação não impede a resposta", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const s = setup();
    s.graph.markReadWithTyping.mockRejectedValue(
      new GraphApiError("x", { status: 400, code: 100 }),
    );
    expect(await processInboundMessage(await s.receive("oi"), s.deps)).toEqual({ kind: "replied" });
  });
});
