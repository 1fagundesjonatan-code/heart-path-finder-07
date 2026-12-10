import { describe, expect, test } from "vitest";
import {
  AI_NOTICE,
  OPT_IN_CONFIRMATION,
  HANDOFF_NOTICE,
  OPT_OUT_CONFIRMATION,
  UNSUPPORTED_MEDIA_NOTICE,
} from "./notices";
import { isOptIn, isOptOut } from "./opt-out";
import { WHATSAPP_MAX_CHARS } from "./split-message";

const all = {
  AI_NOTICE,
  OPT_OUT_CONFIRMATION,
  OPT_IN_CONFIRMATION,
  UNSUPPORTED_MEDIA_NOTICE,
  HANDOFF_NOTICE,
};

describe("notices", () => {
  test.each(Object.entries(all))("%s cabe numa mensagem e não usa travessão", (_name, text) => {
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(WHATSAPP_MAX_CHARS);
    expect(text).not.toContain("—");
  });

  test("aviso ensina a sair e a confirmação ensina a voltar com palavras reconhecidas", () => {
    expect(isOptOut("SAIR")).toBe(true);
    expect(AI_NOTICE).toContain("SAIR");
    expect(isOptIn("VOLTAR")).toBe(true);
    expect(OPT_OUT_CONFIRMATION).toContain("VOLTAR");
  });
});
