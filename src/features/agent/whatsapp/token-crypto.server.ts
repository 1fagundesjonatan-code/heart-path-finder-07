import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";
const IV_BYTES = 12;
const KEY_BYTES = 32;

function parseKey(key: string): Buffer {
  const buffer = Buffer.from(key, "base64");
  if (buffer.length !== KEY_BYTES) throw new Error("Encryption key must be 32 bytes in base64");
  return buffer;
}

/** Formato `v1.<iv>.<tag>.<ciphertext>` em base64url. A chave é 32 bytes em base64. */
export function encryptToken(plaintext: string, key: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, parseKey(key), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url"));
  return [VERSION, ...parts].join(".");
}

export function decryptToken(payload: string, key: string): string {
  const [version, iv, tag, ciphertext, ...rest] = payload.split(".");
  if (version !== VERSION || !iv || !tag || ciphertext === undefined || rest.length > 0) {
    throw new Error("Invalid encrypted token format");
  }
  try {
    const decipher = createDecipheriv(ALGORITHM, parseKey(key), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, "base64url")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch (error) {
    throw new Error("Failed to decrypt token", { cause: error });
  }
}
