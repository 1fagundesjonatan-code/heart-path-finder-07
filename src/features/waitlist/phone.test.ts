import { describe, expect, it } from "vitest";
import { formatBrPhoneInput, isValidBrPhone, normalizeBrPhone } from "./phone";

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
