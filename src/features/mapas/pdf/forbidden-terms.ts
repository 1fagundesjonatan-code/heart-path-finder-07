/** Vocabulário proibido nos mapas (especificação: regras de texto e checklist). */
const FORBIDDEN: readonly { label: string; pattern: RegExp }[] = [
  { label: "ferida", pattern: /\bferidas?\b/i },
  { label: "mito", pattern: /\bmitos?\b/i },
  { label: "diagnóstico", pattern: /\bdiagn[óo]sticos?\b/i },
  { label: "Institute", pattern: /\binstitute\b/i },
  // Só o NOME antigo do tipo 2 ("O Prestativo", "2 · Prestativo"); o adjetivo "prestativo demais" é texto da ficha.
  { label: "Prestativo", pattern: /\bO Prestativo\b|\d\s*[·—–-]\s*Prestativo\b/ },
  { label: "você é o Tipo", pattern: /\bvocê é (o|um) tipo\b/i },
];

/** "não é um diagnóstico" é a única ocorrência permitida de "diagnóstico". */
const ALLOWED = /n[ãa]o (é )?um diagn[óo]stico/gi;

export function findForbiddenTerms(text: string): string[] {
  const normalized = text.replace(/\s+/g, " ").replace(ALLOWED, "");
  return FORBIDDEN.filter(({ pattern }) => pattern.test(normalized)).map(({ label }) => label);
}
