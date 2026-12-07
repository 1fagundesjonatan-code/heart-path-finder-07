export function maskPhone(phone: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return "Sem telefone";
  const br = /^55(\d{2})9\d{4}(\d{4})$/.exec(digits);
  if (br) return `(${br[1]}) 9****-${br[2]}`;
  return `****${digits.slice(-4)}`;
}
