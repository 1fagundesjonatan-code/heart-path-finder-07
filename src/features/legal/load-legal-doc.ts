import type { LegalDocKey } from "./legal-docs";
import type { ParsedLegalDoc } from "./parse-legal-doc";

const loaders: Record<LegalDocKey, () => Promise<{ default: ParsedLegalDoc }>> = {
  terms: () => import("../../../docs/legal/termos-de-uso.md?legal-doc"),
  privacy: () => import("../../../docs/legal/politica-de-privacidade.md?legal-doc"),
};

export async function loadLegalDoc(key: LegalDocKey): Promise<ParsedLegalDoc> {
  return (await loaders[key]()).default;
}
