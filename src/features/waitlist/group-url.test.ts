import { describe, expect, it } from "vitest";
import { isGroupUrlConfigured } from "./group-url";

describe("isGroupUrlConfigured", () => {
  it("rejects the placeholder and empty values", () => {
    expect(isGroupUrlConfigured("[link do grupo do WhatsApp]")).toBe(false);
    expect(isGroupUrlConfigured("")).toBe(false);
    expect(isGroupUrlConfigured("javascript:alert(1)")).toBe(false);
  });

  it("accepts https links", () => {
    expect(isGroupUrlConfigured("https://chat.whatsapp.com/abc")).toBe(true);
  });
});
