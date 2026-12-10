import { describe, expect, test } from "vitest";
import { KNOWLEDGE_UPLOAD_MAX_BYTES, validateKnowledgeUpload } from "./upload-validation";

const MB = 1024 * 1024;

describe("validateKnowledgeUpload", () => {
  test.each([
    ["application/pdf", "pdf"],
    ["video/mp4", "video"],
    ["video/quicktime", "video"],
    ["image/png", "image"],
    ["image/jpeg", "image"],
    ["image/webp", "image"],
    ["text/plain", "text"],
    ["text/markdown", "text"],
  ])("aceita %s como %s", (mimeType, kind) => {
    expect(validateKnowledgeUpload({ mimeType, sizeBytes: 1024 })).toEqual({ ok: true, kind });
  });

  test("ignora caixa e parâmetros do mime", () => {
    expect(
      validateKnowledgeUpload({ mimeType: "Text/Plain; charset=UTF-8", sizeBytes: 10 }).ok,
    ).toBe(true);
  });

  test.each(["", "image/gif", "application/zip", "video/x-msvideo", "application/pdf2"])(
    "rejeita mime %j",
    (mimeType) => {
      expect(validateKnowledgeUpload({ mimeType, sizeBytes: 1024 }).ok).toBe(false);
    },
  );

  test.each(Object.entries(KNOWLEDGE_UPLOAD_MAX_BYTES))("limite de %s é inclusivo", (kind, max) => {
    const mimeType = {
      pdf: "application/pdf",
      video: "video/mp4",
      image: "image/png",
      text: "text/plain",
    }[kind]!;
    expect(validateKnowledgeUpload({ mimeType, sizeBytes: max }).ok).toBe(true);
    expect(validateKnowledgeUpload({ mimeType, sizeBytes: max + 1 }).ok).toBe(false);
  });

  test("vídeo aceita até 200 MB e imagem até 5 MB (limite da API da Anthropic)", () => {
    expect(KNOWLEDGE_UPLOAD_MAX_BYTES.video).toBe(200 * MB);
    expect(KNOWLEDGE_UPLOAD_MAX_BYTES.image).toBe(5 * MB);
  });

  test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("rejeita tamanho %s", (sizeBytes) => {
    expect(validateKnowledgeUpload({ mimeType: "application/pdf", sizeBytes }).ok).toBe(false);
  });
});
