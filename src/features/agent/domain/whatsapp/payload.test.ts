import { describe, expect, test } from "vitest";
import { parseWebhook } from "./payload";

const wrap = (field: string, value: unknown, entryId = "WABA1") => ({
  object: "whatsapp_business_account",
  entry: [{ id: entryId, changes: [{ field, value }] }],
});
const meta = { phone_number_id: "PN1", display_phone_number: "5511" };

describe("parseWebhook messages", () => {
  test("texto simples com contato", () => {
    const events = parseWebhook(
      wrap("messages", {
        metadata: meta,
        contacts: [{ wa_id: "5511999", profile: { name: "Ana" } }],
        messages: [
          {
            from: "5511999",
            id: "wamid.1",
            timestamp: "1764676800",
            type: "text",
            text: { body: "oi 😀" },
          },
        ],
      }),
    );
    expect(events).toEqual([
      {
        type: "message",
        phoneNumberId: "PN1",
        wamid: "wamid.1",
        contact: { phone: "5511999", bsuid: null },
        contactName: "Ana",
        kind: "text",
        text: "oi 😀",
        sentAt: "2025-12-02T12:00:00.000Z",
      },
    ]);
  });

  test("mensagem sem telefone, só com BSUID", () => {
    const [event] = parseWebhook(
      wrap("messages", {
        metadata: meta,
        contacts: [{ user_id: "BR.123", profile: { name: "Bia" } }],
        messages: [
          {
            from_user_id: "BR.123",
            id: "wamid.2",
            timestamp: "1",
            type: "text",
            text: { body: "oi" },
          },
        ],
      }),
    );
    expect(event).toMatchObject({
      type: "message",
      contact: { phone: null, bsuid: "BR.123" },
      contactName: "Bia",
    });
  });

  test("mensagem sem nenhum identificador é descartada", () => {
    expect(
      parseWebhook(
        wrap("messages", {
          metadata: meta,
          messages: [{ id: "w", type: "text", text: { body: "x" } }],
        }),
      ),
    ).toEqual([]);
  });

  test("tipos não texto e texto vazio viram kind sem corpo", () => {
    const events = parseWebhook(
      wrap("messages", {
        metadata: meta,
        messages: [
          { from: "1", id: "a", type: "audio" },
          { from: "1", id: "b", type: "image" },
          { from: "1", id: "c", type: "sticker" },
          { from: "1", id: "d", type: "text", text: { body: "  " } },
        ],
      }),
    );
    expect(events.map((e) => (e.type === "message" ? [e.kind, e.text] : null))).toEqual([
      ["audio", null],
      ["image", null],
      ["other", null],
      ["other", null],
    ]);
  });

  test("statuses com e sem erro", () => {
    const events = parseWebhook(
      wrap("messages", {
        metadata: meta,
        statuses: [
          { id: "w1", status: "delivered", timestamp: "1764676800" },
          { id: "w2", status: "failed", errors: [{ code: 131047 }] },
          { id: "w3", status: "deleted" },
        ],
      }),
    );
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      type: "status",
      wamid: "w1",
      status: "delivered",
      errorCode: null,
    });
    expect(events[1]).toMatchObject({
      type: "status",
      wamid: "w2",
      status: "failed",
      errorCode: "131047",
    });
  });

  test("mensagem de sistema com troca de BSUID", () => {
    const [event] = parseWebhook(
      wrap("messages", {
        metadata: meta,
        messages: [
          {
            id: "s",
            type: "system",
            from: "5511",
            system: { previous_user_id: "OLD", new_user_id: "NEW" },
          },
        ],
      }),
    );
    expect(event).toEqual({
      type: "system_user_changed",
      phoneNumberId: "PN1",
      previousUserId: "OLD",
      userId: "NEW",
      phone: null,
    });
  });
});

