/**
 * Só constantes leves: as rotas importam este módulo para o `head`, então ele não pode puxar o texto
 * dos documentos. O texto vem de `load-legal-doc.ts`, carregado só na página.
 *
 * O jurídico ainda não aprovou os textos de `docs/legal/`. Enquanto `LEGAL_DOCS_APPROVED` for `false`,
 * as páginas mostram o aviso "Versão em revisão" e pedem `noindex`. Trocar para `true` só depois da
 * aprovação, junto com a linha de versão no topo de cada arquivo e `LEGAL_DOC_VERSIONS` (ver
 * `docs/legal/README.md`; um teste confere que a versão daqui é a do arquivo).
 */
export const LEGAL_DOCS_APPROVED = false;

export const LEGAL_PATHS = { terms: "/termos", privacy: "/privacidade" } as const;

export type LegalDocKey = keyof typeof LEGAL_PATHS;

/** Versão exibida em cada página; é a que o consentimento deve gravar quando os textos forem aprovados. */
export const LEGAL_DOC_VERSIONS: Record<LegalDocKey, string> = {
  terms: "2026-12-22",
  privacy: "2026-12-22",
};

export const LEGAL_LABELS: Record<LegalDocKey, string> = {
  terms: "Termos de Uso",
  privacy: "Política de Privacidade",
};

const DESCRIPTIONS: Record<LegalDocKey, string> = {
  terms:
    "Regras de uso do teste, do Guia de IA, do app de voz e dos Mapas do The Self Map. Autoconhecimento, não diagnóstico.",
  privacy:
    "Como o The Self Map trata seus dados: teste, chat, ligação de voz, Mapas, provedores, prazos e os seus direitos pela LGPD.",
};

export function legalHead(key: LegalDocKey, isApproved: boolean = LEGAL_DOCS_APPROVED) {
  const title = `${LEGAL_LABELS[key]} | The Self Map`;
  return {
    meta: [
      { title },
      { name: "description", content: DESCRIPTIONS[key] },
      { property: "og:title", content: title },
      { property: "og:description", content: DESCRIPTIONS[key] },
      ...(isApproved ? [] : [{ name: "robots", content: "noindex" }]),
    ],
  };
}
