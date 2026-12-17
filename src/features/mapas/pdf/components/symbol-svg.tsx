import { Circle, G, Line, Polygon, Svg, Text } from "@react-pdf/renderer";
import type { SymbolArrow, SymbolGeometry } from "@/features/mapas/reference/symbol-geometry";
import { COLORS, FONTS } from "@/features/mapas/pdf/theme";

type Props = { geometry: SymbolGeometry };

const toPoints = (points: { x: number; y: number }[]): string =>
  points.map((p) => `${p.x},${p.y}`).join(" ");

type ArrowProps = {
  arrow: SymbolArrow;
  color: string;
  strokeWidth: number;
  label: string;
  labelSize: number;
};

function Arrow({ arrow, color, strokeWidth, label, labelSize }: ArrowProps) {
  const { from, to } = arrow.line;
  const { position, rotation } = arrow.label;
  return (
    <G>
      <Line
        x1={from.x}
        y1={from.y}
        x2={to.x}
        y2={to.y}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={`0.1 ${strokeWidth * 2.4}`}
        strokeLinecap="round"
      />
      <Polygon points={toPoints(arrow.head)} fill={color} />
      <Text
        x={position.x}
        y={position.y}
        fill={color}
        textAnchor="middle"
        transform={`rotate(${rotation} ${position.x} ${position.y})`}
        style={{ fontFamily: FONTS.sans, fontWeight: 600, fontSize: labelSize }}
      >
        {label}
      </Text>
    </G>
  );
}

/** Símbolo do Eneagrama: círculo, triângulo, hexágono, 9 pontos e as duas setas, tudo de `symbolGeometry`. */
export function SymbolSvg({ geometry }: Props) {
  const { size, center, radius, pointRadius, ownPointRadius } = geometry;
  const digit = pointRadius * 1.15;
  return (
    <Svg width={size} height={size}>
      <Circle
        cx={center.x}
        cy={center.y}
        r={radius}
        stroke={COLORS.line}
        strokeWidth={1}
        fill="none"
      />
      <Polygon
        points={toPoints(geometry.triangle)}
        stroke={COLORS.line}
        strokeWidth={0.9}
        fill="none"
      />
      <Polygon
        points={toPoints(geometry.hexagon)}
        stroke={COLORS.line}
        strokeWidth={0.9}
        fill="none"
      />
      <Arrow
        arrow={geometry.growth}
        color={COLORS.gold}
        strokeWidth={3.2}
        label="crescimento"
        labelSize={size * 0.043}
      />
      <Arrow
        arrow={geometry.stress}
        color={COLORS.slate}
        strokeWidth={1.8}
        label="estresse"
        labelSize={size * 0.043}
      />
      {geometry.points.map((point) => (
        <G key={point.type}>
          <Circle
            cx={point.x}
            cy={point.y}
            r={point.isOwn ? ownPointRadius : pointRadius}
            fill={point.isOwn ? COLORS.ink : COLORS.paper}
            stroke={COLORS.ink}
            strokeWidth={point.isOwn ? 0 : 1}
          />
          <Text
            x={point.x}
            y={point.y + (point.isOwn ? digit * 1.25 : digit) * 0.36}
            fill={point.isOwn ? COLORS.paper : COLORS.ink}
            textAnchor="middle"
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 600,
              fontSize: point.isOwn ? digit * 1.25 : digit,
            }}
          >
            {String(point.type)}
          </Text>
        </G>
      ))}
    </Svg>
  );
}
