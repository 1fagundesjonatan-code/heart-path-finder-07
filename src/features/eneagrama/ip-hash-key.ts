/** Tamanho mínimo da chave do HMAC do IP (`ASSESSMENT_IP_HASH_KEY`). Sem imports com alias: o build a usa. */
export const MIN_IP_HASH_KEY_LENGTH = 32;

export function isValidIpHashKey(key: string | undefined): key is string {
  return typeof key === "string" && key.length >= MIN_IP_HASH_KEY_LENGTH;
}
