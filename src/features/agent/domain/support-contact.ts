export const SUPPORT_WHATSAPP_MESSAGE =
  "Olá! Vim pelo chat do The Self Map e gostaria de falar com uma pessoa da equipe.";
export const SUPPORT_EMAIL_SUBJECT = "Quero falar com a equipe do The Self Map";

export type SupportContact = {
  kind: "whatsapp" | "email";
  /** Link que o próprio usuário abre com um toque. O sistema nunca envia nada por ele. */
  href: string;
};

const MIN_PHONE_DIGITS = 10;
const MAX_PHONE_DIGITS = 15;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function whatsappDigits(raw: string | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= MIN_PHONE_DIGITS && digits.length <= MAX_PHONE_DIGITS ? digits : null;
}

/**
 * Canal de "Falar com a equipe": WhatsApp primeiro, e-mail se não houver número. O texto pronto
 * não leva nada da conversa. Sem nenhum canal configurado devolve null (a UI não mostra o botão).
 */
export function buildSupportContact(config: {
  whatsappNumber?: string | undefined;
  email?: string | undefined;
}): SupportContact | null {
  const digits = whatsappDigits(config.whatsappNumber);
  if (digits) {
    return {
      kind: "whatsapp",
      href: `https://wa.me/${digits}?text=${encodeURIComponent(SUPPORT_WHATSAPP_MESSAGE)}`,
    };
  }
  const email = config.email?.trim();
  if (email && EMAIL_PATTERN.test(email)) {
    return {
      kind: "email",
      href: `mailto:${email}?subject=${encodeURIComponent(SUPPORT_EMAIL_SUBJECT)}`,
    };
  }
  return null;
}
