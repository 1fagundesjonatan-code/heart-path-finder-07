import { describe, expect, test, vi } from "vitest";
import {
  choosePhoneNumber,
  completeManualConnection,
  ConnectionError,
  toConnectionStatus,
  type ConnectionDeps,
} from "./connection.server";
import { GraphApiError, type PhoneNumberInfo } from "./graph-client.server";
import { decryptToken } from "./token-crypto.server";

const phone = (id: string, over: Partial<PhoneNumberInfo> = {}): PhoneNumberInfo => ({
  id,
  displayPhoneNumber: null,
  verifiedName: null,
  qualityRating: null,
  isOnBizApp: false,
  platformType: null,
  ...over,
});

describe("choosePhoneNumber", () => {
  const coexisting = phone("B", { isOnBizApp: true, platformType: "CLOUD_API" });

  test("o número pedido pelo navegador só vale se existe no WABA", () => {
    expect(choosePhoneNumber([phone("A"), coexisting], "A")?.id).toBe("A");
    expect(choosePhoneNumber([phone("A"), coexisting], "FORGED")?.id).toBe("B");
  });
  test("prefere o número em coexistência", () => {
    expect(choosePhoneNumber([phone("A"), coexisting], undefined)?.id).toBe("B");
  });
  test("um único número sem coexistência é aceito; vários sem critério, não", () => {
    expect(choosePhoneNumber([phone("A")], undefined)?.id).toBe("A");
    expect(choosePhoneNumber([phone("A"), phone("C")], undefined)).toBeNull();
    expect(choosePhoneNumber([], undefined)).toBeNull();
  });
});

describe("toConnectionStatus", () => {
  const row = {
    status: "connected",
    display_phone_number: "+55 11 99999-0000",
    verified_name: "The Self",
    quality_rating: "GREEN",
    onboarded_at: "2026-12-02T00:00:00Z",
    agent_enabled: false,
    agent_allowlist: ["5511999990000"],
  };
  test("needs_reconnect vira error; os demais mantêm o nome", () => {
    expect(toConnectionStatus({ ...row, status: "needs_reconnect" }).status).toBe("error");
    expect(toConnectionStatus({ ...row, status: "disconnected" }).status).toBe("disconnected");
    expect(toConnectionStatus(row)).toMatchObject({
      status: "connected",
      connectedAt: "2026-12-02T00:00:00Z",
      allowlist: ["5511999990000"],
    });
  });
});

const KEY = Buffer.alloc(32, 7).toString("base64");
const TOKEN = "EAAG".padEnd(40, "x");
const INPUT = { wabaId: "100", phoneNumberId: "200", accessToken: TOKEN };
const GOOD_PHONE = phone("200", { displayPhoneNumber: "+55 47 9125-8170", verifiedName: "Upline" });
const STATUS_ROW = {
  status: "connected",
  display_phone_number: "+55 47 9125-8170",
  verified_name: "Upline",
  quality_rating: null,
  onboarded_at: "2026-12-02T00:00:00Z",
  agent_enabled: false,
  agent_allowlist: [],
};

type Write = { kind: "insert" | "update"; values: Record<string, unknown> };

function makeAdmin(options: { existingId?: number; writeError?: { code: string } } = {}) {
  const writes: Write[] = [];
  const builder = {
    select: () => builder,
    neq: () => builder,
    order: () => builder,
    limit: () => builder,
    eq: () => ({
      maybeSingle: async () => ({
        data: options.existingId ? { id: options.existingId } : null,
        error: null,
      }),
    }),
    maybeSingle: async () => ({ data: STATUS_ROW, error: null }),
    insert: async (values: Record<string, unknown>) => {
      writes.push({ kind: "insert", values });
      return { error: options.writeError ?? null };
    },
    update: (values: Record<string, unknown>) => {
      writes.push({ kind: "update", values });
      return { ...builder, then: (r: (v: { error: unknown }) => void) => r({ error: null }) };
    },
  };
  return { admin: { from: () => builder } as unknown as ConnectionDeps["admin"], writes };
}

