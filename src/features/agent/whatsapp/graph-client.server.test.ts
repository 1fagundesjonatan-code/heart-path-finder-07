import { describe, expect, test } from "vitest";
import { createGraphClient, GraphApiError } from "./graph-client.server";

type Call = { url: URL; init: RequestInit };

function fakeFetch(responder: (call: Call) => Response) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: URL, init: RequestInit) => {
    const call = { url: new URL(input), init };
    calls.push(call);
    return responder(call);
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const config = { version: "v27.0", appId: "app", appSecret: "secret" };

describe("createGraphClient", () => {
  test("troca o code no endpoint de token da versão configurada", async () => {
    const { calls, fetchImpl } = fakeFetch(() => json({ access_token: "biz-token" }));
    const result = await createGraphClient(config, { fetchImpl }).exchangeCode("abc");
    expect(result).toEqual({ accessToken: "biz-token" });
    expect(calls[0]?.url.pathname).toBe("/v27.0/oauth/access_token");
    expect(calls[0]?.url.searchParams.get("code")).toBe("abc");
  });

  test("envia texto por telefone com Bearer e sem vazar o token na URL", async () => {
    const { calls, fetchImpl } = fakeFetch(() => json({ messages: [{ id: "wamid.9" }] }));
    const out = await createGraphClient(config, { fetchImpl }).sendText({
      phoneNumberId: "PN1",
      token: "tok",
      to: "5511999",
      body: "olá",
    });
    expect(out).toEqual({ wamid: "wamid.9" });
    const call = calls[0]!;
    expect(call.url.toString()).not.toContain("tok");
    expect(new Headers(call.init.headers).get("authorization")).toBe("Bearer tok");
    expect(JSON.parse(String(call.init.body))).toMatchObject({
      messaging_product: "whatsapp",
      to: "5511999",
      type: "text",
      text: { body: "olá" },
    });
  });

  test("usa recipient (BSUID) quando não há telefone", async () => {
    const { calls, fetchImpl } = fakeFetch(() => json({ messages: [{ id: "w" }] }));
    await createGraphClient(config, { fetchImpl }).sendText({
      phoneNumberId: "PN1",
      token: "t",
      recipient: "BR.1",
      body: "x",
    });
    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body.recipient).toBe("BR.1");
    expect(body.to).toBeUndefined();
  });

  test("lido com indicador de digitação", async () => {
    const { calls, fetchImpl } = fakeFetch(() => json({ success: true }));
    await createGraphClient(config, { fetchImpl }).markReadWithTyping({
      phoneNumberId: "PN1",
      token: "t",
      wamid: "wamid.1",
    });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      messaging_product: "whatsapp",
      status: "read",
      message_id: "wamid.1",
      typing_indicator: { type: "text" },
    });
  });

  test("erro da Meta vira GraphApiError com code e fbtrace, sem repassar a mensagem da Meta", async () => {
    const { fetchImpl } = fakeFetch(() =>
      json({ error: { message: "segredo", code: 131047, fbtrace_id: "T1" } }, 400),
    );
    const error = await createGraphClient(config, { fetchImpl })
      .sendText({ phoneNumberId: "PN1", token: "t", to: "1", body: "x" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GraphApiError);
    expect(error).toMatchObject({ status: 400, code: 131047, fbtraceId: "T1", isTransient: false });
    expect((error as Error).message).not.toContain("segredo");
  });

  test("5xx e falha de rede são transitórios e preservam a causa", async () => {
    const down = createGraphClient(config, { fetchImpl: fakeFetch(() => json({}, 503)).fetchImpl });
    const err503 = await down.subscribeApp("W", "t").catch((e: unknown) => e);
    expect((err503 as GraphApiError).isTransient).toBe(true);

    const boom = new Error("rede");
    const network = createGraphClient(config, {
      fetchImpl: (() => Promise.reject(boom)) as unknown as typeof fetch,
    });
    const errNet = (await network.subscribeApp("W", "t").catch((e: unknown) => e)) as GraphApiError;
    expect(errNet.status).toBe(0);
    expect(errNet.cause).toBe(boom);
  });

  test("resposta fora do formato esperado é rejeitada", async () => {
    const { fetchImpl } = fakeFetch(() => json({ nope: true }));
    await expect(
      createGraphClient(config, { fetchImpl }).sendText({
        phoneNumberId: "P",
        token: "t",
        to: "1",
        body: "x",
      }),
    ).rejects.toBeInstanceOf(GraphApiError);
  });

  test("lista números mapeando coexistência", async () => {
    const { fetchImpl } = fakeFetch(() =>
      json({
        data: [
          {
            id: "PN1",
            display_phone_number: "+55 11",
            is_on_biz_app: true,
            platform_type: "CLOUD_API",
          },
        ],
      }),
    );
    const [phone] = await createGraphClient(config, { fetchImpl }).listPhoneNumbers("W", "t");
    expect(phone).toMatchObject({ id: "PN1", isOnBizApp: true, platformType: "CLOUD_API" });
  });
});
