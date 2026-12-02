const MIN_DIGITS = 10;
const MAX_DIGITS = 15;
const BR_COUNTRY_CODE = "55";

export type AllowlistAddResult = { list: string[]; rejected: string[] };

/** Só dígitos. Número nacional (10 ou 11 dígitos, sem "+") ganha o 55, como o WhatsApp entrega. */
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  const hasCountryCode = input.trim().startsWith("+");
  if (!hasCountryCode && (digits.length === 10 || digits.length === 11)) {
    digits = BR_COUNTRY_CODE + digits;
  }
  return digits.length >= MIN_DIGITS && digits.length <= MAX_DIGITS ? digits : null;
}

/** Aceita vários números separados por vírgula, ponto e vírgula ou quebra de linha. */
export function addToAllowlist(current: readonly string[], input: string): AllowlistAddResult {
  const list = [...current];
  const rejected: string[] = [];
  const parts = input
    .split(/[,;\n]/)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    const phone = normalizePhone(part);
    if (!phone) rejected.push(part);
    else if (!list.includes(phone)) list.push(phone);
  }
  return { list, rejected };
}

export function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  const national = digits.startsWith(BR_COUNTRY_CODE) ? digits.slice(2) : "";
  if (national.length === 10 || national.length === 11) {
    const rest = national.slice(2);
    const split = rest.length - 4;
    return `+55 (${national.slice(0, 2)}) ${rest.slice(0, split)}-${rest.slice(split)}`;
  }
  return digits ? `+${digits}` : value;
}

export function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
