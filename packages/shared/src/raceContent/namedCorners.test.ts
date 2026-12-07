import { describe, expect, it } from 'vitest';

import { getCircuitLap } from '../circuitLaps';
import { listRaceContent } from './index';
import { getNamedCorners } from './namedCorners';

const pieces = new Map(
  listRaceContent()
    .filter((entry) => entry.kind === 'circuit')
    .map((entry) => [entry.key, entry.piece.body]),
);

describe('named corners', () => {
  it.each([...pieces.keys()])(
    '%s: names from the piece, turns on the map',
    (slug) => {
      const corners = getNamedCorners(slug);
      const lap = getCircuitLap(slug);
      const printed = new Set(lap?.corners.map((corner) => corner.n));
      for (const [turn, name] of corners) {
        expect(
          pieces.get(slug),
          `${name} is not in the ${slug} piece`,
        ).toContain(name.replace(/^The /, ''));
        expect(lap, `${slug} has a legend but no map`).not.toBeNull();
        expect(printed, `${slug} map has no Turn ${turn}`).toContain(turn);
      }
    },
  );
});