function makeDeps(over: Partial<ConnectionDeps["graph"]> = {}, adminOptions = {}) {
  const { admin, writes } = makeAdmin(adminOptions);
  const graph = {
    exchangeCode: vi.fn(),
    discoverWabaId: vi.fn(),
    unsubscribeApp: vi.fn(),
    getPhoneNumber: vi.fn(async () => GOOD_PHONE),
    listPhoneNumbers: vi.fn(async () => [GOOD_PHONE]),
    subscribeApp: vi.fn(async () => undefined),
    inspectToken: vi.fn(async () => ({
      isValid: true,
      scopes: ["whatsapp_business_messaging", "whatsapp_business_management"],
      expiresAt: null,
    })),
    ...over,
  } as unknown as ConnectionDeps["graph"];
  return { deps: { admin, graph, encryptionKey: KEY } satisfies ConnectionDeps, graph, writes };
}

const graphError = (status: number, code: number | null) =>
  new GraphApiError("x", { status, code });

describe("completeManualConnection", () => {
  test("grava conexão com token cifrado, assina webhooks e não avisa quando o token não expira", async () => {
    const { deps, graph, writes } = makeDeps();
    const result = await completeManualConnection(deps, INPUT, "user-1");

    expect(result.warning).toBeNull();
    expect(result.connection.status).toBe("connected");
    expect(graph.subscribeApp).toHaveBeenCalledWith("100", TOKEN);
    const [write] = writes;
    expect(write?.kind).toBe("insert");
    expect(write?.values).toMatchObject({
      status: "connected",
      waba_id: "100",
      phone_number_id: "200",
    });
    expect(write?.values.access_token_ciphertext).not.toContain(TOKEN);
    expect(decryptToken(String(write?.values.access_token_ciphertext), KEY)).toBe(TOKEN);
  });

  test("reconectar o mesmo número atualiza a linha existente", async () => {
    const { deps, writes } = makeDeps({}, { existingId: 9 });
    await completeManualConnection(deps, INPUT, "user-1");
    expect(writes.map((w) => w.kind)).toEqual(["update"]);
  });

  test("token que expira conecta, mas devolve aviso", async () => {
    const { deps } = makeDeps({
      inspectToken: vi.fn(async () => ({
        isValid: true,
        scopes: ["whatsapp_business_messaging", "whatsapp_business_management"],
        expiresAt: 1_800_000_000,
      })),
    });
    const result = await completeManualConnection(deps, INPUT, "user-1");
    expect(result.warning).toMatch(/expira/);
  });

  test("escopo faltando bloqueia antes de gravar", async () => {
    const { deps, writes } = makeDeps({
      inspectToken: vi.fn(async () => ({
        isValid: true,
        scopes: ["whatsapp_business_messaging"],
        expiresAt: null,
      })),
    });
    await expect(completeManualConnection(deps, INPUT, "u")).rejects.toThrow(
      /whatsapp_business_management/,
    );
    expect(writes).toHaveLength(0);
  });

  test("falha do debug_token não bloqueia (token já aceito pela Graph)", async () => {
    const { deps } = makeDeps({
      inspectToken: vi.fn(async () => {
        throw graphError(500, null);
      }),
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await completeManualConnection(deps, INPUT, "u");
    spy.mockRestore();
    expect(result.connection.status).toBe("connected");
  });

  test("token recusado pela Meta vira mensagem de token inválido", async () => {
    const { deps, writes } = makeDeps({
      getPhoneNumber: vi.fn(async () => {
        throw graphError(400, 190);
      }),
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(completeManualConnection(deps, INPUT, "u")).rejects.toThrow(/recusou o token/);
    spy.mockRestore();
    expect(writes).toHaveLength(0);
  });

  test("número fora do WABA informado é recusado", async () => {
    const { deps, writes } = makeDeps({ listPhoneNumbers: vi.fn(async () => [phone("999")]) });
    await expect(completeManualConnection(deps, INPUT, "u")).rejects.toThrow(/não pertence/);
    expect(writes).toHaveLength(0);
  });

  test("outro número já conectado vira erro de domínio", async () => {
    const { deps } = makeDeps({}, { writeError: { code: "23505" } });
    await expect(completeManualConnection(deps, INPUT, "u")).rejects.toThrow(
      /outro número conectado/,
    );
  });

  test("falha ao assinar webhooks marca needs_reconnect e avisa", async () => {
    const { deps, writes } = makeDeps({
      subscribeApp: vi.fn(async () => {
        throw graphError(400, 100);
      }),
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const error = await completeManualConnection(deps, INPUT, "u").catch((e: unknown) => e);
    spy.mockRestore();
    expect(error).toBeInstanceOf(ConnectionError);
    expect(writes.at(-1)?.values).toMatchObject({ status: "needs_reconnect" });
  });
});
