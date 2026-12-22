export type LegalSection = { id: string; title: string };

export type ParsedLegalDoc = {
  title: string;
  version: string;
  /** Markdown sem o título, a linha de versão e as notas de trabalho. */
  body: string;
  /** Seções de nível 2, na ordem, para o índice. */
  sections: LegalSection[];
};

const VERSION_PATTERN = /vers[ãa]o\s+(\d{4}-\d{2}-\d{2}(?:\.v\d+)?)/i;
const VERSION_LINE_PATTERN = /^\*\*.+\*\*\s*$/;
/** Blocos de citação de trabalho: não são texto legal e não vão para o site. */
const WORKING_NOTE_PATTERN = /^>\s*(\*\*Para o jurídico|Este é um rascunho)/i;

export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`]/g, "")
    .trim();
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function removeWorkingNotes(lines: readonly string[]): string[] {
  const kept: string[] = [];
  let isSkipping = false;
  lines.forEach((line, index) => {
    const isQuote = line.startsWith(">");
    const startsBlock = isQuote && !lines[index - 1]?.startsWith(">");
    if (startsBlock) isSkipping = WORKING_NOTE_PATTERN.test(line);
    if (!isQuote) isSkipping = false;
    if (!isSkipping) kept.push(line);
  });
  return kept;
}

/**
 * Lê um documento de `docs/legal/*.md`. Falha alto se faltar o título (`# `) ou a linha de versão
 * (`**Rascunho, versão AAAA-MM-DD, ...**` ou `**Versão AAAA-MM-DD**`): a versão entra no ledger de
 * consentimento e não pode ser silenciosamente vazia.
 */
export function parseLegalDoc(source: string): ParsedLegalDoc {
  const lines = source.replace(/\r\n/g, "\n").split("\n");

  const titleIndex = lines.findIndex((line) => line.startsWith("# "));
  if (titleIndex === -1) throw new Error("Documento legal sem título (linha iniciada por '# ').");

  const versionIndex = lines.findIndex(
    (line, index) =>
      index > titleIndex && VERSION_LINE_PATTERN.test(line) && VERSION_PATTERN.test(line),
  );
  const version = VERSION_PATTERN.exec(lines[versionIndex] ?? "")?.[1];
  if (!version) {
    throw new Error("Documento legal sem linha de versão (ex.: '**Versão 2026-12-22**').");
  }

  const rest = lines.filter((_, index) => index !== titleIndex && index !== versionIndex);
  const body = removeWorkingNotes(rest)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const sections = body
    .split("\n")
    .filter((line) => line.startsWith("## "))
    .map((line) => {
      const title = stripInlineMarkdown(line.slice(3));
      return { id: slugify(title), title };
    });

  return { title: stripInlineMarkdown(lines[titleIndex].slice(2)), version, body, sections };
}
