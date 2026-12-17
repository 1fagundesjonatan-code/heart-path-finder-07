const CENTER = 100;
const RADIUS = 86;
const TYPES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** Tipo 9 no topo, seguindo no sentido horário a cada 40 graus. */
function point(type: number): { x: number; y: number } {
  const angle = ((-90 + 40 * type) * Math.PI) / 180;
  return { x: CENTER + RADIUS * Math.cos(angle), y: CENTER + RADIUS * Math.sin(angle) };
}

function polyline(sequence: readonly number[]): string {
  return sequence
    .map((type, i) => {
      const { x, y } = point(type);
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

const LINES = [
  { id: "circle", d: null, order: 0 },
  { id: "triangle", d: polyline([3, 6, 9, 3]), order: 1 },
  { id: "hexad", d: polyline([1, 4, 2, 8, 5, 7, 1]), order: 2 },
] as const;

/** Símbolo do Eneagrama: círculo, triângulo 3-6-9 e hexada 1-4-2-8-5-7. Decorativo. */
export function EnneagramSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" fill="none" aria-hidden="true" className={className}>
      <g stroke="var(--primary)" strokeWidth="0.9" strokeLinejoin="round" strokeLinecap="round">
        {LINES.map((line) =>
          line.d === null ? (
            <circle
              key={line.id}
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              pathLength={1}
              className="tsm-symbol-line"
              style={{ "--i": line.order } as React.CSSProperties}
            />
          ) : (
            <path
              key={line.id}
              d={line.d}
              pathLength={1}
              className="tsm-symbol-line"
              style={{ "--i": line.order } as React.CSSProperties}
            />
          ),
        )}
      </g>
      {TYPES.map((type) => {
        const { x, y } = point(type);
        return (
          <circle
            key={type}
            cx={x}
            cy={y}
            r="2.6"
            fill="var(--primary)"
            className="tsm-symbol-dot"
            style={{ "--i": type } as React.CSSProperties}
          />
        );
      })}
    </svg>
  );
}
