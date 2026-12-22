import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { parseLegalDoc } from "./parse-legal-doc.ts";

const QUERY = "legal-doc";

/**
 * `import doc from "docs/legal/x.md?legal-doc"` devolve o documento já lido (`ParsedLegalDoc`),
 * sem as notas "Para o jurídico" nem o aviso de rascunho: nada disso entra em nenhum chunk público.
 * Sem imports com alias: o `vite.config.ts` carrega este arquivo.
 */
export function legalDocsPlugin(): Plugin {
  return {
    name: "legal-docs",
    enforce: "pre",
    load(id) {
      const [file, query] = id.split("?");
      if (query !== QUERY) return null;
      this.addWatchFile(file);
      return `export default ${JSON.stringify(parseLegalDoc(readFileSync(file, "utf8")))};`;
    },
  };
}
