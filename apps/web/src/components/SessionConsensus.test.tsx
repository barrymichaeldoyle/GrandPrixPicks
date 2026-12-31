import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { SessionConsensusData } from './SessionConsensus';
import { SessionConsensusSections } from './SessionConsensus';

function driver(
  code: string,
  team: string,
  slots: number[],
): SessionConsensusData['drivers'][number] {
  const picks = slots.reduce((total, count) => total + count, 0);
  return {
    driverId: code.toLowerCase(),
    code,
    displayName: code,
    team,
    number: null,
    nationality: null,
    slots,
    picks,
    pickRate: Math.round((picks / 12) * 1000) / 10,
    consensusPosition: 0,
  };
}

// Madrid 2026 qualifying: nobody put the pole-sitter in P1.
const consensus: SessionConsensusData = {
  entrants: 12,
  lockAt: 0,
  sampled: false,
  drivers: [
    driver('ANT', 'Mercedes', [9, 3, 0, 0, 0]),
    driver('LEC', 'Ferrari', [1, 6, 4, 1, 0]),
    driver('VER', 'Red Bull Racing', [1, 0, 1, 1, 1]),
  ].map((row, index) => ({ ...row, consensusPosition: index + 1 })),
};

const POLE = [
  {
    driverId: 'had',
    code: 'HAD',
    displayName: 'HAD',
    team: 'Red Bull Racing',
  },
];

function render() {
  const container = document.createElement('div');
  container.innerHTML = renderToString(
    <SessionConsensusSections
      sessions={[
        { session: 'quali', consensus, classification: POLE },
        { session: 'race', consensus },
      ]}
    />,
  );
  const [quali, race] = container.querySelectorAll<HTMLElement>(
    '[role="tabpanel"] > div',
  );
  return { quali, race };
}

/** The accessible list: every number the stacks draw, in words. */
function facts(panel: HTMLElement) {
  return [...panel.querySelectorAll('ul.sr-only li')].map(
    (row) => row.textContent,
  );
}

function stacks(panel: HTMLElement) {
  return [...panel.querySelectorAll('ol li')].map((row) => row.textContent);
}

describe('SessionConsensusSections', () => {
  it('counts picks, most first, and keeps a pole-sitter nobody picked', () => {
    const { quali } = render();

    expect(facts(quali)).toEqual([
      'ANT: picked by 12 of 12, 9 for P1.',
      'LEC: picked by 12 of 12, 1 for P1.',
      'VER: picked by 4 of 12, 1 for P1.',
      'HAD: picked by 0 of 12, 0 for P1. Finished P1.',
    ]);
    // The winner leads the drawing once there is a finishing order.
    expect(stacks(quali)[0]).toBe('0HADP1');
  });

  it('orders the stacks by picks before there is a result', () => {
    expect(stacks(render().race)).toEqual(['12ANT', '12LEC', '4VER']);
  });

  it('server-renders every session, showing the latest', () => {
    const { quali, race } = render();

    expect(quali.hidden).toBe(true);
    expect(race.hidden).toBe(false);
    expect(facts(quali)).toHaveLength(4);
  });
});
