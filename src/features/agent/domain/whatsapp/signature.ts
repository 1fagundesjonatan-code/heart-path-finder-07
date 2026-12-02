import { createHmac, timingSafeEqual } from "node:crypto";

const PREFIX = "sha256=";
const HEX_SHA256 = /^[0-9a-fA-F]{64}$/;

/** Valida `X-Hub-Signature-256` sobre os bytes brutos do corpo. Nunca lança. */
export function verifyMetaSignature(
  rawBody: string | Uint8Array,
  header: string | null | undefined,
  secret: string,
): boolean {
  if (!secret || !header?.startsWith(PREFIX)) return false;
  const received = header.slice(PREFIX.length);
  if (!HEX_SHA256.test(received)) return false;

  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(received, "hex"));
}
