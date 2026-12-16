import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';

import { CircuitLapMap } from './CircuitLapMap';

describe('CircuitLapMap', () => {
  it('draws the lap, its three sectors and every corner', () => {
    const lap = getCircuitLap('sakhir')!;
    const html = renderToStaticMarkup(
      <CircuitLapMap lap={lap} circuitName="Sakhir" corners={[]} />,
    );
    expect(html).toContain(`d="${lap.d}"`);
    for (const [i, sector] of lap.sectors!.entries()) {
      expect(html).toContain(`d="${sector}"`);
      expect(html).toContain(`var(--track-sector${i + 1})`);
    }
    expect(html).toContain('>01</text>');
    expect(html).toContain('>15</text>');
    expect(html).toContain('Turns are numbered 1 to 15');
  });

  // Every circuit has sectors today; one without stands in for a new circuit
  // that has none yet.
  it('draws a circuit without sector data as one neutral line', () => {
    const lap = { ...getCircuitLap('portimao')!, sectors: null };
    const html = renderToStaticMarkup(
      <CircuitLapMap lap={lap} circuitName="Portimão" corners={[]} />,
    );
    expect(html).toContain('var(--text-muted)');
    expect(html).not.toContain('var(--track-sector1)');
    expect(html).not.toContain('three sectors');
  });
});
