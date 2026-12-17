import type { Point } from "@/features/mapas/reference/symbol-geometry";

export type JourneyCurveOptions = {
  width: number;
  height: number;
  /** Margem horizontal e vertical entre o desenho e a borda. */
  paddingX?: number;
  paddingY?: number;
};

export type JourneyCurve = {
  points: Point[];
  /** Comando `d` do SVG: curva suave (Catmull-Rom convertida em Bézier cúbica) passando pelos pontos. */
  path: string;
};

const fmt = (n: number): string => n.toFixed(2);

/**
 * `values` em 0..1 (0 = vale, 1 = pico), na ordem cronológica. A mesma função serve
 * a curva em silhueta (valores fixos, sem dado real) e, mais tarde, a curva real da Travessia.
 */
export function journeyCurve(
  values: readonly number[],
  options: JourneyCurveOptions,
): JourneyCurve {
  if (values.length < 2) throw new Error("journeyCurve exige ao menos 2 pontos");
  const { width, height, paddingX = 0, paddingY = 0 } = options;
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error("journeyCurve: valores devem estar entre 0 e 1");
  }
  const innerWidth = width - paddingX * 2;
  const innerHeight = height - paddingY * 2;
  const points = values.map((value, index) => ({
    x: paddingX + (innerWidth * index) / (values.length - 1),
    y: paddingY + innerHeight * (1 - value),
  }));

  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));

  let path = `M ${fmt(points[0].x)} ${fmt(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    // Controle limitado à faixa vertical dos pontos: a curva suave não passa do pico nem do vale.
    const clampY = (y: number): number => Math.min(maxY, Math.max(minY, y));
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: clampY(p1.y + (p2.y - p0.y) / 6) };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: clampY(p2.y - (p3.y - p1.y) / 6) };
    path += ` C ${fmt(c1.x)} ${fmt(c1.y)} ${fmt(c2.x)} ${fmt(c2.y)} ${fmt(p2.x)} ${fmt(p2.y)}`;
  }
  return { points, path };
}
