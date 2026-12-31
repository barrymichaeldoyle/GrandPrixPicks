import type { CircuitLap } from '@/lib/circuitContent';

/** The start line, as a corner badge would name it. */
const START = '1';

/**
 * A circuit in the night grid's own line: ink, yellow, road. The geometry is
 * generated (`scripts/generate-circuit-laps.mts`) and arrives in the route's
 * loader data, so the bundle does not carry every circuit to draw one.
 */
export function CircuitDrawing({
  lap,
  label,
  highlight = [],
  numbered = false,
  className = '',
}: {
  lap: CircuitLap;
  /** Omit when the drawing repeats what the words beside it say. */
  label?: string;
  /** Corners to mark in yellow, by number. */
  highlight?: readonly string[];
  /** Number every corner, for the enlarged map. */
  numbered?: boolean;
  className?: string;
}) {
  const marked = new Set(highlight);
  const radius = numbered ? 24 : 46;
  const corners = lap.corners.filter(
    (corner) =>
      numbered ||
      marked.has(corner.n) ||
      (marked.size === 0 && corner.n === START),
  );
  return (
    <svg
      viewBox={`-90 -110 ${lap.width + 180} ${lap.height + 220}`}
      className={`block h-auto w-full ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g fill="none" strokeLinejoin="round">
        <path d={lap.d} stroke="var(--ink)" strokeWidth={62} />
        <path d={lap.d} stroke="var(--button-accent)" strokeWidth={44} />
        <path d={lap.d} stroke="var(--row-hover)" strokeWidth={28} />
      </g>
      <g
        transform={`translate(${lap.start.x} ${lap.start.y}) rotate(${lap.start.angle})`}
      >
        <path d="M0 -26V26" stroke="rgb(var(--text-rgb))" strokeWidth={12} />
      </g>
      {corners.map((corner) => (
        <g key={corner.n} transform={`translate(${corner.x} ${corner.y})`}>
          <circle
            r={radius}
            fill={
              marked.has(corner.n)
                ? 'var(--button-accent)'
                : 'rgb(var(--text-rgb))'
            }
            stroke="var(--ink)"
            strokeWidth={numbered ? 6 : 10}
          />
          <text
            y={numbered ? 9 : 17}
            textAnchor="middle"
            fontSize={numbered ? 26 : 48}
            fontWeight={900}
            fill="var(--ink)"
          >
            {corner.n}
          </text>
        </g>
      ))}
    </svg>
  );
}
