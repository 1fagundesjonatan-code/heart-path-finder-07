import { describe, expect, it } from "vitest";
import { journeyCurve } from "@/features/mapas/geometry/journey-curve";

describe("journeyCurve", () => {
  const values = [0.5, 0.2, 0.7, 0.3, 0.8, 0.6];

  it("gera um ponto por valor, espaçados igualmente no eixo x", () => {
    const { points } = journeyCurve(values, { width: 600, height: 100, paddingX: 20 });
    expect(points).toHaveLength(6);
    expect(points[0].x).toBe(20);
    expect(points[5].x).toBe(580);
    expect(points[1].x - points[0].x).toBeCloseTo(112);
  });

  it("inverte o eixo y: pico no alto, vale embaixo, dentro da margem", () => {
    const { points } = journeyCurve([0, 1], { width: 100, height: 100, paddingY: 10 });
    expect(points[0].y).toBe(90);
    expect(points[1].y).toBe(10);
  });

  it("recusa valores fora de 0..1, NaN e infinito", () => {
    for (const bad of [-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => journeyCurve([0.5, bad], { width: 100, height: 100 })).toThrow();
    }
  });

  it("não deixa a curva passar do pico nem do vale (sem overshoot)", () => {
    const { path } = journeyCurve([0, 1, 0, 1, 0], { width: 400, height: 100 });
    const ys = [...path.matchAll(/-?\d+\.\d+ (-?\d+\.\d+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100);
  });

  it("monta o caminho com um segmento cúbico entre cada par de pontos", () => {
    const { path } = journeyCurve(values, { width: 600, height: 100 });
    expect(path.startsWith("M ")).toBe(true);
    expect(path.match(/ C /g)).toHaveLength(5);
  });

  it("recusa menos de 2 pontos", () => {
    expect(() => journeyCurve([0.5], { width: 10, height: 10 })).toThrow();
  });
});
