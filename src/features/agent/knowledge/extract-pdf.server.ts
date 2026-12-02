import { extractText, getDocumentProxy } from "unpdf";
import { IngestError, INGEST_MESSAGES, MAX_PDF_PAGES } from "../domain/knowledge-ingest";

/** Extrai o texto selecionável de um PDF. Escaneado (sem texto) volta vazio: o OCR fica para a Onda 3. */
export async function extractPdfText(data: Uint8Array): Promise<string> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    pdf = await getDocumentProxy(data);
  } catch (error) {
    console.error("extractPdfText: PDF ilegível", {
      name: error instanceof Error ? error.name : "unknown",
    });
    throw new IngestError(INGEST_MESSAGES.unreadablePdf);
  }
  try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new IngestError(INGEST_MESSAGES.tooManyPages);
    const { text } = await extractText(pdf, { mergePages: true });
    return text;
  } catch (error) {
    if (error instanceof IngestError) throw error;
    console.error("extractPdfText: falha ao extrair texto", {
      name: error instanceof Error ? error.name : "unknown",
    });
    throw new IngestError(INGEST_MESSAGES.unreadablePdf);
  }
}
