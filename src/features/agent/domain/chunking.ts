const CHARS_PER_TOKEN = 4;
const MIN_BREAK_RATIO = 0.5;
const BREAKS = ["\n\n", "\n", ". ", " "] as const;

export const DEFAULT_CHUNK_TOKENS = 500;
export const DEFAULT_OVERLAP_TOKENS = 50;

export type ChunkOptions = { targetTokens?: number; overlapTokens?: number };

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/** Normaliza texto extraído de PDF, vídeo ou imagem antes de virar chunk. */
export function normalizeExtractedText(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}\u200b\ufeff]/gu, (char) => (char === "\n" || char === "\t" ? char : ""))
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function findEnd(text: string, start: number, size: number): number {
  const hardEnd = Math.min(start + size, text.length);
  if (hardEnd >= text.length) return text.length;

  const floor = start + Math.floor(size * MIN_BREAK_RATIO);
  for (const marker of BREAKS) {
    const at = text.lastIndexOf(marker, hardEnd - marker.length);
    if (at >= floor) return at + marker.length;
  }
  return isHighSurrogate(text.charCodeAt(hardEnd - 1)) ? hardEnd - 1 : hardEnd;
}

function findNextStart(text: string, end: number, start: number, overlap: number): number {
  let next = Math.max(end - overlap, start + 1);
  if (isLowSurrogate(text.charCodeAt(next))) next += 1;
  const space = text.indexOf(" ", next);
  if (space !== -1 && space < end) next = space + 1;
  return next;
}

/**
 * Divide o texto em trechos de tamanho aproximado (1 token ~ 4 caracteres) com sobreposição.
 * Prefere quebrar em parágrafo, linha, frase e palavra, nessa ordem. Determinístico.
 */
export function chunkText(text: string, options: ChunkOptions = {}): string[] {
  const targetTokens = options.targetTokens ?? DEFAULT_CHUNK_TOKENS;
  const overlapTokens = options.overlapTokens ?? DEFAULT_OVERLAP_TOKENS;
  if (targetTokens < 1 || overlapTokens < 0 || overlapTokens >= targetTokens) {
    throw new RangeError("overlapTokens must be >= 0 and smaller than targetTokens");
  }

  const source = text.trim();
  if (!source) return [];

  const size = targetTokens * CHARS_PER_TOKEN;
  const overlap = overlapTokens * CHARS_PER_TOKEN;
  const chunks: string[] = [];

  let start = 0;
  while (start < source.length) {
    const end = findEnd(source, start, size);
    const piece = source.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= source.length) break;
    start = findNextStart(source, end, start, overlap);
  }
  return chunks;
}
