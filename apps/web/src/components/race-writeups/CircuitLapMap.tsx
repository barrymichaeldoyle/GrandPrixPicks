import { CircuitDrawing } from '@/components/race-weekend/CircuitDrawing';
import type { CircuitLap } from '@/lib/circuitContent';

import { RaceWriteupTrackMap } from './RaceWriteupTrackMap';

/**
 * Any circuit in `circuitLaps.ts`, with the enlarged view and the credit its
 * OpenStreetMap outline needs. The TRMNL off-season screen draws the same data
 * in one ink (`lap_outline` in `apps/trmnl/src/shared.liquid`).
 */
export function CircuitLapMap({
  lap,
  circuitName,
  corners,
  highlight,
  className = '',
}: {
  /** The circuit's lap, as `getCircuitLap` gives it. */
  lap: CircuitLap;
  /** Names the circuit in the label and the enlarged view, e.g. "Sakhir". */
  circuitName: string;
  /** Corner numbers as printed on the map, paired with the name in the prose. */
  corners: readonly (readonly [string, string])[];
  /** Corners to mark, by number. */
  highlight?: readonly string[];
  /** Sizes the drawing. */
  className?: string;
}) {
  const label = `${circuitName} lap map with the start line${
    lap.corners.length > 0
      ? `. Turns are numbered 1 to ${lap.corners.length}`
      : ''
  }`;
  return (
    <div>
      <RaceWriteupTrackMap
        drawing={
          <CircuitDrawing
            lap={lap}
            label={label}
            highlight={highlight}
            className={className}
          />
        }
        enlargedDrawing={<CircuitDrawing lap={lap} label={label} numbered />}
        corners={corners}
        circuitName={circuitName}
      />
      <p className="mt-1 text-xs text-text-muted">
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
