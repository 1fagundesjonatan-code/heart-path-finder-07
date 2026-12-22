import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";
import { LegalDocument } from "./components/legal-document";
import { LEGAL_PATHS, type LegalDocKey } from "./legal-docs";
import { loadLegalDoc } from "./load-legal-doc";
import { parseLegalDoc, type ParsedLegalDoc } from "./parse-legal-doc";

const keys = Object.keys(LEGAL_PATHS) as LegalDocKey[];
const LEGAL_DOCS = {} as Record<LegalDocKey, ParsedLegalDoc>;

beforeAll(async () => {
  for (const key of keys) LEGAL_DOCS[key] = await loadLegalDoc(key);
});

function render(key: LegalDocKey, isApproved: boolean): string {
  return renderToStaticMarkup(createElement(LegalDocument, { doc: LEGAL_DOCS[key], isApproved }));
}

describe("LegalDocument", () => {
  it.each(keys)("%s: um h1, a versão e o aviso de revisão enquanto não aprovado", (key) => {
    const html = render(key, false);
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain(`Versão ${LEGAL_DOCS[key].version}`);
    expect(html).toContain("Versão em revisão");
  });

  it.each(keys)("%s: sem aviso depois de aprovado, mas com a versão", (key) => {
    const html = render(key, true);
    expect(html).not.toContain("Versão em revisão");
    expect(html).toContain(`Versão ${LEGAL_DOCS[key].version}`);
  });

  it.each(keys)("%s: cada item do índice aponta para um heading com o mesmo id", (key) => {
    const html = render(key, false);
    for (const { id } of LEGAL_DOCS[key].sections) {
      expect(html).toContain(`href="#${id}"`);
      expect(html).toContain(`<h2 id="${id}"`);
    }
  });

  it.each(keys)("%s: índice acessível (mobile em details, desktop em nav)", (key) => {
    const html = render(key, false);
    expect(html).toContain("<details");
    expect(html.match(/<nav aria-label="Índice"/g)).toHaveLength(2);
  });

  it("mostra a empresa e os placeholders restantes como estão", () => {
    const html = render("privacy", false);
    expect(html).toContain("JFM3 Participações Ltda.");
    expect(html).toContain("[E-MAIL DO ENCARREGADO/DPO]");
  });

  it("tabelas viram cartões no celular, com o nome da coluna em cada célula", () => {
    const html = render("privacy", false);
    expect(html).toContain('scope="col"');
    expect(html).toContain("md:hidden");
    expect(html).toMatch(/block text-xs[^>]*>Operador<\/span>/);
  });

  it("links externos abrem em nova aba com rel seguro e aviso para leitor de tela", () => {
    const doc = parseLegalDoc(
      "# T\n\n**Versão 2026-12-22**\n\n## A\n\nVeja [site](https://example.org).",
    );
    const html = renderToStaticMarkup(createElement(LegalDocument, { doc, isApproved: true }));
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("abre em nova aba");
  });

  it("bloco de crise vira nota destacada", () => {
    const html = render("privacy", false);
    expect(html).toContain('<blockquote role="note"');
  });

  it.each(keys)("%s: ids de h2 e h3 únicos", (key) => {
    const ids = [...render(key, false).matchAll(/<h[23] id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThan(5);
    expect(new Set(ids).size).toBe(ids.length);
  });

  describe("conteúdo hostil no markdown", () => {
    const hostile = [
      "# T",
      "",
      "**Versão 2026-12-22**",
      "",
      "## A",
      "",
      "<script>alert(1)</script>",
      "",
      "<img src=x onerror=alert(1)>",
      "",
      "[clique](javascript:alert(1)) e [outro](JaVaScRiPt:alert(2)) e [data](data:text/html;base64,AAAA)",
      "",
      "| a | b |",
      "|---|---|",
      "| <b onclick=alert(1)>x</b> | y |",
    ].join("\n");
    const html = renderToStaticMarkup(
      createElement(LegalDocument, { doc: parseLegalDoc(hostile), isApproved: true }),
    );

    it("não gera elementos script nem img", () => {
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toMatch(/<img/i);
    });

    it("não deixa atributos de evento virarem HTML ativo", () => {
      expect(html).not.toMatch(/<[^>]+\sonerror=/i);
      expect(html).not.toMatch(/<[^>]+\sonclick=/i);
      expect(html).toContain("&lt;script&gt;");
    });

    it("neutraliza links javascript: e data:", () => {
      expect(html).not.toMatch(/href="\s*(javascript|data):/i);
    });
  });
});
