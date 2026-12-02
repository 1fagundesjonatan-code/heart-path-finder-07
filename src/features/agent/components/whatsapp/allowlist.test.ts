import { describe, expect, it } from "vitest";
import { addToAllowlist, formatPhone, normalizePhone, sameList } from "./allowlist";

describe("normalizePhone", () => {
  it("remove máscara e acrescenta 55 em número nacional", () => {
    expect(normalizePhone("(11) 99999-8888")).toBe("5511999998888");
    expect(normalizePhone("11 3333-4444")).toBe("551133334444");
  });
  it("mantém número que já tem código do país", () => {
    expect(normalizePhone("+55 11 99999-8888")).toBe("5511999998888");
    expect(normalizePhone("+1 415 555 0100")).toBe("14155550100");
  });
  it("rejeita vazio, curto e longo demais", () => {
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("1234567890123456")).toBeNull();
  });
});

describe("addToAllowlist", () => {
  it("adiciona vários, deduplica e separa os inválidos", () => {
    const result = addToAllowlist(["5511999998888"], "(11) 99999-8888, 21 98888-7777\n123");
    expect(result.list).toEqual(["5511999998888", "5521988887777"]);
    expect(result.rejected).toEqual(["123"]);
  });
  it("não muta a lista original", () => {
    const current = ["5511999998888"];
    addToAllowlist(current, "21 98888-7777");
    expect(current).toEqual(["5511999998888"]);
  });
});

describe("formatPhone e sameList", () => {
  it("formata número brasileiro e deixa internacional simples", () => {
    expect(formatPhone("5511999998888")).toBe("+55 (11) 99999-8888");
    expect(formatPhone("551133334444")).toBe("+55 (11) 3333-4444");
    expect(formatPhone("14155550100")).toBe("+14155550100");
  });
  it("compara listas na ordem", () => {
    expect(sameList(["a"], ["a"])).toBe(true);
    expect(sameList(["a"], ["b"])).toBe(false);
    expect(sameList([], ["b"])).toBe(false);
  });
});
