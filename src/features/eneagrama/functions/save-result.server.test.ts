import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/rate-limit";
import { saveCard } from "../content";
import { ATTEMPT_ID, validInput } from "../test-fixtures";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/admin-client.server", () => ({
  createServiceRoleClient: () => ({ rpc }),
}));

const { saveResult, trackTestCompleted } = await import("./save-result.server");

const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

const IP_KEY = "chave-de-teste-".padEnd(40, "x");

beforeEach(() => {
  vi.stubEnv("VITE_ASSESSMENT_CARD_ENABLED", "true");
  vi.stubEnv("ASSESSMENT_IP_HASH_KEY", IP_KEY);
  rpc.mockReset();
  consoleError.mockClear();
  resetRateLimits();
});
afterEach(() => vi.unstubAllEnvs());

describe("saveResult: p_ip_hash", () => {
  const ip = "203.0.113.7";
  const argsOf = () => rpc.mock.calls[0]?.[1] as Record<string, unknown>;

  it("manda o HMAC-SHA256 do IP em hex minúsculo e nunca o IP cru", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await saveResult(validInput(), ip);
    const expected = createHmac("sha256", IP_KEY).update(ip).digest("hex");
    expect(argsOf().p_ip_hash).toBe(expected);
    expect(expected).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(argsOf())).not.toContain(ip);
  });

  it("sem IP conhecido omite p_ip_hash (a RPC usa o padrão null)", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await saveResult(validInput(), null);
    expect(argsOf()).not.toHaveProperty("p_ip_hash");
  });

  it("sem a chave, ou com chave curta, recusa a gravação com erro claro e sem PII no log", async () => {
    for (const key of ["", "curta-demais"]) {
      vi.stubEnv("ASSESSMENT_IP_HASH_KEY", key);
      consoleError.mockClear();
      const result = await saveResult(validInput(), ip);
      expect(result).toMatchObject({ ok: false, reason: "unavailable" });
      expect(consoleError).toHaveBeenCalledWith(expect.stringContaining("ASSESSMENT_IP_HASH_KEY"));
      expect(JSON.stringify(consoleError.mock.calls)).not.toContain(ip);
      expect(JSON.stringify(consoleError.mock.calls)).not.toContain("ana@example.com");
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rate limit do banco (54000, detail ip) vira rate_limited sem repassar o detail", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "54000", details: "ip", message: "x" } });
    const result = await saveResult(validInput(), ip);
    expect(result).toEqual({
      ok: false,
      reason: "rate_limited",
      message: saveCard.alerts.rateLimit,
    });
  });
});

