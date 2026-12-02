import { describe, expect, it } from "vitest";
import { parseSignupMessage } from "./embedded-signup";

const FB = "https://www.facebook.com";
const msg = (event: string, data: unknown) =>
  JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event, data, version: "3" });

describe("parseSignupMessage", () => {
  it("lê o término do onboarding do app com waba_id", () => {
    expect(
      parseSignupMessage(FB, msg("FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", { waba_id: "123" })),
    ).toEqual({ kind: "finish", wabaId: "123", phoneNumberId: null });
  });

  it("lê FINISH com os dois ids", () => {
    expect(parseSignupMessage(FB, msg("FINISH", { waba_id: "1", phone_number_id: "2" }))).toEqual({
      kind: "finish",
      wabaId: "1",
      phoneNumberId: "2",
    });
  });

  it("lê CANCEL e ERROR", () => {
    expect(parseSignupMessage(FB, msg("CANCEL", { current_step: "x" }))).toEqual({
      kind: "cancel",
    });
    expect(parseSignupMessage(FB, msg("ERROR", { error_message: "falhou" }))).toEqual({
      kind: "error",
      message: "falhou",
    });
    expect(parseSignupMessage(FB, msg("ERROR", {}))).toEqual({ kind: "error", message: null });
  });

  it("aceita subdomínios de facebook.com e rejeita outras origens", () => {
    const body = msg("CANCEL", {});
    expect(parseSignupMessage("https://web.facebook.com", body)).not.toBeNull();
    expect(parseSignupMessage("https://evilfacebook.com", body)).toBeNull();
    expect(parseSignupMessage("https://facebook.com.evil.io", body)).toBeNull();
    expect(parseSignupMessage("not a url", body)).toBeNull();
  });

  it("ignora mensagens que não são do Embedded Signup", () => {
    expect(parseSignupMessage(FB, "texto solto")).toBeNull();
    expect(parseSignupMessage(FB, { type: "WA_EMBEDDED_SIGNUP" })).toBeNull();
    expect(parseSignupMessage(FB, JSON.stringify({ type: "OTHER", event: "FINISH" }))).toBeNull();
    expect(parseSignupMessage(FB, msg("UNKNOWN", {}))).toBeNull();
    expect(parseSignupMessage(FB, "null")).toBeNull();
  });
});
