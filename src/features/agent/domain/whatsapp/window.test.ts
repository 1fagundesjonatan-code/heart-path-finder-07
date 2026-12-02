import { describe, expect, test } from "vitest";
import { isWithinServiceWindow } from "./window";

const now = new Date("2026-12-02T12:00:00.000Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const HOUR = 3_600_000;

describe("isWithinServiceWindow", () => {
  test("23h59 dentro", () => {
    expect(isWithinServiceWindow(ago(24 * HOUR - 60_000), now)).toBe(true);
  });

  test("exatamente 24 h fora", () => {
    expect(isWithinServiceWindow(ago(24 * HOUR), now)).toBe(false);
  });

  test("nulo, indefinido e data inválida fora", () => {
    expect(isWithinServiceWindow(null, now)).toBe(false);
    expect(isWithinServiceWindow(undefined, now)).toBe(false);
    expect(isWithinServiceWindow("lixo", now)).toBe(false);
  });

  test("aceita string ISO e usa o relógio injetado", () => {
    expect(isWithinServiceWindow("2026-12-02T11:00:00.000Z", now)).toBe(true);
    expect(
      isWithinServiceWindow("2026-12-02T11:00:00.000Z", new Date("2026-12-04T00:00:00Z")),
    ).toBe(false);
  });
});
