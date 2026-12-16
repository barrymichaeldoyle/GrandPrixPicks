import type { CircuitLap } from '@/lib/circuitContent';

import { RaceWriteupTrackMap } from './RaceWriteupTrackMap';

const SECTOR_COLOURS = [
  'var(--track-sector1)',
  'var(--track-sector2)',
  'var(--track-sector3)',
] as const;

/** In the lap's own units: the lap is 1000 wide. */
const TRACK = 26;
const SECTOR = 9;
const BADGE = 21;
const PAD = 80;

/**
 * Any circuit in `circuitLaps.ts`, drawn the way F1's own maps are: a dark
 * track carrying its three sectors in colour, numbered corners, and the
 * chequered flag beside the start/finish line with chevrons for the
 * direction of travel.
 *
 * The geometry is generated (`scripts/generate-circuit-laps.mts`); this file
 * only decides how it looks. The lap arrives in the route's loader data
 * (`lib/circuitContent.ts`) rather than by import, so the bundle does not
 * carry every circuit to draw one. `SepangLapMap` is the hand-built cousin with
 * straight mode and Overtake markers. The TRMNL off-season screen draws the
 * same data in one ink (`lap_outline` in `apps/trmnl/src/shared.liquid`).
 */
export function CircuitLapMap({
  lap,
  circuitName,
  corners,
}: {
  /** The circuit's lap, as `getCircuitLap` gives it. */
  lap: CircuitLap;
  /** Names the circuit in the label and the enlarged view, e.g. "Sakhir". */
  circuitName: string;
  /** Corner numbers as printed on the map, paired with the name in the prose. */
  corners: readonly (readonly [string, string])[];
}) {
  return (
    <div>
      <RaceWriteupTrackMap
        drawing={<Drawing lap={lap} circuitName={circuitName} />}
        corners={corners}
        circuitName={circuitName}
      />
      <p className="mt-2 text-xs text-text-muted">
        Outline ©{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          className="underline underline-offset-2 hover:text-text"
        >
          OpenStreetMap contributors
        </a>
      </p>
    </div>
  );
}

function Drawing({
  lap,
  circuitName,
}: {
  lap: CircuitLap;
  circuitName: string;
}) {
  const { start, flag } = lap;
  return (
    <svg
      viewBox={`${-PAD} ${-PAD} ${lap.width + 2 * PAD} ${lap.height + 2 * PAD}`}
      className="h-auto w-full"
      role="img"
      aria-label={`${circuitName} lap map${
        lap.corners.length > 0
          ? `. Turns are numbered 1 to ${lap.corners.length}`
          : ''
      }, with ${lap.sectors ? 'the three sectors and ' : ''}the start/finish line.`}
    >
      <path
        d={lap.d}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={TRACK}
        strokeLinejoin="round"
      />
      {(lap.sectors ?? [lap.d]).map((d, i) => (
        <path
          key={SECTOR_COLOURS[i]}
          d={d}
          fill="none"
          // Without sector data (no F1 race here since 2023) the lap is one
          // neutral line.
          stroke={lap.sectors ? SECTOR_COLOURS[i] : 'var(--text-muted)'}
          strokeWidth={SECTOR}
          strokeLinejoin="round"
        />
      ))}
      <g transform={`translate(${start.x} ${start.y}) rotate(${start.angle})`}>
        <line
          x1={0}
          y1={-TRACK / 2 - 4}
          x2={0}
          y2={TRACK / 2 + 4}
          stroke="var(--text)"
          strokeWidth={6}
        />
      </g>
      <g
        transform={`translate(${flag.x} ${flag.y}) rotate(${start.angle})`}
        fill="var(--text)"
      >
        <rect x={-16} y={-8} width={32} height={16} />
        {[
          [-8, -8],
          [8, -8],
          [-16, 0],
          [0, 0],
        ].map(([x, y]) => (
          <rect
            key={`${x},${y}`}
            x={x}
            y={y}
            width={8}
            height={8}
            fill="var(--page)"
          />
        ))}
        <path
          d="M38 -8L46 0L38 8M50 -8L58 0L50 8M62 -8L70 0L62 8"
          fill="none"
          stroke="var(--text)"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      {lap.corners.map((c) => (
        <g key={c.n}>
          <circle cx={c.x} cy={c.y} r={BADGE} fill="var(--text)" />
          <text
            x={c.x}
            y={c.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={22}
            fontWeight={800}
            fill="var(--page)"
          >
            {c.n.padStart(2, '0')}
          </text>
        </g>
      ))}
    </svg>
  );
}
