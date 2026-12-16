import type { UIMessageChunk } from "ai";
import { describe, expect, test } from "vitest";
import { isRefusal, REFUSAL_MESSAGE, surfaceRefusalAsError } from "./refusal";

async function collect(chunks: UIMessageChunk[]): Promise<UIMessageChunk[]> {
  const source = new ReadableStream<UIMessageChunk>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  const out: UIMessageChunk[] = [];
  const reader = surfaceRefusalAsError(source).getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) out.push(next.value);
  return out;
}

describe("isRefusal", () => {
  test("só content-filter é recusa", () => {
    expect(isRefusal("content-filter")).toBe(true);
    for (const reason of ["stop", "length", "tool-calls", "error", "other"] as const) {
      expect(isRefusal(reason)).toBe(false);
    }
    expect(isRefusal(undefined)).toBe(false);
  });
});

describe("surfaceRefusalAsError", () => {
  test("injeta o chunk de erro antes do finish quando houve recusa", async () => {
    const out = await collect([
      { type: "start" },
      { type: "finish", finishReason: "content-filter" },
    ]);
    expect(out).toEqual([
      { type: "start" },
      { type: "error", errorText: REFUSAL_MESSAGE },
      { type: "finish", finishReason: "content-filter" },
    ]);
  });

  test("não mexe numa resposta normal", async () => {
    const chunks: UIMessageChunk[] = [{ type: "start" }, { type: "finish", finishReason: "stop" }];
    expect(await collect(chunks)).toEqual(chunks);
  });

  test("finish sem motivo passa intacto", async () => {
    const chunks: UIMessageChunk[] = [{ type: "finish" }];
    expect(await collect(chunks)).toEqual(chunks);
  });
});
