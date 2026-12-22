/** Chave canônica de id: "7" vale, "07", "7.0", "1e1" e " 7" não (todas dariam `Number(k) === 7`). */
export function isCanonicalIdKey(key: string): boolean {
  return String(Number(key)) === key;
}
