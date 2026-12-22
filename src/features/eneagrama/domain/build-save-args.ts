import { questions as defaultQuestions, type Question } from "@/data/enneagram";
import { isValidBrMobile, normalizeBrPhone } from "@/lib/phone";
import { compactUtm } from "@/lib/utm";
import { CONSENT_VERSIONS } from "../consent-versions";
import type { SaveResultInput } from "../schemas";
import { computeScores, INSTRUMENT_VERSION, TYPE_NUMBERS } from "./scoring";

type Consent = { consent_type: string; document_version: string; granted: boolean };

export type SaveEnneagramResultArgs = {
  p_attempt_ref: string;
  p_email: string;
  p_full_name: string;
  p_phone: string;
  p_answers: Array<[number, number]>;
  p_scores: Record<string, number>;
  p_primary_type: string;
  p_scoring_version: string;
  p_utm: Record<string, string>;
  p_consents: Consent[];
  p_properties: { source: string };
  /** HMAC do IP (64 hex minúsculos). Omitido sem IP: o tipo gerado não aceita null. */
  p_ip_hash?: string;
};

/**
 * Monta os argumentos da RPC `save_enneagram_result` (contrato: plano 0a, seção 5.3.1).
 * As notas e o tipo principal são RECALCULADOS aqui a partir das respostas; o cliente nunca
 * manda nota. Sem arredondar: o banco confere o tipo principal contra as notas gravadas, e
 * arredondar poderia criar um empate que o `computeScores` não vê.
 *
 * O cartão da 0a não tem a caixa `whatsapp_messages` (nada é enviado por WhatsApp ainda), então
 * ela não entra no ledger: gravar `granted = false` registraria uma recusa que nunca foi pedida.
 */
export function buildSaveResultArgs(
  input: SaveResultInput,
  items: readonly Question[] = defaultQuestions,
  ipHash: string | null = null,
): SaveEnneagramResultArgs {
  const phone = isValidBrMobile(input.phone) ? normalizeBrPhone(input.phone) : null;
  if (!phone) throw new Error("invalid_phone");

  const ranking = computeScores(input.answers, items);
  const scores = Object.fromEntries(
    TYPE_NUMBERS.map((type) => [String(type), ranking.find((r) => r.type === type)?.score ?? 0]),
  );
  const primary = ranking[0];
  if (!primary) throw new Error("empty_ranking");

  const orderedItems = [...items].sort((a, b) => a.order - b.order);
  const answers = orderedItems.map((q): [number, number] => {
    const value = input.answers[q.id];
    if (value === undefined) throw new Error("missing_answer");
    return [q.id, value];
  });

  const consent = (type: keyof typeof CONSENT_VERSIONS, granted: boolean): Consent => ({
    consent_type: type,
    document_version: CONSENT_VERSIONS[type],
    granted,
  });

  return {
    p_attempt_ref: input.attemptId,
    p_email: input.email,
    p_full_name: input.fullName,
    p_phone: phone,
    p_answers: answers,
    p_scores: scores,
    p_primary_type: String(primary.type),
    p_scoring_version: INSTRUMENT_VERSION,
    p_utm: compactUtm(input.utm),
    p_consents: [
      consent("terms", input.consents.terms),
      consent("privacy", input.consents.terms),
      consent("assessment_storage", input.consents.assessmentStorage),
      consent("ai_memory", input.consents.aiMemory),
      consent("marketing", input.consents.marketing),
    ],
    p_properties: { source: "eneagrama_result" },
    ...(ipHash ? { p_ip_hash: ipHash } : {}),
  };
}
