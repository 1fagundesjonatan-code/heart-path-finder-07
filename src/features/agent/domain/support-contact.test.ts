import { describe, expect, test } from "vitest";
import { buildSupportContact, SUPPORT_WHATSAPP_MESSAGE } from "./support-contact";

describe("buildSupportContact", () => {
  test("WhatsApp: normaliza o número e leva só o texto pronto", () => {
    const contact = buildSupportContact({ whatsappNumber: "+55 (11) 91234-5678" });
    expect(contact?.kind).toBe("whatsapp");
    expect(contact?.href).toBe(
      `https://wa.me/5511912345678?text=${encodeURIComponent(SUPPORT_WHATSAPP_MESSAGE)}`,
    );
  });

  test("o texto pronto não carrega nada da conversa", () => {
    expect(SUPPORT_WHATSAPP_MESSAGE).not.toMatch(/crise|viver|morrer|tipo/i);
  });

  test("WhatsApp tem prioridade sobre o e-mail", () => {
    const contact = buildSupportContact({
      whatsappNumber: "5511912345678",
      email: "equipe@exemplo.com",
    });
    expect(contact?.kind).toBe("whatsapp");
  });

  test("número inválido cai para o e-mail", () => {
    const contact = buildSupportContact({ whatsappNumber: "123", email: "equipe@exemplo.com" });
    expect(contact).toMatchObject({ kind: "email" });
    expect(contact?.href.startsWith("mailto:equipe@exemplo.com?subject=")).toBe(true);
  });

  test.each([{}, { whatsappNumber: "abc", email: "sem-arroba" }, { email: "  " }])(
    "sem canal válido devolve null (%j)",
    (config) => {
      expect(buildSupportContact(config)).toBeNull();
    },
  );
});
