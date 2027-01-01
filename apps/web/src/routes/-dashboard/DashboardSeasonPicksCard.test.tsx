import type { Id } from '@convex-generated/dataModel';
import { act } from 'react';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  SEASON_PICKS_LOCK_AT_2027,
  SEASON_PICKS_TEAMMATES,
  SEASON_PICKS_TOP_FIVE,
  seasonGridFixture,
} from '@/storybook/seasonPicksFixtures';
import { mockDrivers } from '@/storybook/fixtures';

import type { MySeasonPicks } from './DashboardSeasonPicksCard';
import { DashboardSeasonPicksCard } from './DashboardSeasonPicksCard';

const save = vi.fn((_args: unknown) => Promise.resolve({}));
vi.mock('convex/react', () => ({ useMutation: () => save }));
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    search,
  }: {
    children?: ReactNode;
    to: string;
    search?: Record<string, string>;
  }) => <a href={`${to}?${new URLSearchParams(search)}`}>{children}</a>,
}));
// The drag-and-drop pool is `PredictionForm`'s and tested there; this stands
// in with one button that fills the five slots.
vi.mock('@/components/PredictionForm/Top5Picker', () => ({
  Top5Picker: ({
    picks,
    onChange,
  }: {
    picks: Id<'drivers'>[];
    onChange: (picks: Id<'drivers'>[]) => void;
  }) => (
    <button
      type="button"
      data-testid="fill-top5"
      data-picks={picks.length}
      onClick={() => onChange(SEASON_PICKS_TOP_FIVE)}
    />
  ),
}));

const grid = seasonGridFixture();
const BEFORE_LOCK = SEASON_PICKS_LOCK_AT_2027 - 86_400_000;
const AFTER_LOCK = SEASON_PICKS_LOCK_AT_2027 + 86_400_000;

const open: MySeasonPicks = {
  season: 2027,
  lockAt: SEASON_PICKS_LOCK_AT_2027,
  isLocked: false,
  picks: null,
};
const saved: MySeasonPicks = {
  ...open,
  picks: {
    topFive: SEASON_PICKS_TOP_FIVE,
    teammatePicks: SEASON_PICKS_TEAMMATES,
    submittedAt: 0,
    updatedAt: 0,
  },
};

describe('DashboardSeasonPicksCard', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    save.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  function render(seasonPicks: MySeasonPicks, now: number) {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    act(() => {
      root.render(
        <DashboardSeasonPicksCard
          seasonPicks={seasonPicks}
          grid={grid}
          serverNow={now}
        />,
      );
    });
  }

  function click(testId: string) {
    const target = document.querySelector<HTMLElement>(
      `[data-testid="${testId}"]`,
    );
    expect(target, testId).not.toBeNull();
    act(() => target!.click());
  }

  function byText(text: string) {
    return [...document.querySelectorAll('button')].find(
      (button) => button.textContent === text,
    );
  }

  it('invites a player with no season picks and states the lock', () => {
    render(open, BEFORE_LOCK);
    expect(container.querySelector('h2')?.textContent).toBe(
      '2027 season picks',
    );
    expect(
      container.querySelector('[data-testid="season-picks-lock"]')?.textContent,
    ).toMatch(/^Locks /);
    expect(
      container.querySelector('[data-testid="season-picks-start"]'),
    ).not.toBeNull();
  });

  it('asks one team at a time, with the Top 5’s own answers filled in', async () => {
    render(open, BEFORE_LOCK);
    click('season-picks-start');
    click('fill-top5');
    click('season-picks-next');
    expect(document.activeElement?.getAttribute('aria-current')).toBe('step');
    expect(document.activeElement?.textContent).toContain('Team-mates');
    // The Top 5 answers McLaren, Red Bull, Ferrari and Mercedes, so the first
    // question is Aston Martin, on its own.
    const options = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid="h2h-duel-panel"] button',
      ),
    ];
    expect(options).toHaveLength(2);
    expect(options[0].textContent).toContain(mockDrivers.ALO.code);
    act(() => options[0].click());
    await act(async () => {
      document
        .querySelector<HTMLElement>('[data-testid="season-picks-save"]')!
        .click();
    });
    expect(save).toHaveBeenCalledWith({
      season: 2027,
      topFive: SEASON_PICKS_TOP_FIVE,
      teammatePicks: [
        { team: 'McLaren', driverId: mockDrivers.NOR._id },
        { team: 'Ferrari', driverId: mockDrivers.LEC._id },
        { team: 'Red Bull Racing', driverId: mockDrivers.VER._id },
        { team: 'Mercedes', driverId: mockDrivers.RUS._id },
        { team: 'Aston Martin', driverId: mockDrivers.ALO._id },
      ],
    });
  });

  it('says so when the save fails', async () => {
    save.mockRejectedValueOnce(new Error('Season picks are locked'));
    render(open, BEFORE_LOCK);
    click('season-picks-start');
    click('fill-top5');
    click('season-picks-next');
    await act(async () => {
      document
        .querySelector<HTMLElement>('[data-testid="season-picks-save"]')!
        .click();
    });
    expect(document.body.textContent).toContain(
      'Your season picks weren’t saved. Try again.',
    );
  });

  it('shows saved picks with an edit action until the lock', () => {
    render(saved, BEFORE_LOCK);
    expect(container.querySelector('h2')?.textContent).toBe(
      'Your 2027 season picks',
    );
    expect(
      container.querySelector('[data-testid="top-five-picks-bar"]'),
    ).not.toBeNull();
    click('season-picks-edit');
    // The editor opens on the saved picks.
    expect(
      document
        .querySelector('[data-testid="fill-top5"]')
        ?.getAttribute('data-picks'),
    ).toBe('5');
    expect(byText('Cancel')).toBeDefined();
  });

  it('is read-only after the lock, with the board linked', () => {
    render({ ...saved, isLocked: true }, AFTER_LOCK);
    expect(
      container.querySelector('[data-testid="season-picks-edit"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="season-picks-start"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="season-picks-lock"]')?.textContent,
    ).toMatch(/^Locked /);
    const board = [...container.querySelectorAll('a')].find(
      (link) => link.textContent === 'Season picks board',
    );
    expect(board?.getAttribute('href')).toBe('/leaderboard?time=season_picks');
  });

  it('renders nothing after the lock without season picks', () => {
    render({ ...open, isLocked: true }, AFTER_LOCK);
    expect(container.innerHTML).toBe('');
  });
});
