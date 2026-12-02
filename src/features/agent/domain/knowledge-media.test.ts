import { describe, expect, test } from "vitest";
import { emptyExtractionMessage, INGEST_MESSAGES } from "./knowledge-ingest";
import {
  assembleTranscript,
  audioPartName,
  formatTimestamp,
  resolveImageMediaType,
  sortAudioParts,
} from "./knowledge-media";
import { describeUploadError, storageTarget } from "./upload-validation";

describe("formatTimestamp", () => {
  test("formata minutos e horas", () => {
    expect(formatTimestamp(0)).toBe("00:00");
    expect(formatTimestamp(600)).toBe("10:00");
    expect(formatTimestamp(3725)).toBe("1:02:05");
  });
  test("negativo vira zero", () => {
    expect(formatTimestamp(-5)).toBe("00:00");
  });
});

describe("assembleTranscript", () => {
  test("uma parte devolve o texto puro, sem marca de tempo", () => {
    expect(assembleTranscript(["  olá mundo \n"])).toBe("olá mundo");
  });
  test("várias partes recebem a marca de início de cada uma", () => {
    expect(assembleTranscript(["primeira", "segunda", "terceira"], 600)).toBe(
      "[00:00]\nprimeira\n\n[10:00]\nsegunda\n\n[20:00]\nterceira",
    );
  });
  test("parte vazia some mas mantém o tempo das seguintes", () => {
    expect(assembleTranscript(["a", "  ", "c"], 600)).toBe("[00:00]\na\n\n[20:00]\nc");
  });
  test("sem partes devolve vazio", () => {
    expect(assembleTranscript([])).toBe("");
    expect(assembleTranscript(["   "])).toBe("");
  });
});

describe("partes de áudio", () => {
  test("nome com três dígitos ordena lexicograficamente", () => {
    expect(audioPartName(0)).toBe("part-000.mp3");
    expect(audioPartName(12)).toBe("part-012.mp3");
  });
  test("ignora arquivos que não são parte e ordena", () => {
    expect(
      sortAudioParts(["part-002.mp3", "input", "part-000.mp3", "part-001.mp3", "x.wav"]),
    ).toEqual(["part-000.mp3", "part-001.mp3", "part-002.mp3"]);
  });
});

describe("resolveImageMediaType", () => {
  test("usa o tipo declarado quando suportado", () => {
    expect(resolveImageMediaType("image/png; charset=x", "a/b.bin")).toBe("image/png");
  });
  test("cai para a extensão quando o tipo é genérico", () => {
    expect(resolveImageMediaType("application/octet-stream", "a/b.JPG")).toBe("image/jpeg");
    expect(resolveImageMediaType("", "a/b.webp")).toBe("image/webp");
  });
  test("desconhecido devolve null", () => {
    expect(resolveImageMediaType("image/gif", "a/b.gif")).toBeNull();
    expect(resolveImageMediaType(undefined, "sem-extensao")).toBeNull();
  });
});

describe("emptyExtractionMessage", () => {
  test("escolhe a mensagem pela fonte", () => {
    expect(emptyExtractionMessage("pdf")).toBe(INGEST_MESSAGES.scannedPdf);
    expect(emptyExtractionMessage("video")).toBe(INGEST_MESSAGES.noSpeech);
    expect(emptyExtractionMessage("image")).toBe(INGEST_MESSAGES.noImageContent);
    expect(emptyExtractionMessage("text")).toBe(INGEST_MESSAGES.emptyText);
  });
});

describe("describeUploadError", () => {
  test("arquivo acima do limite do Storage tem mensagem própria", () => {
    expect(describeUploadError({ statusCode: "413", message: "x" })).toContain("tamanho máximo");
    expect(
      describeUploadError({ message: "The object exceeded the maximum allowed size" }),
    ).toContain("tamanho máximo");
  });
  test("outros erros ficam genéricos", () => {
    expect(describeUploadError({ message: "network" })).toBe(
      "Não foi possível enviar o arquivo. Tente de novo.",
    );
  });
});

describe("storageTarget", () => {
  test("mapeia tipo para extensão e normaliza", () => {
    expect(storageTarget("Video/QuickTime; x=1")).toEqual({
      mime: "video/quicktime",
      extension: "mov",
    });
    expect(storageTarget("image/jpeg")?.extension).toBe("jpg");
    expect(storageTarget("text/plain")).toBeNull();
  });
});
