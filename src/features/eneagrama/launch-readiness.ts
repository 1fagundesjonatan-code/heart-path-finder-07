import { CONSENT_VERSIONS } from "./consent-versions";
import { isValidIpHashKey, MIN_IP_HASH_KEY_LENGTH } from "./ip-hash-key";
import { listRouteFiles } from "./route-files";
import { SUPPORT_CONTACT } from "./support-contact";

const PROVISIONAL_PREFIX = "provisorio";
/** Páginas para onde os links do cartão apontam (`pendingRoutes` em `features/landing/content.ts`). */
export const LEGAL_ROUTES = ["/termos", "/privacidade"] as const;

const PLACEHOLDER_PATTERN = /\[[^\]]*\]|a definir/i;

type ReadinessInput = {
  versions?: Record<string, string>;
  supportContact?: string;
  /** Valor de `ASSESSMENT_IP_HASH_KEY` (segredo do servidor). */
  ipHashKey?: string;
  /** Arquivos de `src/routes` (relativos, com `/`). Sem eles, nenhuma rota legal é considerada existente. */
  routeFiles?: readonly string[];
};

/**
 * Rotas legais sem arquivo em `src/routes`. Aceita `termos.tsx`, `termos.index.tsx` e
 * `termos/index.tsx` (TanStack file-based routing); layout sem caminho (`_x/termos`) não conta.
 */
export function missingLegalRoutes(routeFiles: readonly string[]): string[] {
  return LEGAL_ROUTES.filter((route) => {
    const name = route.slice(1);
    const pattern = new RegExp(`^${name}(\\.index\\.|/index\\.|\\.)(tsx|ts|jsx|js)$`);
    return !routeFiles.some((file) => pattern.test(file));
  });
}

/**
 * O que ainda impede ligar o cartão que grava o resultado (fase 0a): versões de consentimento
 * provisórias, contato de suporte em placeholder chave do HMAC do IP ausente e rotas /termos e /privacidade inexistentes. Lista vazia = pronto para lançar.
 * Sem imports com alias: o `vite.config.ts` carrega este arquivo no build.
 */
export function launchBlockers({
  versions = CONSENT_VERSIONS,
  supportContact = SUPPORT_CONTACT,
  ipHashKey,
  routeFiles = [],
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
  for (const route of missingLegalRoutes(routeFiles)) {
    blockers.push(`src/routes: falta a rota ${route} (os links do cartão apontam para ela)`);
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
    routeFiles: listRouteFiles(),
    ...input,
  });
  if (blockers.length === 0) return;
  throw new Error(
    `VITE_ASSESSMENT_CARD_ENABLED=true com pendências de lançamento:\n- ${blockers.join("\n- ")}\n` +
      "Troque pelas versões aprovadas e pelo contato real, ou desligue a variável.",
  );
}
