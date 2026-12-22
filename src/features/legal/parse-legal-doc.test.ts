import { describe, expect, it } from "vitest";
import { parseLegalDoc, slugify, stripInlineMarkdown } from "./parse-legal-doc";

const draft = `# Termos de Teste

**Rascunho, versão 2026-12-22, pendente de revisão jurídica**

> Este é um rascunho. Os trechos em \`[COLCHETES]\` são lacunas.
> Segunda linha do aviso.

## 1. Aceite

Texto do aceite com **[RAZÃO SOCIAL]**.

> **Para o jurídico:** nota de trabalho.
> Continua na linha seguinte.

### Em crise, peça ajuda agora

> **CVV: 188.**
> Ligue agora.

## 2. Fim
`;

describe("parseLegalDoc", () => {
  it("lê título e versão da linha de rascunho", () => {
    const doc = parseLegalDoc(draft);
    expect(doc.title).toBe("Termos de Teste");
    expect(doc.version).toBe("2026-12-22");
  });

  it("lê a versão aprovada no formato '**Versão AAAA-MM-DD**' e com sufixo .vN", () => {
    expect(parseLegalDoc("# T\n\n**Versão 2026-12-30**\n\n## A\n").version).toBe("2026-12-30");
    expect(parseLegalDoc("# T\n\n**Versão 2026-12-30.v2**\n\n## A\n").version).toBe(
      "2026-12-30.v2",
    );
  });

  it("remove título, linha de versão, aviso de rascunho e notas para o jurídico", () => {
    const { body } = parseLegalDoc(draft);
    expect(body).not.toMatch(/Termos de Teste|Rascunho, versão|Este é um rascunho/);
    expect(body).not.toMatch(/Para o jurídico|Segunda linha|nota de trabalho|Continua na linha/);
  });

  it("mantém o texto legal, os placeholders e o bloco de crise", () => {
    const { body } = parseLegalDoc(draft);
    expect(body).toContain("**[RAZÃO SOCIAL]**");
    expect(body).toContain("> **CVV: 188.**\n> Ligue agora.");
  });

  it("lista só as seções de nível 2, com id estável", () => {
    expect(parseLegalDoc(draft).sections).toEqual([
      { id: "1-aceite", title: "1. Aceite" },
      { id: "2-fim", title: "2. Fim" },
    ]);
  });

  it("aceita quebras de linha do Windows", () => {
    expect(parseLegalDoc(draft.replace(/\n/g, "\r\n")).version).toBe("2026-12-22");
  });

  it("falha alto sem título", () => {
    expect(() => parseLegalDoc("**Versão 2026-12-22**\n\n## A")).toThrow(/título/);
  });

  it("falha alto sem versão, inclusive com data fora da linha em negrito", () => {
    expect(() => parseLegalDoc("# T\n\n## A\n")).toThrow(/versão/);
    expect(() => parseLegalDoc("# T\n\nversão 2026-12-22 sem negrito\n")).toThrow(/versão/);
  });
});

describe("slugify", () => {
  it("tira acentos, pontuação e espaços", () => {
    expect(slugify("7. Uso das inteligências artificiais e seus limites")).toBe(
      "7-uso-das-inteligencias-artificiais-e-seus-limites",
    );
    expect(slugify("Em crise, peça ajuda agora")).toBe("em-crise-peca-ajuda-agora");
  });

  it("devolve vazio para texto sem letras ou números", () => {
    expect(slugify(" -- ")).toBe("");
  });
});

describe("stripInlineMarkdown", () => {
  it("remove negrito, código e links", () => {
    expect(stripInlineMarkdown("**A** `b` [c](https://x.test)")).toBe("A b c");
  });
});
