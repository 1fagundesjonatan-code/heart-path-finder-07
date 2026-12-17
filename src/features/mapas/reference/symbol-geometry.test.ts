import { describe, expect, it } from "vitest";
import { arrowsFor } from "@/features/mapas/reference/arrows";
import { TYPE_NUMBERS } from "@/features/mapas/reference/schema";
import { pointAt, symbolGeometry } from "@/features/mapas/reference/symbol-geometry";

const SIZE = 200;
const CENTER = { x: 100, y: 100 };

describe("pointAt", () => {
  it("coloca o 9 no topo e o 3 e o 6 em baixo, no sentido horário", () => {
    const nine = pointAt(9, CENTER, 80);
    expect(nine.x).toBeCloseTo(100);
    expect(nine.y).toBeCloseTo(20);
    const three = pointAt(3, CENTER, 80);
    const six = pointAt(6, CENTER, 80);
    expect(three.x).toBeGreaterThan(100);
    expect(six.x).toBeLessThan(100);
    expect(three.y).toBeCloseTo(six.y);
  });

  it("mantém os nove pontos à mesma distância do centro", () => {
    for (const type of TYPE_NUMBERS) {
      const p = pointAt(type, CENTER, 80);
      expect(Math.hypot(p.x - 100, p.y - 100)).toBeCloseTo(80);
    }
  });
});

describe("symbolGeometry", () => {
  it("marca só o ponto do tipo", () => {
    const geo = symbolGeometry(4, { size: SIZE });
    expect(geo.points).toHaveLength(9);
    expect(geo.points.filter((p) => p.isOwn).map((p) => p.type)).toEqual([4]);
  });

  it("liga triângulo 3-6-9 e hexágono 1-4-2-8-5-7", () => {
    const geo = symbolGeometry(9, { size: SIZE });
    const byType = new Map(geo.points.map((p) => [p.type, p]));
    expect(geo.triangle).toEqual(
      [3, 6, 9].map((t) => ({ x: byType.get(t as 3)?.x, y: byType.get(t as 3)?.y })),
    );
    expect(geo.hexagon).toHaveLength(6);
    expect(geo.hexagon[0]).toMatchObject({ x: byType.get(1)?.x, y: byType.get(1)?.y });
    expect(geo.hexagon[1]).toMatchObject({ x: byType.get(4)?.x, y: byType.get(4)?.y });
  });

  it.each(TYPE_NUMBERS)("tipo %i aponta as setas para os destinos calculados", (type) => {
    const geo = symbolGeometry(type, { size: SIZE });
    const arrows = arrowsFor(type);
    expect(geo.growth.to).toBe(arrows.growth);
    expect(geo.stress.to).toBe(arrows.stress);
  });

  it("calcula a ponta da seta como triângulo cuja ponta fica junto ao ponto de destino", () => {
    const geo = symbolGeometry(9, { size: SIZE });
    const target = geo.points.find((p) => p.type === geo.growth.to);
    if (!target) throw new Error("destino ausente");
    const [tip, left, right] = geo.growth.head;
    expect(Math.hypot(tip.x - target.x, tip.y - target.y)).toBeLessThan(geo.ownPointRadius * 2);
    expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeGreaterThan(0);
    // a base da ponta fica atrás da ponta, na direção da origem
    const origin = geo.points.find((p) => p.isOwn);
    if (!origin) throw new Error("origem ausente");
    const baseMid = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
    expect(Math.hypot(baseMid.x - origin.x, baseMid.y - origin.y)).toBeLessThan(
      Math.hypot(tip.x - origin.x, tip.y - origin.y),
    );
  });

  it("nunca deixa o rótulo de cabeça para baixo", () => {
    for (const type of TYPE_NUMBERS) {
      const geo = symbolGeometry(type, { size: SIZE });
      for (const arrow of [geo.growth, geo.stress]) {
        expect(arrow.label.rotation).toBeGreaterThan(-90);
        expect(arrow.label.rotation).toBeLessThanOrEqual(90);
      }
    }
  });

  it("escala com o tamanho pedido", () => {
    const small = symbolGeometry(9, { size: 100 });
    const big = symbolGeometry(9, { size: 400 });
    expect(big.radius).toBeCloseTo(small.radius * 4);
    expect(big.growth.line.from.x).toBeCloseTo(small.growth.line.from.x * 4);
  });
});
