import { describe, expect, it } from "vitest";
import {
  brMobileIssue,
  formatBrPhoneInput,
  isValidBrMobile,
  isValidBrPhone,
  normalizeBrPhone,
} from "./phone";

describe("normalizeBrPhone", () => {
  it.each([
    ["(11) 91234-5678", "+5511912345678"],
    ["11912345678", "+5511912345678"],
    ["+55 11 91234-5678", "+5511912345678"],
    ["5511912345678", "+5511912345678"],
    ["(21) 3456-7890", "+552134567890"],
  ])("normalizes %s", (raw, expected) => {
    expect(normalizeBrPhone(raw)).toBe(expected);
  });

  it.each([
    "",
    "123",
    "(01) 91234-5678",
    "(11) 81234-5678",
    "+1 415 555 2671",
    "119123456789",
    "abc",
  ])("rejects %s", (raw) => {
    expect(normalizeBrPhone(raw)).toBeNull();
    expect(isValidBrPhone(raw)).toBe(false);
  });
});

describe("formatBrPhoneInput", () => {
  it.each([
    ["", ""],
    ["1", "(1"],
    ["11", "(11"],
    ["119", "(11) 9"],
    ["1191234", "(11) 9123-4"],
    ["11912345678", "(11) 91234-5678"],
    ["1134567890", "(11) 3456-7890"],
    ["+5511912345678", "(11) 91234-5678"],
    ["119123456789999", "(11) 91234-5678"],
  ])("formats %s", (raw, expected) => {
    expect(formatBrPhoneInput(raw)).toBe(expected);
  });
});

describe("isValidBrMobile", () => {
  it.each(["(11) 91234-5678", "11912345678", "+55 11 91234-5678", "5511912345678", "55912345678"])(
    "aceita celular %s",
    (raw) => {
      expect(isValidBrMobile(raw)).toBe(true);
    },
  );

  it.each([
    ["(21) 3456-7890", "fixo de 10 dígitos"],
    ["(11) 81234-5678", "11 dígitos sem o 9"],
    ["(01) 91234-5678", "DDD com 0"],
    ["(10) 91234-5678", "DDD terminando em 0"],
    ["", "vazio"],
    ["119123456", "curto"],
    ["+1 415 555 2671", "outro país"],
    ["119123456789", "dígitos demais"],
    ["abc", "sem dígitos"],
  ])("rejeita %s (%s)", (raw) => {
    expect(isValidBrMobile(raw)).toBe(false);
  });

  it("fixo continua valendo para isValidBrPhone (regra da lista de espera)", () => {
    expect(isValidBrPhone("(21) 3456-7890")).toBe(true);
    expect(isValidBrMobile("(21) 3456-7890")).toBe(false);
  });
});

describe("brMobileIssue", () => {
  it.each([
    ["", "empty"],
    ["   ", "empty"],
    ["(11) 9123", "short"],
    ["(1", "short"],
    ["(21) 3456-7890", "not_mobile"],
    ["(11) 81234-5678", "not_mobile"],
    ["(01) 91234-5678", "ddd"],
    ["(10) 91234-5678", "ddd"],
    ["0", "short"],
    ["01", "ddd"],
  ])("explica %s como %s", (raw, expected) => {
    expect(brMobileIssue(raw)).toBe(expected);
  });

  it("devolve null exatamente quando isValidBrMobile é verdadeiro", () => {
    const samples = [
      "(11) 91234-5678",
      "+5511912345678",
      "(21) 3456-7890",
      "",
      "12",
      "(01) 91234-5678",
      "119123456789",
      "+1 415 555 2671",
      "(55) 91234-5678",
    ];
    for (const raw of samples) {
      expect(brMobileIssue(raw) === null).toBe(isValidBrMobile(raw));
    }
  });
});
