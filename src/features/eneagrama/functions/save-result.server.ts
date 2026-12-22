import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import { isRateLimited } from "@/lib/rate-limit";
import { saveCard } from "../content";
import { buildSaveResultArgs } from "../domain/build-save-args";
import { isAssessmentCardEnabled } from "../flags";
import { ipHashOf, readIpHashKey } from "./ip-hash.server";
import { MIN_CARD_FILL_MS, saveResultInputSchema } from "../schemas";

export type SaveResultReason = "unavailable" | "invalid" | "rate_limited" | "generic";
export type SaveResultResponse =
  { ok: true } | { ok: false; reason: SaveResultReason; message: string };

const SAVE_LIMIT = 5;
const COMPLETED_LIMIT = 20;
const WINDOW_MS = 10 * 60 * 1000;

const SQLSTATE_INVALID = "22023";
const SQLSTATE_RATE_LIMITED = "54000";

function fail(reason: SaveResultReason): SaveResultResponse {
  const message = {
    unavailable: saveCard.alerts.generic,
    invalid: saveCard.alerts.invalid,
    rate_limited: saveCard.alerts.rateLimit,
    generic: saveCard.alerts.generic,
  }[reason];
  return { ok: false, reason, message };
}

/**
 * Grava o resultado do teste pela RPC `save_enneagram_result` (única via de escrita).
 * - Notas e tipo principal são recalculados aqui (`buildSaveResultArgs`); o cliente só manda respostas.
 * - Nunca revela se o contato já existia. Reenvio da mesma tentativa é sucesso (idempotência no banco).
 * - Nada de dado pessoal no log: só o código do erro. O IP vai à RPC só como HMAC (`p_ip_hash`).
 * - Os limites por contato, telefone e IP vivem no banco (`54000`); o limite em memória é reforço.
 */
export async function saveResult(input: unknown, ip: string | null): Promise<SaveResultResponse> {
  if (!isAssessmentCardEnabled()) return fail("unavailable");
  const ipHashKey = readIpHashKey();
  if (!ipHashKey) {
    console.error("saveResult: ASSESSMENT_IP_HASH_KEY ausente ou com menos de 32 caracteres");
    return fail("unavailable");
  }
  const parsed = saveResultInputSchema.safeParse(input);
  if (!parsed.success) return fail("invalid");
  const data = parsed.data;
  if (data.website !== "") return { ok: true };
  if (data.cardFilledInMs < MIN_CARD_FILL_MS) return fail("invalid");
  // Sem IP conhecido não limita: uma chave única bloquearia todo mundo junto.
  if (ip && isRateLimited(`assessment-save:${ip}`, SAVE_LIMIT, WINDOW_MS)) {
    return fail("rate_limited");
  }

  try {
    const { error } = await createServiceRoleClient().rpc(
      "save_enneagram_result",
      buildSaveResultArgs(data, undefined, ipHashOf(ip, ipHashKey)),
    );
    if (!error) return { ok: true };

    console.error("saveResult: falha", { code: error.code });
    if (error.code === SQLSTATE_INVALID) return fail("invalid");
    if (error.code === SQLSTATE_RATE_LIMITED) return fail("rate_limited");
    return fail("generic");
  } catch (error) {
    console.error("saveResult: erro inesperado", {
      name: error instanceof Error ? error.name : "unknown",
    });
    return fail("generic");
  }
}

/**
 * Evento anônimo `test_completed`: o denominador da taxa do cartão (plano 0a, seção 10).
 * Sem dado pessoal e sem respostas; só o UUID da tentativa. Falha não bloqueia o resultado.
 */
export async function trackTestCompleted(
  attemptId: string,
  ip: string | null,
): Promise<{ ok: boolean }> {
  if (!isAssessmentCardEnabled()) return { ok: false };
  if (ip && isRateLimited(`assessment-completed:${ip}`, COMPLETED_LIMIT, WINDOW_MS)) {
    return { ok: false };
  }
  try {
    const { error } = await createServiceRoleClient().rpc("track_event", {
      p_event_name: "test_completed",
      p_anonymous_id: attemptId,
      p_properties: { source: "eneagrama_result" },
    });
    if (!error) return { ok: true };
    console.error("trackTestCompleted: falha", { code: error.code });
    return { ok: false };
  } catch (error) {
    console.error("trackTestCompleted: erro inesperado", {
      name: error instanceof Error ? error.name : "unknown",
    });
    return { ok: false };
  }
}
