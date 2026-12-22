import { describe, expect, it } from "vitest";
import { compactUtm, readUtm, utmSchema } from "./utm";

describe("readUtm", () => {
  it("lê só as chaves utm conhecidas e ignora vazias", () => {
    expect(readUtm("?utm_source=ig&utm_medium=&x=1&utm_campaign=%20dez%20")).toEqual({
      utm_source: "ig",
      utm_campaign: "dez",
    });
  });

  it("corta valores acima de 200 caracteres", () => {
    expect(readUtm(`?utm_source=${"a".repeat(300)}`).utm_source).toHaveLength(200);
  });

  it("devolve objeto vazio sem parâmetros", () => {
    expect(readUtm("")).toEqual({});
  });
});

describe("utmSchema / compactUtm", () => {
  it("rejeita chaves desconhecidas", () => {
    expect(utmSchema.safeParse({ evil: "x" }).success).toBe(false);
  });

  it("compactUtm remove valores vazios", () => {
    expect(compactUtm({ utm_source: "ig", utm_medium: "" })).toEqual({ utm_source: "ig" });
  });
});
