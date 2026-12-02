import { describe, expect, test } from "vitest";
import { findExtractor } from "./ingest-document.server";

describe("findExtractor", () => {
  test("cada tipo de fonte tem seu extrator e o estágio inicial certo", () => {
    expect(findExtractor("text")?.initialStage).toBe("extracting_text");
    expect(findExtractor("pdf")?.initialStage).toBe("downloading");
    expect(findExtractor("image")?.initialStage).toBe("downloading");
    expect(findExtractor("video")?.initialStage).toBe("downloading");
  });
  test("fonte desconhecida não tem extrator", () => {
    expect(findExtractor("url")).toBeUndefined();
  });
});
