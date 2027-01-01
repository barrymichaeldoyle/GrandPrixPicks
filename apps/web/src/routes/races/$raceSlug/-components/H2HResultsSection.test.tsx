import type { Doc } from '@convex-generated/dataModel';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { H2HResultsSection } from './H2HResultsSection';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const queries = vi.hoisted(() => ({
  values: {} as Record<string, unknown>,
}));

vi.mock('@/integrations/convex/query', () => ({
  useQuery: (name: string) => queries.values[name],
}));

vi.mock('@convex-generated/api', () => ({
  api: {
    users: { me: 'me' },
    results: { getMyScoresForRace: 'top5' },
    h2h: { getH2HResultsForRace: 'duels', myH2HPredictionsForRace: 'myDuels' },
  },
}));

vi.mock('@/hooks/useMyH2HScoresBySession', () => ({
  toPointsBySession: () => ({ race: 13 }),
  useMyH2HScoresBySession: () => ({
    scoresBySession: {},
    pointsBySession: { race: 7 },
  }),
}));

const race = {
  _id: 'race_1',
  name: 'Australian Grand Prix',
  slug: 'australia-2026',
} as Doc<'races'>;

describe('H2HResultsSection', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    queries.values = {
      duels: [
        {
          matchupId: 'm1',
          team: 'McLaren',
          winnerId: 'nor',
          driver1: { _id: 'nor', code: 'NOR', displayName: 'Lando Norris' },
          driver2: { _id: 'pia', code: 'PIA', displayName: 'Oscar Piastri' },
        },
      ],
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(showScores: boolean) {
    act(() =>
      root.render(
        <H2HResultsSection
          race={race}
          selectedSession="race"
          showScores={showScores}
          picks={<p>My podium</p>}
        />,
      ),
    );
  }

  it('shows a visitor how the duels finished, and no scores', () => {
    render(false);
    expect(container.textContent).toContain('NOR');
    expect(container.textContent).toContain('PIA');
    expect(container.textContent).not.toContain('My podium');
    expect(container.querySelector('button')).toBeNull();
  });

  it('shows a player both halves, with the duels one tap away', () => {
    render(true);
    expect(container.textContent).toContain('My podium');
    expect(container.textContent).toContain('Top 513');
    const toggle = container.querySelector('button')!;
    expect(toggle.textContent).toBe('Team-mate picks7');
    const duels = container.querySelector<HTMLElement>(
      `[id="${toggle.getAttribute('aria-controls')}"]`,
    )!;
    expect(duels.hidden).toBe(true);
    act(() => toggle.click());
    expect(duels.hidden).toBe(false);
    expect(duels.textContent).toContain('NOR');
  });

  it('renders before any subscription has answered', () => {
    queries.values = {};
    render(false);
    expect(container.querySelector('table')).toBeNull();
  });
});
