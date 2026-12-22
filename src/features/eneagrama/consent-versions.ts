/**
 * Versão de cada texto de consentimento gravada no ledger (`consents.document_version`, até 40
 * caracteres). Troque a versão a cada mudança de redação do rótulo ou do documento.
 *
 * PROVISÓRIAS: os textos e as páginas `/termos` e `/privacidade` ainda não foram validados pelo
 * jurídico nem publicados. Nenhuma versão abaixo vale em produção; trocar pelas versões
 * aprovadas ANTES de ligar `VITE_ASSESSMENT_CARD_ENABLED` (plano 0a, decisão 11.7).
 */
export const CONSENT_VERSIONS = {
  terms: "provisorio-2026-12-22.v1",
  privacy: "provisorio-2026-12-22.v1",
  assessment_storage: "provisorio-2026-12-22.v1",
  ai_memory: "provisorio-2026-12-22.v1",
  marketing: "provisorio-2026-12-22.v1",
} as const;

export type ConsentType = keyof typeof CONSENT_VERSIONS;
