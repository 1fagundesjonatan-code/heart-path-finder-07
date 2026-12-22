const BR_DDI = "55";

/** Retorna os 10 ou 11 dígitos nacionais (DDD + número) ou null se inválido. */
function toNationalDigits(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+") || digits.length > 11) {
    if (!digits.startsWith(BR_DDI)) return null;
    digits = digits.slice(BR_DDI.length);
  }
  if (digits.length !== 10 && digits.length !== 11) return null;
  if (!/^[1-9][1-9]/.test(digits)) return null;
  if (digits.length === 11 && digits[2] !== "9") return null;
  return digits;
}

export function normalizeBrPhone(raw: string): string | null {
  const national = toNationalDigits(raw);
  return national ? `+${BR_DDI}${national}` : null;
}

export function isValidBrPhone(raw: string): boolean {
  return toNationalDigits(raw) !== null;
}

/** Celular brasileiro: DDD + 9 dígitos começando em 9 (11 dígitos). Fixo (10 dígitos) não vale. */
export function isValidBrMobile(raw: string): boolean {
  return toNationalDigits(raw)?.length === 11;
}

export type BrMobileIssue = "empty" | "short" | "ddd" | "not_mobile";

/** Dígitos nacionais sem validar: tira o 55 quando há "+" ou mais de 11 dígitos. */
function nationalDigitsOf(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const hasDdi = raw.trim().startsWith("+") || digits.length > 11;
  return hasDdi && digits.startsWith(BR_DDI) ? digits.slice(BR_DDI.length) : digits;
}

/**
 * Por que um número não vale como celular (null = vale). Serve só para escolher a mensagem de
 * erro; `isValidBrMobile` continua sendo a regra. Os dois nunca divergem (coberto em teste).
 */
export function brMobileIssue(raw: string): BrMobileIssue | null {
  if (isValidBrMobile(raw)) return null;
  const national = nationalDigitsOf(raw);
  if (national.length === 0) return "empty";
  if (national.length >= 2 && !/^[1-9][1-9]/.test(national)) return "ddd";
  if (national.length < 10) return "short";
  return "not_mobile";
}

/** Máscara de digitação: (11) 91234-5678 ou (11) 1234-5678. */
export function formatBrPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+") && digits.startsWith(BR_DDI)) digits = digits.slice(BR_DDI.length);
  digits = digits.slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : "";
  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  const split = digits.length > 10 ? 5 : 4;
  if (rest.length <= split) return `(${ddd}) ${rest}`;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}
