import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import { beforeAll, describe, expect, it } from "vitest";
import { findForbiddenTerms } from "@/features/mapas/pdf/forbidden-terms";
import { partidaFileName } from "@/features/mapas/pdf/format";
import { ANA_FIXTURE } from "@/features/mapas/pdf/fixtures/ana";
import { BRUNO_FIXTURE } from "@/features/mapas/pdf/fixtures/bruno";
import { partidaDataSchema, type PartidaData } from "@/features/mapas/pdf/partida-data";
import { renderPartidaPdf } from "@/features/mapas/pdf/render";

const A3_WIDTH_PT = 841.89;
const A3_HEIGHT_PT = 1190.55;
const SIGNATURE = "The Self Map · Autoconhecimento como competência para viver";

const normalize = (text: string): string => text.replace(/\s+/g, " ");

type Rendered = { buffer: Buffer; pages: string[]; sizes: number[][]; elapsedMs: number };

async function renderAndRead(data: PartidaData): Promise<Rendered> {
  const started = performance.now();
  const buffer = await renderPartidaPdf(data);
  const elapsedMs = performance.now() - started;
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: false });
  const sizes = await Promise.all(
    Array.from(
      { length: pdf.numPages },
      async (_, i) => (await pdf.getPage(i + 1)).view as number[],
    ),
  );
  return { buffer, pages: text.map(normalize), sizes, elapsedMs };
}

/** `MAPAS_SPIKE_DIR` grava os PDFs gerados (spike P0) e imprime tempo e tamanho. */
function maybeWrite(data: PartidaData, rendered: Rendered): void {
  const dir = process.env.MAPAS_SPIKE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const target = join(dir, `mapa-de-partida-${data.name.toLowerCase()}-gerado.pdf`);
  writeFileSync(target, rendered.buffer);
  process.stdout.write(
    `spike: ${data.name} ${(rendered.elapsedMs / 1000).toFixed(2)} s, ${(rendered.buffer.length / 1024).toFixed(0)} KB, ${target}\n`,
  );
}

const PERSONAS = [
  { label: "Ana (feminino)", data: ANA_FIXTURE },
  { label: "Bruno (masculino)", data: BRUNO_FIXTURE },
] as const;

describe.each(PERSONAS)("Mapa de Partida: $label", ({ data }) => {
  let rendered: Rendered;

  beforeAll(async () => {
    rendered = await renderAndRead(data);
    maybeWrite(data, rendered);
  }, 60_000);

  it("tem 2 páginas em A3 retrato", () => {
    expect(rendered.pages).toHaveLength(2);
    for (const [x0, y0, x1, y1] of rendered.sizes) {
      expect(x1 - x0).toBeCloseTo(A3_WIDTH_PT, 0);
      expect(y1 - y0).toBeCloseTo(A3_HEIGHT_PT, 0);
    }
  });

  it("traz o título e a frase fixa na página 1", () => {
    expect(rendered.pages[0]).toContain(`${data.name}, o seu ponto de partida`);
    expect(rendered.pages[0]).toContain("Não é um veredito, é um ponto de partida");
    expect(rendered.pages[0]).toContain("você, hoje");
  });

  it("traz os blocos da página 2 e a prévia velada", () => {
    expect(rendered.pages[1]).toContain("Para onde você vai");
    expect(rendered.pages[1]).toContain("Observar");
    expect(rendered.pages[1]).toContain("Questionar");
    expect(rendered.pages[1]).toContain("Desenvolver");
    expect(rendered.pages[1]).toContain("Ele só existe se você caminhar.");
  });

  it("mostra só as opções de asa e subtipo, com interrogação", () => {
    expect(rendered.pages[1]).toContain("9w8 ou 9w1?");
    expect(rendered.pages[1]).toContain("Apetite, Participação ou Fusão?");
  });

  it("leva a assinatura nas duas páginas e a data de entrega no rodapé", () => {
    expect(rendered.pages[0]).toContain(SIGNATURE);
    expect(rendered.pages[1]).toContain(SIGNATURE);
    expect(rendered.pages[1]).toContain("Mapa de Partida entregue em");
  });

  it("não contém palavras proibidas", () => {
    expect(findForbiddenTerms(rendered.pages.join(" "))).toEqual([]);
  });

  it("gera um arquivo abaixo de 3 MB", () => {
    expect(rendered.buffer.length).toBeLessThan(3 * 1024 * 1024);
  });
});

describe("gênero no Mapa de Partida", () => {
  let ana: Rendered;
  let bruno: Rendered;

  beforeAll(async () => {
    [ana, bruno] = await Promise.all([renderAndRead(ANA_FIXTURE), renderAndRead(BRUNO_FIXTURE)]);
  }, 60_000);

  it("Ana (f) recebe os estados no feminino e nenhum no masculino", () => {
    const page = ana.pages[0];
    expect(page).toContain("Totalmente anestesiada");
    expect(page).toContain("Acomodada");
    expect(page).toContain("Presente, firme e serena");
    expect(page).not.toContain("anestesiado");
    expect(page).not.toContain("Acomodado");
  });

  it("Bruno (m) recebe os estados no masculino e nenhum no feminino", () => {
    const page = bruno.pages[0];
    expect(page).toContain("Totalmente anestesiado");
    expect(page).toContain("Acomodado");
    expect(page).toContain("Presente, firme e sereno");
    expect(page).not.toContain("anestesiada");
    expect(page).not.toContain("Acomodada");
  });

  it("o gênero muda o texto da página 1", () => {
    expect(ana.pages[0]).not.toBe(bruno.pages[0]);
  });
});

describe("nome do arquivo", () => {
  it("segue mapa-de-partida-[nome]-[aaaa-mm-dd].pdf", () => {
    expect(partidaFileName("Ana", "2026-06-15")).toBe("mapa-de-partida-ana-2026-06-15.pdf");
    expect(partidaFileName("Bruno", "2026-06-22")).toBe("mapa-de-partida-bruno-2026-06-22.pdf");
  });
});

describe("contrato dos dados", () => {
  it("recusa intensidade abaixo do piso 20", () => {
    const invalid = { ...ANA_FIXTURE, intensities: { ...ANA_FIXTURE.intensities, "8": 5 } };
    expect(partidaDataSchema.safeParse(invalid).success).toBe(false);
  });

  it("exige gênero", () => {
    const { gender: _gender, ...withoutGender } = ANA_FIXTURE;
    expect(partidaDataSchema.safeParse(withoutGender).success).toBe(false);
    expect(partidaDataSchema.safeParse({ ...ANA_FIXTURE, gender: "x" }).success).toBe(false);
  });
});
