const OPT_OUT_WORDS = new Set(["sair", "parar"]);
const OPT_IN_WORDS = new Set(["voltar"]);

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

/** Só a mensagem inteira conta: "não quero sair de casa" não aciona. */
export function isOptOut(text: string): boolean {
  return OPT_OUT_WORDS.has(normalize(text));
}

export function isOptIn(text: string): boolean {
  return OPT_IN_WORDS.has(normalize(text));
}