describe("saveResult", () => {
  it("entrada que não passa no Zod volta como 'invalid' (confira seus dados), sem tocar no banco", async () => {
    for (const bad of [null, "texto", {}, { ...validInput(), email: "sem-arroba" }]) {
      const result = await saveResult(bad, "1.2.3.4");
      expect(result).toEqual({ ok: false, reason: "invalid", message: saveCard.alerts.invalid });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("respostas com chave não canônica ('01') são recusadas", async () => {
    const answers = Object.fromEntries(
      Object.entries(validInput().answers).map(([k, v], i) => [i === 0 ? `0${k}` : k, v]),
    );
    const result = await saveResult({ ...validInput(), answers }, "1.2.3.4");
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("chama a RPC com as notas recalculadas e responde só ok", async () => {
    rpc.mockResolvedValue({ data: [{ contact_id: 1, assessment_id: 2 }], error: null });
    const result = await saveResult(validInput(), "1.2.3.4");
    expect(result).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0] as [string, Record<string, unknown>];
    expect(name).toBe("save_enneagram_result");
    expect(args.p_attempt_ref).toBe(ATTEMPT_ID);
    expect(args.p_primary_type).toBe("4");
    expect(args.p_phone).toBe("+5511912345678");
  });

  it("resposta é idêntica quando o contato já existia (reenvio devolve a mesma avaliação)", async () => {
    rpc.mockResolvedValue({ data: [{ contact_id: 9, assessment_id: 9 }], error: null });
    const first = await saveResult(validInput(), null);
    const second = await saveResult(validInput(), null);
    expect(second).toEqual(first);
  });

  it("honeypot preenchido responde ok sem gravar", async () => {
    const result = await saveResult(validInput({ website: "http://spam" }), "1.2.3.4");
    expect(result).toEqual({ ok: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("preenchimento rápido demais não grava", async () => {
    const result = await saveResult(validInput({ cardFilledInMs: 500 }), null);
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("com a flag desligada, nada é gravado", async () => {
    vi.stubEnv("VITE_ASSESSMENT_CARD_ENABLED", "");
    const result = await saveResult(validInput(), null);
    expect(result).toMatchObject({ ok: false, reason: "unavailable" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("limita por IP: a 6ª chamada em 10 min não chega ao banco", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    for (let i = 0; i < 5; i += 1) await saveResult(validInput(), "9.9.9.9");
    const blocked = await saveResult(validInput(), "9.9.9.9");
    expect(blocked).toMatchObject({ ok: false, reason: "rate_limited" });
    expect(rpc).toHaveBeenCalledTimes(5);
    expect(await saveResult(validInput(), "8.8.8.8")).toEqual({ ok: true });
  });

  it("sem IP conhecido não limita", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    for (let i = 0; i < 7; i += 1) {
      expect(await saveResult(validInput(), null)).toEqual({ ok: true });
    }
  });

  it("22023 vira 'confira seus dados'", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "invalid_attempt" } });
    expect(await saveResult(validInput(), null)).toEqual({
      ok: false,
      reason: "invalid",
      message: saveCard.alerts.invalid,
    });
  });

  it("54000 vira 'muitas tentativas'", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "54000", message: "rate_limited" } });
    expect(await saveResult(validInput(), null)).toEqual({
      ok: false,
      reason: "rate_limited",
      message: saveCard.alerts.rateLimit,
    });
  });

  it("outro erro vira mensagem genérica", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    expect(await saveResult(validInput(), null)).toMatchObject({ ok: false, reason: "generic" });
  });

  it("exceção inesperada (ex.: variável de ambiente ausente) vira genérico, sem vazar", async () => {
    rpc.mockRejectedValue(new Error("falha com ana@example.com"));
    const result = await saveResult(validInput(), null);
    expect(result).toMatchObject({ ok: false, reason: "generic" });
    expect(JSON.stringify(result)).not.toContain("ana@example.com");
  });

  it("o log nunca contém dado pessoal nem respostas", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: {
        code: "23505",
        message: "duplicate key (ana@example.com)",
        details: "Key (phone)=(+5511912345678)",
      },
    });
    await saveResult(validInput(), null);
    expect(consoleError).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).toContain("23505");
    for (const secret of ["ana@example.com", "5511912345678", "Ana", ATTEMPT_ID]) {
      expect(logged).not.toContain(secret);
    }
  });
});

describe("trackTestCompleted", () => {
  it("registra test_completed só com o UUID da tentativa", async () => {
    rpc.mockResolvedValue({ data: 1, error: null });
    expect(await trackTestCompleted(ATTEMPT_ID, "1.2.3.4")).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("track_event", {
      p_event_name: "test_completed",
      p_anonymous_id: ATTEMPT_ID,
      p_properties: { source: "eneagrama_result" },
    });
  });

  it("falha do banco é registrada e não lança", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "unknown_event" } });
    expect(await trackTestCompleted(ATTEMPT_ID, null)).toEqual({ ok: false });
    expect(consoleError).toHaveBeenCalledWith("trackTestCompleted: falha", { code: "22023" });
  });

  it("exceção não lança", async () => {
    rpc.mockRejectedValue(new Error("rede"));
    expect(await trackTestCompleted(ATTEMPT_ID, null)).toEqual({ ok: false });
  });

  it("flag desligada: não chama o banco", async () => {
    vi.stubEnv("VITE_ASSESSMENT_CARD_ENABLED", "false");
    expect(await trackTestCompleted(ATTEMPT_ID, null)).toEqual({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("limita por IP", async () => {
    rpc.mockResolvedValue({ data: 1, error: null });
    for (let i = 0; i < 20; i += 1) await trackTestCompleted(ATTEMPT_ID, "7.7.7.7");
    expect(await trackTestCompleted(ATTEMPT_ID, "7.7.7.7")).toEqual({ ok: false });
    expect(rpc).toHaveBeenCalledTimes(20);
  });
});
