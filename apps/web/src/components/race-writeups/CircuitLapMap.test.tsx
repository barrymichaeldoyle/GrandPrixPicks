import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';

import { CircuitLapMap } from './CircuitLapMap';

// Every circuit has sectors today; one without stands in for a new circuit
// that has none yet.
vi.mock('@grandprixpicks/shared/circuitLaps', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@grandprixpicks/shared/circuitLaps')>();
  return {
    ...actual,
    getCircuitLap: (slug: string) => {
      const lap = actual.getCircuitLap(
        slug === 'no-sectors' ? 'portimao' : slug,
      );
      return lap && slug === 'no-sectors' ? { ...lap, sectors: null } : lap;
    },
  };
});

describe('CircuitLapMap', () => {
  it('draws the lap, its three sectors and every corner', () => {
    const lap = getCircuitLap('sakhir')!;
    const html = renderToStaticMarkup(
      <CircuitLapMap circuitSlug="sakhir" circuitName="Sakhir" corners={[]} />,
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

  it('draws nothing for a circuit without a lap', () => {
    expect(
      renderToStaticMarkup(
        <CircuitLapMap
          circuitSlug="nurburgring"
          circuitName="Nürburgring"
          corners={[]}
        />,
      ),
    ).toBe('');
  });

  it('draws a circuit without sector data as one neutral line', () => {
    expect(getCircuitLap('no-sectors')!.sectors).toBeNull();
    const html = renderToStaticMarkup(
      <CircuitLapMap
        circuitSlug="no-sectors"
        circuitName="Portimão"
        corners={[]}
      />,
    );
    expect(html).toContain('var(--text-muted)');
    expect(html).not.toContain('var(--track-sector1)');
    expect(html).not.toContain('three sectors');
  });
});
