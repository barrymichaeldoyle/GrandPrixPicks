import type { Doc, Id } from '@convex-generated/dataModel';
import { act, type ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { H2HMatchup } from '@/components/H2HMatchupGrid';

import { DashboardPicksSummary } from './DashboardPicksSummary';
import type { DashboardSessionState } from './dashboardState';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const RACE_ID = 'race_1' as Id<'races'>;
const DRIVER_IDS = ['d0', 'd1', 'd2', 'd3', 'd4'] as Id<'drivers'>[];
const DRIVERS = DRIVER_IDS.map(
  (id, index) =>
    ({
      _id: id,
      code: `D${index}`,
      displayName: `Driver ${index}`,
      team: 'McLaren',
      number: index + 1,
    }) as Doc<'drivers'>,
);

const MATCHUPS: H2HMatchup[] = [
  {
    _id: 'matchup_1' as H2HMatchup['_id'],
    team: 'McLaren',
    driver1: { _id: DRIVER_IDS[0], code: 'D0', displayName: 'Driver 0' },
    driver2: { _id: DRIVER_IDS[1], code: 'D1', displayName: 'Driver 1' },
  },
  {
    _id: 'matchup_2' as H2HMatchup['_id'],
    team: 'Ferrari',
    driver1: { _id: DRIVER_IDS[2], code: 'D2', displayName: 'Driver 2' },
    driver2: { _id: DRIVER_IDS[3], code: 'D3', displayName: 'Driver 3' },
  },
];

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

/** Set by the PredictionForm mock so a test can drive the real form's contract. */
let top5Form: {
  onSuccess?: (save: { autoSaved: boolean; wasFirstSave: boolean }) => void;
  renderActionArea?: (state: {
    complete: boolean;
    saveState: string;
    saveNow: () => Promise<void>;
  }) => React.ReactNode;
} = {};
const saveNow = vi.fn(() => Promise.resolve());

vi.mock('@/components/PredictionForm/PredictionForm', () => ({
  PredictionForm: ({
    sessionType,
    onSuccess,
    renderActionArea,
  }: {
    sessionType?: string;
    onSuccess?: (save: { autoSaved: boolean; wasFirstSave: boolean }) => void;
    renderActionArea?: (state: {
      complete: boolean;
      saveState: string;
      saveNow: () => Promise<void>;
    }) => React.ReactNode;
  }) => {
    top5Form = { onSuccess, renderActionArea };
    return (
      <div data-testid="top5-form" data-session={sessionType ?? 'cascade'}>
        {renderActionArea?.({ complete: true, saveState: 'saved', saveNow })}
      </div>
    );
  },
}));

vi.mock('@/components/H2HPredictionForm', () => ({
  H2HPredictionForm: ({ sessionType }: { sessionType?: string }) => (
    <div data-testid="h2h-form" data-session={sessionType ?? 'cascade'} />
  ),
}));

// The username ask reads the viewer; these tests are about the card.
vi.mock('@/components/UsernamePrompt', () => ({
  UsernamePrompt: ({ children }: { children?: ReactNode }) => children,
}));

vi.mock('@/components/H2HDuelFocusModal', () => ({
  H2HDuelFocusModal: ({
    open,
    matchup,
    sessionType,
  }: {
    open: boolean;
    matchup: H2HMatchup | null;
    sessionType: string;
  }) =>
    open && matchup ? (
      <div
        data-testid="duel-modal"
        data-matchup={matchup._id}
        data-session={sessionType}
      />
    ) : null,
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function openSession(
  overrides: Partial<DashboardSessionState> = {},
): DashboardSessionState {
  return {
    sessionType: 'quali',
    lockAt: Date.now() + 60_000,
    isLocked: false,
    hasResult: false,
    hasTop5: true,
    hasH2H: true,
    canCreate: false,
    canEdit: true,
    ...overrides,
  };
}

function render(
  props: Partial<Parameters<typeof DashboardPicksSummary>[0]> = {},
) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <DashboardPicksSummary
        raceId={RACE_ID}
        raceSlug="dutch-grand-prix"
        raceName="Dutch Grand Prix"
        session={openSession()}
        picks={{
          top5: DRIVER_IDS,
          h2h: {
            matchup_1: DRIVER_IDS[0],
            matchup_2: DRIVER_IDS[2],
          },
        }}
        drivers={DRIVERS}
        matchups={MATCHUPS}
        {...props}
      />,
    );
  });
  return container!;
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  container = null;
  root = null;
  top5Form = {};
  saveNow.mockClear();
});

function openTop5Editor(el: HTMLElement) {
  act(() => {
    el.querySelector<HTMLButtonElement>(
      '[data-testid="summary-edit-top5"]',
    )!.click();
  });
}

