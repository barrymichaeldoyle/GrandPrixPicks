import type { Id } from '@convex-generated/dataModel';
import { getFunctionName } from 'convex/server';
import { act } from 'react';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SeasonPicksAnnouncedProvider } from '@/lib/seasonPicksFlag';
import { mockDrivers } from '@/storybook/fixtures';
import {
  SEASON_PICKS_TEAMMATES,
  SEASON_PICKS_TOP_FIVE,
  seasonGridFixture,
} from '@/storybook/seasonPicksFixtures';

import type { MyDefaultPicks } from './DefaultPicksSection';
import {
  DefaultPicksSection,
  DefaultPicksSettings,
} from './DefaultPicksSection';

const update = vi.fn((_args: unknown) => Promise.resolve({}));
let answers: Record<string, unknown> = {};
const asked = new Map<string, unknown>();
function useQueryMock(reference: never, args: unknown) {
  const name = getFunctionName(reference);
  asked.set(name, args);
  return args === 'skip' ? undefined : answers[name];
}
vi.mock('@/integrations/convex/query', () => ({ useQuery: useQueryMock }));
vi.mock('convex/react', () => ({
  useQuery: useQueryMock,
  useMutation: () => update,
}));
vi.mock('@/components/PredictionForm/Top5Picker', () => ({
  Top5Picker: ({
    onChange,
  }: {
    onChange: (picks: Id<'drivers'>[]) => void;
  }) => (
    <button
      type="button"
      data-testid="fill-top5"
      onClick={() => onChange(SEASON_PICKS_TOP_FIVE)}
    />
  ),
}));
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
}));

const grid = seasonGridFixture();
const withDefault: MyDefaultPicks = {
  season: 2027,
  appliesInSeason: true,
  defaultPicks: {
    topFive: SEASON_PICKS_TOP_FIVE,
    duels: SEASON_PICKS_TEAMMATES,
    source: 'season_picks',
    createdAt: 0,
    updatedAt: 0,
  },
};

describe('Default picks in settings', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    update.mockClear();
    asked.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(node: ReactNode) {
    act(() => {
      root.render(
        <SeasonPicksAnnouncedProvider announced>
          {node}
        </SeasonPicksAnnouncedProvider>,
      );
    });
    return container;
  }

  function click(testId: string) {
    const target = document.querySelector<HTMLElement>(
      `[data-testid="${testId}"]`,
    );
    expect(target, testId).not.toBeNull();
    act(() => target!.click());
  }

  it('shows the current default and the four facts about it', () => {
    const el = render(
      <DefaultPicksSection defaults={withDefault} grid={grid} />,
    );
    expect(el.querySelector('h2, h3')?.textContent).toContain('Default picks');
    expect(el.textContent).toContain(
      'Used for any session you don’t pick yourself.',
    );
    expect(el.textContent).toContain(
      'They start as your season picks, or your first weekend’s picks.',
    );
    expect(el.textContent).toContain(
      'Changing them doesn’t change your season picks.',
    );
    expect(
      el.querySelector('[data-testid="top-five-picks-bar"]'),
    ).not.toBeNull();
  });

  it('saves a changed default with updateMyDefaultPicks', async () => {
    render(<DefaultPicksSection defaults={withDefault} grid={grid} />);
    click('default-picks-edit');
    click('default-picks-next');
    // Open McLaren from the progress dots and back Piastri instead of Norris.
    act(() =>
      document
        .querySelector<HTMLElement>('button[aria-label*="McLaren"]')!
        .click(),
    );
    const piastri = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid="h2h-duel-panel"] button',
      ),
    ].find((button) => button.textContent?.includes(mockDrivers.PIA.code));
    act(() => piastri!.click());
    await act(async () => {
      document
        .querySelector<HTMLElement>('[data-testid="default-picks-save"]')!
        .click();
    });
    expect(update).toHaveBeenCalledWith({
      season: 2027,
      topFive: SEASON_PICKS_TOP_FIVE,
      duels: [
        { team: 'McLaren', driverId: mockDrivers.PIA._id },
        { team: 'Ferrari', driverId: mockDrivers.LEC._id },
        // Left out of the saved set; the Top 5 has Verstappen.
        { team: 'Red Bull Racing', driverId: mockDrivers.VER._id },
        { team: 'Mercedes', driverId: mockDrivers.RUS._id },
        { team: 'Williams', driverId: mockDrivers.SAI._id },
      ],
    });
  });

  it('offers to set one when there is none yet', () => {
    const el = render(
      <DefaultPicksSection
        defaults={{ ...withDefault, defaultPicks: null }}
        grid={grid}
      />,
    );
    expect(el.textContent).toContain('No default picks yet.');
    expect(
      el.querySelector('[data-testid="default-picks-start"]'),
    ).not.toBeNull();
  });

  it('renders nothing for a season default picks do not run in', () => {
    answers = {
      'defaultPicks:getMyDefaultPicks': {
        season: 2026,
        appliesInSeason: false,
        defaultPicks: null,
      },
    };
    const el = render(<DefaultPicksSettings />);
    expect(el.innerHTML).toBe('');
    expect(asked.get('seasonPicks:getSeasonPicksGrid')).toBe('skip');
  });
});
