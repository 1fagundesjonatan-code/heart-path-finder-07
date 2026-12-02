const BR_DDI = "55";

/** Só dígitos; assume Brasil quando o número vem sem DDI (10 ou 11 dígitos). */
export function whatsappUrl(phone: string | null): string | null {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (digits.length < 10 || digits.length > 13) return null;
  const international = digits.length <= 11 ? `${BR_DDI}${digits}` : digits;
  return `https://wa.me/${international}`;
}

export function telUrl(phone: string | null): string | null {
  const dialable = phone?.replace(/[^\d+]/g, "") ?? "";
  return dialable.replace(/\+/g, "").length >= 8 ? `tel:${dialable}` : null;
}