describe('DashboardPicksSummary', () => {
  it('shows the saved card for the session without leaving the dashboard', () => {
    const el = render();

    expect(
      el.querySelector('[data-testid="top-five-picks-bar"]'),
    ).not.toBeNull();
    expect(el.querySelector('[data-testid="summary-h2h-bar"]')).not.toBeNull();
    expect(
      el.querySelector('[data-testid="summary-edit-top5"]'),
    ).not.toBeNull();
    // No status line on an open, saved session: the bars, "Edit" and the
    // countdown in the tab row above say it. Asserting its absence is what
    // keeps a narrating sentence from creeping back in.
    expect(el.textContent).not.toContain('Saved.');
  });

  it('offers a share of the saved Top 5 until the result is in', async () => {
    const writeText = vi.fn((_message: string) => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });
    const el = render();

    const button = el.querySelector<HTMLButtonElement>(
      '[data-testid="share-picks"]',
    );
    expect(button).not.toBeNull();
    await act(async () => {
      button!.click();
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const [message] = writeText.mock.calls[0]!;
    expect(message).toContain('My Qualifying top 5 for the Dutch Grand Prix');
    expect(message).toContain('P1 D0');
    expect(message).toContain(
      '/races/dutch-grand-prix?share_v=2&share=picks&session=quali&picks=D0%2CD1%2CD2%2CD3%2CD4&utm_source=share',
    );
    expect(button!.textContent).toContain('Link copied');
  });

  it('drops the share once the session has a result', () => {
    const el = render({
      session: openSession({
        isLocked: true,
        hasResult: true,
        canEdit: false,
      }),
    });
    expect(el.querySelector('[data-testid="share-picks"]')).toBeNull();
  });

  it('opens the Top 5 editor from a pick badge, like Edit does', () => {
    const el = render();

    act(() => {
      el.querySelector<HTMLButtonElement>(
        '[data-testid="top-five-picks-bar"] button',
      )!.click();
    });

    expect(document.querySelector('[data-testid="top5-form"]')).not.toBeNull();
  });

  it('leaves the pick badges inert once the session is locked', () => {
    const el = render({
      session: openSession({ canCreate: false, canEdit: false }),
    });

    expect(
      el.querySelectorAll('[data-testid="top-five-picks-bar"] button'),
    ).toHaveLength(0);
  });

  it('opens the Top 5 editor scoped to this session only', () => {
    const el = render();

    act(() => {
      el.querySelector<HTMLButtonElement>(
        '[data-testid="summary-edit-top5"]',
      )!.click();
    });

    const form = document.querySelector('[data-testid="top5-form"]');
    expect(form).not.toBeNull();
    expect(form!.getAttribute('data-session')).toBe('quali');
    expect(document.body.textContent).toContain('Qualifying only');
  });

  it('keeps the Top 5 editor open when a background auto-save lands', () => {
    const el = render();
    openTop5Editor(el);

    act(() => {
      top5Form.onSuccess?.({ autoSaved: true, wasFirstSave: false });
    });

    expect(document.querySelector('[data-testid="top5-form"]')).not.toBeNull();
  });

  it('flushes a pending save before Done closes the editor', async () => {
    const el = render();
    openTop5Editor(el);

    const done = document.querySelector<HTMLButtonElement>(
      '[data-testid="summary-top5-done"]',
    )!;
    await act(async () => {
      done.click();
    });

    expect(saveNow).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="top5-form"]')).toBeNull();
  });

  it('opens a single duel when a team-mate cell is tapped', () => {
    const el = render();

    const cells = el.querySelectorAll<HTMLButtonElement>(
      '[data-testid="summary-h2h-bar"] button',
    );
    expect(cells).toHaveLength(2);

    act(() => cells[1].click());

    const modal = document.querySelector('[data-testid="duel-modal"]');
    expect(modal!.getAttribute('data-matchup')).toBe('matchup_2');
    expect(modal!.getAttribute('data-session')).toBe('quali');
  });

  it('is read-only once the session is locked', () => {
    const el = render({
      session: openSession({ canCreate: false, canEdit: false }),
    });

    expect(el.querySelector('[data-testid="summary-edit-top5"]')).toBeNull();
    expect(
      el.querySelectorAll('[data-testid="summary-h2h-bar"] button'),
    ).toHaveLength(0);
    expect(el.textContent).toContain(
      'Locked in. Points land once the results are published.',
    );
  });

  it('prompts for the missing half when team-mate battles are unfinished', () => {
    const el = render({
      session: openSession({ hasH2H: false }),
      picks: { top5: DRIVER_IDS, h2h: { matchup_1: DRIVER_IDS[0] } },
    });

    expect(el.textContent).toContain('1 left to pick');
    expect(
      el.querySelector('[data-testid="summary-finish-h2h"]'),
    ).not.toBeNull();
  });

  describe('default picks', () => {
    const locked = openSession({
      isLocked: true,
      canEdit: false,
      denialReason: 'session_locked',
    });

    it('labels nothing for a player without default picks', () => {
      const el = render({ session: locked });
      expect(
        el.querySelector('[data-testid="default-picks-label"]'),
      ).toBeNull();
      expect(el.textContent).toContain('Your Top 5');
      expect(el.textContent).toContain(
        'Locked in. Points land once the results are published.',
      );
      expect(el.textContent).not.toContain('default picks were used');
    });

    it('labels a Top 5 a lock wrote from defaults and does not call it theirs', () => {
      const el = render({
        session: locked,
        defaultApplied: { top5: true, h2h: false },
      });
      const labels = el.querySelectorAll('[data-testid="default-picks-label"]');
      expect(labels).toHaveLength(1);
      expect(labels[0]!.textContent).toBe('Default picks');
      expect(el.textContent).not.toContain('Your Top 5');
      // Not shared as the player's own picks.
      expect(el.querySelector('[data-testid="share-picks"]')).toBeNull();
      // Nor described as locked in by them.
      expect(el.textContent).toContain(
        'Your default picks were used. Points land once the results are published.',
      );
      expect(el.textContent).not.toContain('Locked in.');
    });

    it('labels default duel picks on their own', () => {
      const el = render({
        session: locked,
        defaultApplied: { top5: false, h2h: true },
      });
      expect(
        el.querySelectorAll('[data-testid="default-picks-label"]'),
      ).toHaveLength(1);
      expect(el.textContent).toContain('Your Top 5');
      expect(el.textContent).toContain('Your default picks were used.');
    });
  });
});
