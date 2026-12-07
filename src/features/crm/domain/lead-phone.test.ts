import { describe, expect, it } from "vitest";
import { maskPhone } from "@/features/crm/domain/lead-phone";

describe("maskPhone", () => {
  it("handles missing phone", () => {
    expect(maskPhone(null)).toBe("Sem telefone");
  });

  it("masks a BR mobile with country code", () => {
    expect(maskPhone("5547991258170")).toBe("(47) 9****-8170");
  });

  it("masks other formats keeping the last 4 digits", () => {
    expect(maskPhone("554733334444")).toBe("****4444");
    expect(maskPhone("+1 (415) 555-0132")).toBe("****0132");
  });

  it("does not throw on garbage", () => {
    expect(() => maskPhone("abc")).not.toThrow();
    expect(maskPhone("")).toBe("Sem telefone");
  });
});
