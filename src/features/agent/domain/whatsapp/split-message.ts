export const WHATSAPP_MAX_CHARS = 4096;

const BREAKS = ["\n\n", "\n", ". ", " "] as const;
const MIN_BREAK_RATIO = 0.3;
const BOLD_OPEN = "\u0001";
const BOLD_CLOSE = "\u0002";

function formatPlain(segment: string): string {
  const lines = segment.split("\n").flatMap((line) => {
    if (/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(line) && line.includes("-")) return [];
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return [];

    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const title = (heading[1] ?? "").replace(/\*\*|__/g, "");
      return [`${BOLD_OPEN}${title}${BOLD_CLOSE}`];
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      return [
        line
          .trim()
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim())
          .join(" | "),
      ];
    }
    return [line.replace(/^(\s*)[*+-]\s+/, "$1- ")];
  });

  return lines
    .join("\n")
    .replace(
      /\*\*(.+?)\*\*|__(.+?)__/g,
      (_m, a: string | undefined, b: string | undefined) => `${BOLD_OPEN}${a ?? b}${BOLD_CLOSE}`,
    )
    .replace(/(?<![*\w])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![*\w])/g, "_$1_")
    .replace(/~~(.+?)~~/g, "~$1~")
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, (_m, label: string, url: string) =>
      label === url ? url : `${label} (${url})`,
    )
    .replaceAll(BOLD_OPEN, "*")
    .replaceAll(BOLD_CLOSE, "*");
}

/** Converte markdown do modelo para a formatação do WhatsApp. Código fica intacto. */
export function formatForWhatsApp(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, "\n")
    .split(/(```[\s\S]*?```|`[^`\n]+`)/)
    .map((part, index) => (index % 2 === 1 ? part : formatPlain(part)))
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cutPoint(text: string, limit: number): number {
  if (text.length <= limit) return text.length;
  const floor = Math.floor(limit * MIN_BREAK_RATIO);
  for (const marker of BREAKS) {
    const at = text.lastIndexOf(marker, limit - marker.length);
    if (at >= floor) return at + marker.length;
  }
  const code = text.charCodeAt(limit - 1);
  return code >= 0xd800 && code <= 0xdbff ? limit - 1 : limit;
}

/** Divide em partes de até `limit` caracteres, preferindo parágrafo, linha, frase e palavra. */
export function splitForWhatsApp(text: string, limit = WHATSAPP_MAX_CHARS): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest) {
    const end = cutPoint(rest, limit);
    const part = rest.slice(0, end).trim();
    if (part) parts.push(part);
    rest = rest.slice(end).trim();
  }
  return parts;
}
