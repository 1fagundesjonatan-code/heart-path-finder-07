import { describe, expect, test } from "vitest";
import {
  checkKnowledgeFile,
  formatBytes,
  hasPendingWork,
  stageLabel,
  titleFromFileName,
  type KnowledgeDocument,
} from "./knowledge-display";

const doc = (status: KnowledgeDocument["status"]): KnowledgeDocument => ({
  id: status,
  title: "t",
  sourceType: "pdf",
  status,
  stage: null,
  errorMessage: null,
  enabled: true,
  sizeBytes: 1,
  charCount: null,
  chunkCount: null,
  createdAt: "2026-12-02T00:00:00Z",
});

describe("hasPendingWork", () => {
  test("false para lista vazia ou indefinida", () => {
    expect(hasPendingWork(undefined)).toBe(false);
    expect(hasPendingWork([])).toBe(false);
  });
  test("true com pending ou processing", () => {
    expect(hasPendingWork([doc("ready"), doc("pending")])).toBe(true);
    expect(hasPendingWork([doc("processing")])).toBe(true);
  });
  test("false com apenas ready e failed", () => {
    expect(hasPendingWork([doc("ready"), doc("failed")])).toBe(false);
  });
});

describe("formatBytes", () => {
  test("formata faixas e valores inválidos", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5 MB");
    expect(formatBytes(null)).toBe("-");
    expect(formatBytes(-1)).toBe("-");
  });
});

describe("titleFromFileName", () => {
  test("remove extensão e normaliza separadores", () => {
    expect(titleFromFileName("guia_do-eneagrama  v2.pdf")).toBe("guia do eneagrama v2");
  });
  test("mantém nome sem extensão e limita o tamanho", () => {
    expect(titleFromFileName("abc")).toBe("abc");
    expect(titleFromFileName(`${"a".repeat(300)}.pdf`)).toHaveLength(150);
  });
});

describe("checkKnowledgeFile", () => {
  test("aceita PDF dentro do limite", () => {
    expect(checkKnowledgeFile({ mimeType: "application/pdf", sizeBytes: 1000 })).toEqual({
      ok: true,
    });
  });
  test("aceita vídeo e imagem dentro do limite", () => {
    expect(checkKnowledgeFile({ mimeType: "video/quicktime", sizeBytes: 1000 }).ok).toBe(true);
    expect(checkKnowledgeFile({ mimeType: "image/png", sizeBytes: 1000 }).ok).toBe(true);
    expect(checkKnowledgeFile({ mimeType: "image/png", sizeBytes: 11 * 1024 * 1024 }).ok).toBe(
      false,
    );
  });
  test("rejeita texto, tipo desconhecido, vazio e grande demais", () => {
    expect(checkKnowledgeFile({ mimeType: "text/plain", sizeBytes: 10 }).ok).toBe(false);
    expect(checkKnowledgeFile({ mimeType: "application/zip", sizeBytes: 10 }).ok).toBe(false);
    expect(checkKnowledgeFile({ mimeType: "application/pdf", sizeBytes: 0 }).ok).toBe(false);
    expect(
      checkKnowledgeFile({ mimeType: "application/pdf", sizeBytes: 26 * 1024 * 1024 }).ok,
    ).toBe(false);
  });
});

describe("stageLabel", () => {
  test("null sem estágio", () => {
    expect(stageLabel(null)).toBeNull();
    expect(stageLabel("embedding")).toBe("Indexando para busca");
  });
});
