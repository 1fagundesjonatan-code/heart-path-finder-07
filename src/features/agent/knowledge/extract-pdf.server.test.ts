import { describe, expect, test } from "vitest";
import { IngestError, INGEST_MESSAGES } from "../domain/knowledge-ingest";
import { extractPdfText } from "./extract-pdf.server";

/** PDF mínimo de uma página; o xref é reconstruído pelo leitor. */
function buildPdf(text: string): Uint8Array {
  const stream = text ? `BT /F1 18 Tf 20 100 Td (${text}) Tj ET` : "";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const body = objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join("");
  return new TextEncoder().encode(
    `%PDF-1.4\n${body}trailer\n<< /Root 1 0 R /Size ${objects.length + 1} >>\n%%EOF`,
  );
}

describe("extractPdfText", () => {
  test("extrai o texto selecionável", async () => {
    const text = await extractPdfText(buildPdf("Eneagrama do The Self Map"));
    expect(text).toContain("Eneagrama do The Self Map");
  });

  test("PDF sem texto devolve vazio (escaneado)", async () => {
    expect((await extractPdfText(buildPdf(""))).trim()).toBe("");
  });

  test("bytes que não são PDF viram IngestError legível", async () => {
    await expect(extractPdfText(new TextEncoder().encode("não sou pdf"))).rejects.toMatchObject({
      name: "IngestError",
      message: INGEST_MESSAGES.unreadablePdf,
    });
    await expect(extractPdfText(new Uint8Array([1, 2, 3]))).rejects.toBeInstanceOf(IngestError);
  });
});
