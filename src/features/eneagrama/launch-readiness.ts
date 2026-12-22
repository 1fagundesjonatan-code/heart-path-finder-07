import { CONSENT_VERSIONS } from "./consent-versions";
import { isValidIpHashKey, MIN_IP_HASH_KEY_LENGTH } from "./ip-hash-key";
import { SUPPORT_CONTACT } from "./support-contact";

const PROVISIONAL_PREFIX = "provisorio";
const PLACEHOLDER_PATTERN = /\[[^\]]*\]|a definir/i;

type ReadinessInput = {
  versions?: Record<string, string>;
  supportContact?: string;
  /** Valor de `ASSESSMENT_IP_HASH_KEY` (segredo do servidor). */
  ipHashKey?: string;
};

/**
 * O que ainda impede ligar o cartão que grava o resultado (fase 0a): versões de consentimento
 * provisórias, contato de suporte em placeholder e chave do HMAC do IP ausente. Lista vazia = pronto para lançar.
 * Sem imports com alias: o `vite.config.ts` carrega este arquivo no build.
 */
export function launchBlockers({
  versions = CONSENT_VERSIONS,
  supportContact = SUPPORT_CONTACT,
  ipHashKey,
}: ReadinessInput = {}): string[] {
  const blockers = Object.entries(versions)
    .filter(([, version]) => version.trim().toLowerCase().startsWith(PROVISIONAL_PREFIX))
    .map(([type, version]) => `consent-versions.ts: "${type}" ainda é provisória (${version})`);
  if (PLACEHOLDER_PATTERN.test(supportContact)) {
    blockers.push(`support-contact.ts: SUPPORT_CONTACT ainda é placeholder (${supportContact})`);
  }
  if (!isValidIpHashKey(ipHashKey)) {
    blockers.push(
      `ASSESSMENT_IP_HASH_KEY ausente ou com menos de ${MIN_IP_HASH_KEY_LENGTH} caracteres (openssl rand -hex 32)`,
    );
  }
  return blockers;
}

/** Lança erro se o cartão está ligado (`VITE_ASSESSMENT_CARD_ENABLED=true`) com pendências. */
export function assertAssessmentCardReady(
  env: Record<string, string | undefined>,
  input: ReadinessInput = {},
): void {
  if (env.VITE_ASSESSMENT_CARD_ENABLED !== "true") return;
  const blockers = launchBlockers({
    ipHashKey: env.ASSESSMENT_IP_HASH_KEY,
    ...input,
  });
  if (blockers.length === 0) return;
  throw new Error(
    `VITE_ASSESSMENT_CARD_ENABLED=true com pendências de lançamento:\n- ${blockers.join("\n- ")}\n` +
      "Troque pelas versões aprovadas e pelo contato real, ou desligue a variável.",
  );
}
