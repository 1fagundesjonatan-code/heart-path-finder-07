import { createHmac } from "node:crypto";
import { readRaw } from "@/integrations/supabase/env.server";
import { isValidIpHashKey } from "../ip-hash-key";

/** Chave do HMAC do IP, só do servidor. Null quando ausente ou curta (a gravação é recusada). */
export function readIpHashKey(): string | null {
  const key = readRaw("ASSESSMENT_IP_HASH_KEY");
  return isValidIpHashKey(key) ? key : null;
}

/**
 * HMAC-SHA256 do IP em hex minúsculo (64 caracteres), o que a RPC `save_enneagram_result` espera em
 * `p_ip_hash`. O IP cru nunca sai do servidor. Sem IP: null.
 */
export function ipHashOf(ip: string | null, key: string): string | null {
  return ip ? createHmac("sha256", key).update(ip).digest("hex") : null;
}
