import { createHmac } from "node:crypto";
import { describe, expect, test } from "vitest";
import { verifyMetaSignature } from "./signature";

const secret = "app-secret";
const body = '{"object":"whatsapp_business_account","entry":[]}';
const sign = (raw: string | Uint8Array, key = secret) =>
  `sha256=${createHmac("sha256", key).update(raw).digest("hex")}`;

describe("verifyMetaSignature", () => {
  test("assinatura válida passa, em string e em bytes", () => {
    expect(verifyMetaSignature(body, sign(body), secret)).toBe(true);
    const bytes = new TextEncoder().encode(body);
    expect(verifyMetaSignature(bytes, sign(bytes), secret)).toBe(true);
  });

  test("hex em maiúsculas passa", () => {
    const header = `sha256=${sign(body).slice(7).toUpperCase()}`;
    expect(verifyMetaSignature(body, header, secret)).toBe(true);
  });

  test("corpo alterado em 1 byte falha", () => {
    expect(verifyMetaSignature(body.replace("entry", "entrz"), sign(body), secret)).toBe(false);
  });

  test("corpo reserializado com espaços diferentes falha", () => {
    const pretty = JSON.stringify(JSON.parse(body), null, 2);
    expect(verifyMetaSignature(pretty, sign(body), secret)).toBe(false);
  });

  test("segredo errado ou vazio falha", () => {
    expect(verifyMetaSignature(body, sign(body, "outro"), secret)).toBe(false);
    expect(verifyMetaSignature(body, sign(body, ""), "")).toBe(false);
  });

  test.each([
    ["ausente", undefined],
    ["nulo", null],
    ["vazio", ""],
    ["sem prefixo", sign(body).slice(7)],
    ["prefixo errado", sign(body).replace("sha256=", "sha1=")],
    ["curto", "sha256=abcd"],
    ["longo", `${sign(body)}00`],
    ["não hex", `sha256=${"z".repeat(64)}`],
  ])("cabeçalho %s falha sem lançar", (_label, header) => {
    expect(verifyMetaSignature(body, header, secret)).toBe(false);
  });

  test("corpo vazio e unicode", () => {
    expect(verifyMetaSignature("", sign(""), secret)).toBe(true);
    expect(verifyMetaSignature("olá 😀", sign("olá 😀"), secret)).toBe(true);
  });
});