describe("parseWebhook outros campos", () => {
  test("smb_message_echoes", () => {
    const [event] = parseWebhook(
      wrap("smb_message_echoes", {
        metadata: meta,
        message_echoes: [
          {
            from: "5511",
            to: "5522",
            id: "e1",
            timestamp: "1764676800",
            type: "text",
            text: { body: "olá" },
          },
        ],
      }),
    );
    expect(event).toMatchObject({
      type: "echo",
      wamid: "e1",
      to: { phone: "5522", bsuid: null },
      text: "olá",
    });
  });

  test("account_update PARTNER_REMOVED usa waba_info e cai no id da entry", () => {
    expect(
      parseWebhook(
        wrap("account_update", { event: "PARTNER_REMOVED", waba_info: { waba_id: "W9" } }),
      ),
    ).toEqual([{ type: "account", wabaId: "W9", phoneNumberId: null, event: "PARTNER_REMOVED" }]);
    expect(
      parseWebhook(wrap("account_update", { event: "ACCOUNT_RECONNECTED" }, "W1")),
    ).toMatchObject([{ wabaId: "W1", event: "ACCOUNT_RECONNECTED" }]);
    expect(parseWebhook(wrap("account_update", { event: "OUTRO" }))).toEqual([]);
  });

  test("history com chunk_order fora de ordem preserva ordem de chegada e metadados", () => {
    const history = (order: number, progress: number) => ({
      metadata: { phase: 1, chunk_order: order, progress },
      threads: [
        {
          id: "t",
          messages: [
            {
              from: "5511",
              id: `h${order}`,
              timestamp: "1",
              type: "text",
              text: { body: "x" },
              history_context: { status: "sent" },
            },
            { id: "sem-id-de-contato" },
          ],
        },
      ],
    });
    const events = parseWebhook(
      wrap("history", { metadata: meta, history: [history(3, 90), history(1, 10)] }),
    );
    expect(events.map((e) => (e.type === "history" ? e.chunkOrder : null))).toEqual([3, 1]);
    expect(events[0]).toMatchObject({
      progress: 90,
      messages: [{ wamid: "h3", fromBusiness: true }],
    });
  });

  test("history com erro de recusa", () => {
    const [event] = parseWebhook(
      wrap("history", { metadata: meta, history: [{ errors: [{ code: 2593109 }] }] }),
    );
    expect(event).toMatchObject({ type: "history", errorCode: "2593109", messages: [] });
  });

  test("smb_app_state_sync ignora itens inválidos e marca remove", () => {
    const [event] = parseWebhook(
      wrap("smb_app_state_sync", {
        metadata: meta,
        state_sync: [
          { type: "contact", action: "add", contact: { full_name: "Caio", phone_number: "5511" } },
          { type: "contact", action: "remove", contact: { phone_number: "5522" } },
          { type: "contact", contact: {} },
        ],
      }),
    );
    expect(event).toEqual({
      type: "contact_sync",
      phoneNumberId: "PN1",
      contacts: [
        { phone: "5511", name: "Caio", action: "add" },
        { phone: "5522", name: null, action: "remove" },
      ],
    });
  });
});

describe("parseWebhook tolerância", () => {
  test("campo desconhecido no payload e na mensagem não quebra", () => {
    const events = parseWebhook({
      ...wrap("messages", {
        metadata: meta,
        novo_campo: { a: 1 },
        messages: [{ from: "1", id: "a", type: "text", text: { body: "oi" }, coisa: [1, 2] }],
      }),
      extra: true,
    });
    expect(events).toHaveLength(1);
    expect(parseWebhook(wrap("campo_novo", { qualquer: "coisa" }))).toEqual([]);
  });

  test("payload de 1000 itens", () => {
    const messages = Array.from({ length: 1000 }, (_, i) => ({
      from: "1",
      id: `w${i}`,
      type: "text",
      text: { body: `m${i}` },
    }));
    expect(parseWebhook(wrap("messages", { metadata: meta, messages }))).toHaveLength(1000);
  });

  test("item malformado no meio não derruba os vizinhos", () => {
    const events = parseWebhook(
      wrap("messages", {
        metadata: meta,
        messages: [
          { from: "1", id: "a", type: "text", text: { body: "1" } },
          null,
          42,
          "x",
          { from: "1" },
          { from: "1", id: "b", type: "text", text: { body: "2" } },
        ],
      }),
    );
    expect(events.map((e) => (e.type === "message" ? e.wamid : null))).toEqual(["a", "b"]);
  });

  test.each([
    undefined,
    null,
    "JSON inválido {",
    42,
    [],
    {},
    { entry: "x" },
    { entry: [null, { changes: "x" }] },
    { entry: [{ changes: [{ field: "messages", value: "x" }] }] },
  ])("payload malformado %j devolve lista vazia sem lançar", (payload) => {
    expect(parseWebhook(payload)).toEqual([]);
  });
});
