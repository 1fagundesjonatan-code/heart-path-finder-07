import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { questions, scaleLetters } from "./enneagram";

describe("scaleLetters", () => {
  test("mapeia A a E exatamente para os valores 1 a 5", () => {
    expect(scaleLetters).toEqual({ 1: "A", 2: "B", 3: "C", 4: "D", 5: "E" });
  });
});

describe("áudios das afirmações", () => {
  const audioDir = join(process.cwd(), "public", "audio", "eneagrama");

  test("toda afirmação tem seu arquivo .m4a", () => {
    const missing = questions
      .filter((q) => !existsSync(join(audioDir, `${q.id}.m4a`)))
      .map((q) => q.id);
    expect(missing).toEqual([]);
  });

  test("não há arquivo de áudio sem afirmação correspondente", () => {
    const ids = new Set(questions.map((q) => `${q.id}.m4a`));
    const extra = readdirSync(audioDir).filter((file) => !ids.has(file));
    expect(extra).toEqual([]);
  });
});
