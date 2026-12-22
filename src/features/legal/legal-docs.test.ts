import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  LEGAL_DOC_VERSIONS,
  LEGAL_DOCS_APPROVED,
  LEGAL_PATHS,
  legalHead,
  type LegalDocKey,
} from "./legal-docs";
import { loadLegalDoc } from "./load-legal-doc";
import type { ParsedLegalDoc } from "./parse-legal-doc";

const keys = Object.keys(LEGAL_PATHS) as LegalDocKey[];
const LEGAL_DOCS = {} as Record<LegalDocKey, ParsedLegalDoc>;

beforeAll(async () => {
  for (const key of keys) LEGAL_DOCS[key] = await loadLegalDoc(key);
});

describe("documentos legais publicados", () => {
  it("ficam em revisão até o dono trocar a constante", () => {
    expect(LEGAL_DOCS_APPROVED).toBe(false);
  });

  it.each(keys)("%s: versão válida e igual à constante usada pelo consentimento", (key) => {
    expect(LEGAL_DOCS[key].version).toMatch(/^\d{4}-\d{2}-\d{2}(\.v\d+)?$/);
    expect(LEGAL_DOC_VERSIONS[key]).toBe(LEGAL_DOCS[key].version);
  });

  it.each(keys)("%s: sem notas de trabalho, sem README e sem vocabulário vetado", (key) => {
    const { body } = LEGAL_DOCS[key];
    expect(body).not.toMatch(/Para o jurídico|README|docs\/legal|Este é um rascunho/);
    expect(body).not.toMatch(/\b(ferida|mito)\b/i);
  });

  it.each(keys)("%s: índice com ids únicos e não vazios", (key) => {
    const ids = LEGAL_DOCS[key].sections.map((section) => section.id);
    expect(ids.length).toBeGreaterThan(5);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(keys)("%s: dados da empresa do dono; encarregado segue em placeholder", (key) => {
    const { body } = LEGAL_DOCS[key];
    expect(body).toContain("JFM3 Participações Ltda.");
    expect(body).toContain("48.968.942/0001-94");
    expect(body).toContain("Florianópolis/SC");
    expect(body).toContain("https://wa.me/5548991502150");
    expect(body).toContain("[E-MAIL DO ENCARREGADO/DPO]");
    expect(body).not.toMatch(/\[(RAZÃO SOCIAL|CNPJ|ENDEREÇO|CIDADE\/UF|E-MAIL DE SUPORTE)\]/);
  });
});

describe("conteúdo obrigatório da versão 2026-12-22", () => {
  it("Política cita os processadores, a retenção, o limite e o protocolo de crise", () => {
    const { body } = LEGAL_DOCS.privacy;
    for (const term of [
      "ElevenLabs",
      "Anthropic",
      "OpenAI",
      "Render",
      "Supabase",
      "Vercel",
      "Ligar sem gravar",
      "180 dias",
      "30 minutos",
      "90 dias",
      "WhatsApp",
      "Mapa de Partida",
      "Mapa da Travessia",
      "CVV",
      "188",
      "192",
      "ponto de partida",
    ]) {
      expect(body).toContain(term);
    }
  });

  it("Termos cobrem o app de voz, a verificação do telefone, os Mapas e o princípio", () => {
    const { body } = LEGAL_DOCS.terms;
    for (const term of [
      "Guia The Self Map",
      "30 minutos",
      "Ligar sem gravar",
      "código de 6 dígitos",
      "90 dias",
      "Mapa de Partida",
      "Mapa da Travessia",
      "ponto de partida",
      "não é diagnóstico",
      "188",
      "192",
    ]) {
      expect(body.toLowerCase()).toContain(term.toLowerCase());
    }
  });
});

describe("legalHead", () => {
  it("pede noindex enquanto o texto não foi aprovado", () => {
    const meta = legalHead("terms", false).meta;
    expect(meta).toContainEqual({ name: "robots", content: "noindex" });
  });

  it("libera a indexação depois da aprovação", () => {
    const meta = legalHead("privacy", true).meta;
    expect(meta.some((entry) => "name" in entry && entry.name === "robots")).toBe(false);
  });

  it("título e descrição por página", () => {
    expect(legalHead("terms").meta[0]).toEqual({ title: "Termos de Uso | The Self Map" });
    expect(legalHead("privacy").meta[0]).toEqual({
      title: "Política de Privacidade | The Self Map",
    });
  });
});

describe("rotas do site", () => {
  // Mesmo critério do guard de lançamento do cartão (PR #21): termos.tsx, termos.index.tsx ou termos/index.tsx.
  const routeFiles = readdirSync(fileURLToPath(new URL("../../routes", import.meta.url)), {
    recursive: true,
    encoding: "utf8",
  }).map((file) => file.replaceAll("\\", "/"));

  it.each(keys)("%s: arquivo de rota na raiz de src/routes", (key) => {
    const name = LEGAL_PATHS[key].slice(1);
    const pattern = new RegExp(`^${name}(\\.index\\.|/index\\.|\\.)(tsx|ts|jsx|js)$`);
    expect(routeFiles.some((file) => pattern.test(file))).toBe(true);
  });
});

describe("marcadores de pendência", () => {
  it("a Política marca como pendente o que ainda não está em produção", () => {
    const { body } = LEGAL_DOCS.privacy;
    for (const topic of [
      "rotina que apaga",
      "verificação por código",
      "sessão de 90 dias",
      "Mapas em PDF",
      "revisão humana",
    ]) {
      expect(body).toMatch(new RegExp(`\\[PENDENTE: [^\\]]*${topic}`));
    }
  });

  it("os Termos marcam verificação, sessão, Mapas e revisão humana", () => {
    const { body } = LEGAL_DOCS.terms;
    for (const topic of [
      "verificação por código",
      "sessão de 90 dias",
      "Mapas em PDF",
      "revisão humana",
    ]) {
      expect(body).toMatch(new RegExp(`\\[PENDENTE: [^\\]]*${topic}`));
    }
  });
});

describe("nada de trabalho nos arquivos publicados", () => {
  const output = join(fileURLToPath(new URL("../../..", import.meta.url)), ".vercel/output");
  const forbidden = /Para o jur[íi]dico|Este é um rascunho/;

  function listFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? listFiles(join(dir, entry.name)) : [join(dir, entry.name)],
    );
  }

  it("o carregador entrega o texto sem as notas (independe do build)", () => {
    for (const key of keys) expect(JSON.stringify(LEGAL_DOCS[key])).not.toMatch(forbidden);
  });

  // Roda depois de `pnpm build`; sem o diretório, não há o que verificar (o CI roda o build antes do teste local).
  it.skipIf(!existsSync(output))(".vercel/output não contém notas do jurídico", () => {
    const hits = listFiles(output)
      .filter((file) => /\.(js|mjs|css|html|json|md)$/.test(file) && statSync(file).size < 5e6)
      .filter((file) => forbidden.test(readFileSync(file, "utf8")));
    expect(hits).toEqual([]);
  });
});
