import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';

import { CircuitLapMap } from './CircuitLapMap';

describe('CircuitLapMap', () => {
  const lap = getCircuitLap('sakhir')!;

  it('draws the lap with its first corner, and names the turns in words', () => {
    const html = renderToStaticMarkup(
      <CircuitLapMap lap={lap} circuitName="Sakhir" corners={[]} />,
    );
    expect(html).toContain(`d="${lap.d}"`);
    expect(html.match(/<text/g)).toHaveLength(1);
    expect(html).toContain('>1</text>');
    expect(html).toContain('Turns are numbered 1 to 15');
    // The outline is OpenStreetMap data: the credit is a licence condition.
    expect(html).toContain('OpenStreetMap contributors');
  });

  it('marks only the corners being read about', () => {
    const html = renderToStaticMarkup(
      <CircuitLapMap
        lap={lap}
        circuitName="Sakhir"
        corners={[]}
        highlight={['4', '10']}
      />,
    );
    expect(html.match(/<text/g)).toHaveLength(2);
    expect(html).toContain('>4</text>');
    expect(html).toContain('>10</text>');
  });
});
