import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { SIGNATURE } from "@/features/mapas/pdf/components/page-frame";
import { ANA_FIXTURE } from "@/features/mapas/pdf/fixtures/ana";
import { BRUNO_FIXTURE } from "@/features/mapas/pdf/fixtures/bruno";
import { worstCaseFixture } from "@/features/mapas/pdf/fixtures/worst-case";
import { partidaDataSchema, type PartidaData } from "@/features/mapas/pdf/partida-data";
import { renderPartidaPdf } from "@/features/mapas/pdf/render";
import { CONTENT_BOTTOM } from "@/features/mapas/pdf/theme";
import { GENDERS } from "@/features/mapas/reference/gender";
import { TYPE_NUMBERS } from "@/features/mapas/reference/schema";

/** Folga mínima, em pt, entre a linha de base do último texto e o limite do conteúdo. */
const MIN_BOTTOM_CLEARANCE = 16;
/** Distância do topo do bloco escuro até a linha de base do rótulo "Existe um segundo mapa" (padding de 18 + altura do rótulo). */
const VEIL_TOP_OFFSET = 26;
/** Folga mínima entre o fim do conteúdo da página 2 e o topo do bloco escuro. */
const MIN_VEIL_CLEARANCE = 8;

type TextItem = { str: string; y: number };

async function textItemsByPage(data: PartidaData): Promise<TextItem[][]> {
  const buffer = await renderPartidaPdf(data);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const pages: TextItem[][] = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const content = await (await pdf.getPage(i)).getTextContent();
    pages.push(
      content.items.flatMap((item) =>
        "str" in item && item.str.trim()
          ? [{ str: item.str.trim(), y: item.transform[5] as number }]
          : [],
      ),
    );
  }
  return pages;
}

const isFooter = (str: string): boolean =>
  str.includes(SIGNATURE) ||
  str.startsWith("Continua na página 2") ||
  str.startsWith("Mapa de Partida entregue em");

const lowest = (items: TextItem[]): TextItem =>
  items.reduce((acc, item) => (item.y < acc.y ? item : acc));

async function measure(
  data: PartidaData,
): Promise<{ pageCount: number; page1: number; page2: number }> {
  const pages = await textItemsByPage(data);
  const body1 = pages[0].filter((item) => !isFooter(item.str));
  const body2 = pages[1].filter((item) => !isFooter(item.str));
  const label = body2.find(
    (item) => item.str.replace(/\s/g, "").toLowerCase() === "existeumsegundomapa",
  );
  const phrase = body2.find((item) => item.str.startsWith("A virtude não se conquista"));
  if (!label || !phrase) throw new Error("Âncoras da página 2 não encontradas no texto extraído");
  const veilTop = label.y + VEIL_TOP_OFFSET;
  return {
    pageCount: pages.length,
    page1: lowest(body1).y - CONTENT_BOTTOM,
    page2: phrase.y - veilTop,
  };
}

describe("pior caso de layout (sem estouro nas duas páginas)", () => {
  it("o fixture do pior caso respeita o schema", () => {
    expect(partidaDataSchema.safeParse(worstCaseFixture(9, "f")).success).toBe(true);
  });

  describe.each(GENDERS)("gênero %s", (gender) => {
    it.each(TYPE_NUMBERS)(
      "tipo %i: texto mais baixo da página 1 fica acima do rodapé e a página 2 não encosta no bloco escuro",
      async (type) => {
        const result = await measure(worstCaseFixture(type, gender));
        expect(result.pageCount).toBe(2);
        expect(result.page1, `p1 tipo ${type}`).toBeGreaterThanOrEqual(MIN_BOTTOM_CLEARANCE);
        expect(result.page2, `p2 tipo ${type}`).toBeGreaterThanOrEqual(MIN_VEIL_CLEARANCE);
      },
      30_000,
    );
  });

  it("Ana e Bruno também têm folga real", async () => {
    for (const data of [ANA_FIXTURE, BRUNO_FIXTURE]) {
      const result = await measure(data);
      expect(result.page1).toBeGreaterThanOrEqual(MIN_BOTTOM_CLEARANCE);
      expect(result.page2).toBeGreaterThanOrEqual(MIN_VEIL_CLEARANCE);
    }
  });
});
