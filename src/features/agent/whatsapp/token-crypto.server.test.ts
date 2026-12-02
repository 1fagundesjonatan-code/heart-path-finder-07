import { randomBytes } from "node:crypto";
import { describe, expect, test } from "vitest";
import { decryptToken, encryptToken } from "./token-crypto.server";

const key = randomBytes(32).toString("base64");

describe("token-crypto", () => {
  test("ida e volta, incluindo unicode e vazio", () => {
    for (const plain of ["EAAG-token", "", "tökén 😀"]) {
      expect(decryptToken(encryptToken(plain, key), key)).toBe(plain);
    }
  });

  test("IV diferente a cada cifra", () => {
    expect(encryptToken("abc", key)).not.toBe(encryptToken("abc", key));
  });

  test("o texto cifrado não contém o token", () => {
    expect(encryptToken("EAAG-segredo", key)).not.toContain("EAAG-segredo");
  });

  test("chave errada falha", () => {
    const other = randomBytes(32).toString("base64");
    expect(() => decryptToken(encryptToken("abc", key), other)).toThrow("Failed to decrypt token");
  });

  test("texto adulterado falha na autenticação", () => {
    const [v, iv, tag, ct] = encryptToken("abc", key).split(".");
    const flipped = Buffer.from(ct!, "base64url");
    flipped[0] = flipped[0]! ^ 1;
    expect(() =>
      decryptToken([v, iv, tag, flipped.toString("base64url")].join("."), key),
    ).toThrow();
    const badTag = Buffer.from(tag!, "base64url");
    badTag[0] = badTag[0]! ^ 1;
    expect(() => decryptToken([v, iv, badTag.toString("base64url"), ct].join("."), key)).toThrow();
  });

  test.each(["", "abc", "v2.a.b.c", "v1.a.b", "v1.a.b.c.d"])("formato inválido %j", (payload) => {
    expect(() => decryptToken(payload, key)).toThrow();
  });

  test("chave com tamanho errado é rejeitada", () => {
    expect(() => encryptToken("abc", randomBytes(16).toString("base64"))).toThrow("32 bytes");
    expect(() => encryptToken("abc", "")).toThrow();
  });
});
