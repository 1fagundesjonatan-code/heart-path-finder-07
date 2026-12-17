/** Aspas simples de abertura e fechamento viram aspas tipográficas (as fichas usam \'amém\'). */
export function curlyQuotes(value: string): string {
  return value.replace(/(^|[\s(])'([^']+)'(?=[\s.,;:!?)]|$)/g, "$1\u201C$2\u201D");
}

export function capitalizeFirst(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

export function stripFinalPeriod(value: string): string {
  return value.replace(/[.!]+$/, "");
}
