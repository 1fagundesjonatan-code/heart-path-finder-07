import { renderToBuffer } from "@react-pdf/renderer";
import { registerPdfFonts } from "@/features/mapas/pdf/fonts";
import { partidaDataSchema, type PartidaData } from "@/features/mapas/pdf/partida-data";
import { PartidaDocument } from "@/features/mapas/pdf/partida/document";

/** Valida os dados na fronteira e renderiza o Mapa de Partida (A3, 2 páginas) no servidor. */
export async function renderPartidaPdf(input: PartidaData): Promise<Buffer> {
  const data = partidaDataSchema.parse(input);
  registerPdfFonts();
  return renderToBuffer(PartidaDocument({ data }));
}
