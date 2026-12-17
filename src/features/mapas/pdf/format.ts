const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

/** `2026-06-15` -> `15 de junho de 2026`. Sem Intl: independe do ICU do runtime. */
export function formatLongDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const monthName = MONTHS[month - 1];
  if (!year || !monthName || !day) throw new Error(`Data inválida: ${isoDate}`);
  return `${day} de ${monthName} de ${year}`;
}

export function slugifyName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** `mapa-de-partida-[nome]-[aaaa-mm-dd].pdf` (especificação). */
export function partidaFileName(name: string, deliveredAt: string): string {
  return `mapa-de-partida-${slugifyName(name)}-${deliveredAt}.pdf`;
}
