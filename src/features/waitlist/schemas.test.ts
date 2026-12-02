import { describe, expect, it } from "vitest";
import { waitlistFormSchema, waitlistInputSchema } from "./schemas";

const valid = {
  fullName: "  Ana Souza ",
  email: " ANA@Example.com ",
  phone: "(11) 91234-5678",
  privacyConsent: true,
  marketingConsent: false,
  website: "",
};

describe("waitlistFormSchema", () => {
  it("accepts and normalizes valid data", () => {
    const parsed = waitlistFormSchema.parse(valid);
    expect(parsed.fullName).toBe("Ana Souza");
    expect(parsed.email).toBe("ana@example.com");
  });

  it("rejects short and long names", () => {
    expect(waitlistFormSchema.safeParse({ ...valid, fullName: "A" }).success).toBe(false);
    expect(waitlistFormSchema.safeParse({ ...valid, fullName: "a".repeat(121) }).success).toBe(
      false,
    );
    expect(waitlistFormSchema.safeParse({ ...valid, fullName: "a".repeat(120) }).success).toBe(
      true,
    );
  });

  it("rejects invalid email and phone", () => {
    expect(waitlistFormSchema.safeParse({ ...valid, email: "ana@" }).success).toBe(false);
    expect(waitlistFormSchema.safeParse({ ...valid, phone: "123" }).success).toBe(false);
  });

  it("requires privacy consent but not marketing", () => {
    expect(waitlistFormSchema.safeParse({ ...valid, privacyConsent: false }).success).toBe(false);
    expect(waitlistFormSchema.safeParse({ ...valid, marketingConsent: true }).success).toBe(true);
  });
});

describe("waitlistInputSchema", () => {
  it("requires startedAt and rejects unknown utm keys", () => {
    expect(waitlistInputSchema.safeParse({ ...valid, utm: {} }).success).toBe(false);
    expect(
      waitlistInputSchema.safeParse({ ...valid, startedAt: 1, utm: { evil: "x" } }).success,
    ).toBe(false);
    expect(
      waitlistInputSchema.safeParse({ ...valid, startedAt: 1, utm: { utm_source: "ig" } }).success,
    ).toBe(true);
  });
});
