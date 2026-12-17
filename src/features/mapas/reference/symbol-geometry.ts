import { arrowsFor } from "@/features/mapas/reference/arrows";
import { TYPE_NUMBERS, type TypeNumber } from "@/features/mapas/reference/schema";

export type Point = { x: number; y: number };

export type SymbolPoint = Point & { type: TypeNumber; isOwn: boolean };

export type SymbolArrow = {
  to: TypeNumber;
  /** Linha encurtada para não encostar nos círculos dos pontos. */
  line: { from: Point; to: Point };
  /** Ponta da seta: triângulo cheio, calculado (o SVG do react-pdf não tem `marker`). */
  head: [Point, Point, Point];
  /** Rótulo ao longo da linha; `rotation` em graus, nunca de cabeça para baixo. */
  label: { position: Point; rotation: number };
};

export type SymbolGeometry = {
  size: number;
  center: Point;
  radius: number;
  pointRadius: number;
  ownPointRadius: number;
  points: SymbolPoint[];
  triangle: Point[];
  hexagon: Point[];
  growth: SymbolArrow;
  stress: SymbolArrow;
};

export type SymbolOptions = {
  /** Lado do quadrado do desenho, na unidade do consumidor (pt no PDF). */
  size: number;
  /** Margem interna entre o círculo e a borda, em fração do lado. */
  padding?: number;
};

const TRIANGLE: readonly TypeNumber[] = [3, 6, 9];
const HEXAGON: readonly TypeNumber[] = [1, 4, 2, 8, 5, 7];
const DEGREES_PER_POINT = 40;
const LABEL_OFFSET_RATIO = 0.058;

/** 9 no topo, 1 a 8 no sentido horário. */
export function pointAt(type: TypeNumber, center: Point, radius: number): Point {
  const angle = ((type % 9) * DEGREES_PER_POINT * Math.PI) / 180;
  return { x: center.x + radius * Math.sin(angle), y: center.y - radius * Math.cos(angle) };
}

function buildArrow(
  from: Point,
  to: Point,
  target: TypeNumber,
  gap: number,
  headLength: number,
  labelOffset: number,
  side: 1 | -1,
): SymbolArrow {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  const start = { x: from.x + ux * gap, y: from.y + uy * gap };
  const tip = { x: to.x - ux * gap, y: to.y - uy * gap };
  const base = { x: tip.x - ux * headLength, y: tip.y - uy * headLength };
  const half = headLength * 0.42;
  const head: [Point, Point, Point] = [
    tip,
    { x: base.x - uy * half, y: base.y + ux * half },
    { x: base.x + uy * half, y: base.y - ux * half },
  ];
  const middle = { x: (start.x + tip.x) / 2, y: (start.y + tip.y) / 2 };
  const position = { x: middle.x - uy * labelOffset * side, y: middle.y + ux * labelOffset * side };
  let rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (rotation > 90) rotation -= 180;
  if (rotation <= -90) rotation += 180;
  return {
    to: target,
    line: { from: start, to: { x: base.x + ux * 0.5, y: base.y + uy * 0.5 } },
    head,
    label: { position, rotation },
  };
}

export function symbolGeometry(type: TypeNumber, options: SymbolOptions): SymbolGeometry {
  const { size, padding = 0.1 } = options;
  const center = { x: size / 2, y: size / 2 };
  const radius = size / 2 - size * padding;
  const pointRadius = size * 0.036;
  const ownPointRadius = size * 0.052;
  const positions = new Map(TYPE_NUMBERS.map((n) => [n, pointAt(n, center, radius)]));
  const at = (n: TypeNumber): Point => {
    const p = positions.get(n);
    if (!p) throw new Error(`Ponto ausente: ${n}`);
    return p;
  };
  const arrows = arrowsFor(type);
  const gap = ownPointRadius * 1.5;
  const headLength = size * 0.05;
  const labelOffset = size * LABEL_OFFSET_RATIO;
  return {
    size,
    center,
    radius,
    pointRadius,
    ownPointRadius,
    points: TYPE_NUMBERS.map((n) => ({ ...at(n), type: n, isOwn: n === type })),
    triangle: TRIANGLE.map(at),
    hexagon: HEXAGON.map(at),
    growth: buildArrow(at(type), at(arrows.growth), arrows.growth, gap, headLength, labelOffset, 1),
    stress: buildArrow(
      at(type),
      at(arrows.stress),
      arrows.stress,
      gap,
      headLength,
      labelOffset,
      -1,
    ),
  };
}
