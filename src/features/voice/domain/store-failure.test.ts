import { describe, expect, test } from "vitest";
import { isTransientStoreCode, transportDiagnosticsOf } from "./store-failure";

const details = [
  "TypeError: fetch failed",
  "",
  "Caused by: ConnectTimeoutError: Connect Timeout Error (attempted address: x.supabase.co:443, timeout: 10000ms) (UND_ERR_CONNECT_TIMEOUT)",
  "ConnectTimeoutError: Connect Timeout Error",
  "    at onConnectTimeout (node:internal/deps/undici/undici:1:1)",
].join("\n");

describe("transportDiagnosticsOf", () => {
  test("extrai o nome do erro e o código da causa de uma falha de rede", () => {
    expect(
      transportDiagnosticsOf({ code: "", message: "TypeError: fetch failed", details }),
    ).toEqual({ errorName: "TypeError", causeCode: "UND_ERR_CONNECT_TIMEOUT" });
  });

  test("devolve só o nome quando não há causa", () => {
    expect(
      transportDiagnosticsOf({ code: "", message: "AbortError: This operation was aborted" }),
    ).toEqual({ errorName: "AbortError" });
  });

  test("não expõe nada de erros com código do Postgres (a mensagem pode citar a linha)", () => {
    expect(
      transportDiagnosticsOf({
        code: "23514",
        message: "new row violates check constraint, Failing row contains (Ana, 5511999990000)",
        details: "Failing row contains (Ana, 5511999990000)",
      }),
    ).toEqual({});
  });

  test("devolve vazio com campos ausentes", () => {
    expect(transportDiagnosticsOf({})).toEqual({});
  });
});

describe("isTransientStoreCode", () => {
  test.each(["unknown", "08006", "40001", "40P01", "53300", "57P01", "PGRST000", "PGRST002"])(
    "%s vale repetir",
    (code) => expect(isTransientStoreCode(code)).toBe(true),
  );

  test.each(["23505", "23514", "42501", "22P02", "PGRST116", "PGRST301", ""])(
    "%s não vale repetir",
    (code) => expect(isTransientStoreCode(code)).toBe(false),
  );
});
