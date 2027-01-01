import type { Id } from '@convex-generated/dataModel';
import { getWebH2HDraftStorageKey } from '@grandprixpicks/shared/picks';
import { act } from 'react';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearPendingSubmit, hasPendingSubmit } from '@/lib/predictionDrafts';

import { H2HPredictionForm } from './H2HPredictionForm';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const RACE_ID = 'race_1' as Id<'races'>;
const MATCHUP_ID = 'matchup_1' as Id<'h2hMatchups'>;
const DRIVER_ID = 'driver_1' as Id<'drivers'>;
const convexAuth = { isLoading: false, isAuthenticated: false };
/** When every session of the mocked race locks. */
const lock = { at: Infinity };
const submitSpy = vi.fn().mockResolvedValue(null);
const requestSignInSpy = vi.fn();
const saveIntentSpy = vi.fn();

vi.mock('canvas-confetti', () => ({ default: () => {} }));
vi.mock('@/lib/analytics', () => ({ captureAnalyticsEvent: () => {} }));
vi.mock('@/lib/useUserDateFormat', () => ({
  useUserDateFormat: () => ({ formatMonthDay: () => 'Jan 1' }),
}));

vi.mock('@/integrations/clerk/runtime-control', () => ({
  useClerkRuntimeControl: () => ({
    active: false,
    openSignInOnMount: false,
    requestSignIn: requestSignInSpy,
    requestPickSaveSignIn: requestSignInSpy,
    signInOpened: () => {},
  }),
}));

vi.mock('convex/react', () => ({
  useQuery: () => ({ predictionLockAt: lock.at }),
  useConvexAuth: () => convexAuth,
  useMutation: () => submitSpy,
}));

vi.mock('@convex-generated/api', () => ({
  api: {
    races: { getRace: 'races:getRace' },
    h2h: { submitH2HPredictions: 'h2h:submitH2HPredictions' },
  },
}));

vi.mock('./H2HMatchupGrid', () => ({
  H2HMatchupGrid: ({
    matchups,
    onSelect,
    actionCard,
  }: {
    matchups: {
      _id: Id<'h2hMatchups'>;
      driver1: { _id: Id<'drivers'> };
    }[];
    onSelect: (matchupId: Id<'h2hMatchups'>, driverId: Id<'drivers'>) => void;
    actionCard?: ReactNode;
  }) => (
    <div data-testid="h2h-picker-grid">
      <button
        type="button"
        data-testid="select-h2h-driver"
        onClick={() => onSelect(matchups[0]._id, matchups[0].driver1._id)}
      >
        Pick driver
      </button>
      {actionCard}
    </div>
  ),
}));

vi.mock('./H2HDuelPicker', () => ({
  H2HDuelPicker: ({
    matchups,
    onSelect,
  }: {
    matchups: {
      _id: Id<'h2hMatchups'>;
      driver1: { _id: Id<'drivers'> };
    }[];
    onSelect: (matchupId: Id<'h2hMatchups'>, driverId: Id<'drivers'>) => void;
  }) => (
    <div data-testid="h2h-picker-duels">
      <button
        type="button"
        data-testid="select-h2h-driver"
        onClick={() => onSelect(matchups[0]._id, matchups[0].driver1._id)}
      >
        Pick driver
      </button>
    </div>
  ),
}));

const matchups = [
  {
    _id: MATCHUP_ID,
    team: 'McLaren',
    driver1: {
      _id: DRIVER_ID,
      code: 'NOR',
      displayName: 'Lando Norris',
      number: 4,
      team: 'McLaren',
    },
    driver2: {
      _id: 'driver_2' as Id<'drivers'>,
      code: 'PIA',
      displayName: 'Oscar Piastri',
      number: 81,
      team: 'McLaren',
    },
  },
];

describe('H2HPredictionForm try-before-signup', () => {
  let container: HTMLDivElement;
  let root: Root;
  const draftKey = getWebH2HDraftStorageKey(RACE_ID);

  beforeEach(() => {
    convexAuth.isAuthenticated = false;
    submitSpy.mockClear();
    requestSignInSpy.mockClear();
    saveIntentSpy.mockClear();
    clearPendingSubmit(draftKey);
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    clearPendingSubmit(draftKey);
    window.localStorage.clear();
  });

  it('keeps a signed-out pick as a draft and submits it once after auth', async () => {
    await act(async () => {
      root.render(
        <H2HPredictionForm
          raceId={RACE_ID}
          matchups={matchups}
          onSaveIntent={saveIntentSpy}
        />,
      );
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="select-h2h-driver"]')
        ?.click();
    });

    const saveButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="h2h-submit-button"]',
    );
    expect(saveButton?.textContent).toContain('Save picks');

    act(() => saveButton?.click());
    expect(saveIntentSpy).toHaveBeenCalledTimes(1);
    expect(requestSignInSpy).toHaveBeenCalledTimes(1);
    expect(hasPendingSubmit(draftKey)).toBe(true);
    expect(submitSpy).not.toHaveBeenCalled();

    convexAuth.isAuthenticated = true;
    await act(async () => {
      root.render(
        <H2HPredictionForm
          raceId={RACE_ID}
          matchups={matchups}
          onSaveIntent={saveIntentSpy}
        />,
      );
    });

    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(submitSpy).toHaveBeenCalledWith({
      raceId: RACE_ID,
      picks: [
        {
          matchupId: MATCHUP_ID,
          predictedWinnerId: DRIVER_ID,
        },
      ],
      sessionType: undefined,
    });
    expect(hasPendingSubmit(draftKey)).toBe(false);
  });
});

describe('H2HPredictionForm picker layout', () => {
  let container: HTMLDivElement;
  let root: Root;

  const savedPicks = { [MATCHUP_ID]: DRIVER_ID };

  beforeEach(() => {
    convexAuth.isAuthenticated = true;
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    window.localStorage.clear();
  });

  function render(layout?: 'auto' | 'sequential') {
    act(() => {
      root.render(
        <H2HPredictionForm
          raceId={RACE_ID}
          matchups={matchups}
          existingPicks={savedPicks}
          layout={layout}
        />,
      );
    });
  }

  it('shows the scannable grid by default when a card is already saved', () => {
    render();
    expect(container.querySelector('[data-testid="h2h-picker-grid"]')).not.toBe(
      null,
    );
    expect(container.querySelector('[data-testid="h2h-picker-duels"]')).toBe(
      null,
    );
  });

  it('keeps the duel sequence when the caller asks for it, saved card or not', () => {
    // The focus overlay passes this. Layout must not be inferred from
    // "something is saved" there: eleven rows in a takeover is a scroll, and
    // the overlay is only ever opened to finish the remaining battles.
    render('sequential');
    expect(
      container.querySelector('[data-testid="h2h-picker-duels"]'),
    ).not.toBe(null);
    expect(container.querySelector('[data-testid="h2h-picker-grid"]')).toBe(
      null,
    );
  });
});

describe('H2HPredictionForm first-entry auto-save', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    convexAuth.isAuthenticated = true;
    submitSpy.mockReset();
    submitSpy.mockResolvedValue(null);
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    window.localStorage.clear();
    vi.useRealTimers();
  });

  function renderForm() {
    act(() => {
      root.render(<H2HPredictionForm raceId={RACE_ID} matchups={matchups} />);
    });
  }

  it('does not mount a save button while the completed set writes itself', async () => {
    submitSpy.mockImplementation(() => new Promise(() => {}));
    renderForm();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="select-h2h-driver"]')
        ?.click();
    });

    expect(container.querySelector('[data-testid="h2h-submit-button"]')).toBe(
      null,
    );
    expect(
      container.querySelector('[data-testid="h2h-submit-button-desktop"]'),
    ).toBe(null);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="h2h-submit-button"]')).toBe(
      null,
    );
  });

  it('puts the save button back if that write fails', async () => {
    submitSpy.mockRejectedValue(new Error('nope'));
    renderForm();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="select-h2h-driver"]')
        ?.click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(
      container.querySelector('[data-testid="h2h-submit-button"]'),
    ).not.toBe(null);
    expect(container.textContent).toMatch(/not saved|try again|nope/i);
  });
});

describe('H2HPredictionForm when the session locks while it is open', () => {
  it('drops the editor, says the change is lost and stops asking to save', () => {
    convexAuth.isAuthenticated = true;
    window.localStorage.clear();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const dirtySpy = vi.fn();
    function render() {
      act(() =>
        root.render(
          <H2HPredictionForm
            raceId={RACE_ID}
            matchups={matchups}
            sessionType="sprint"
            existingPicks={{ [MATCHUP_ID]: 'driver_2' as Id<'drivers'> }}
            onDirtyChange={dirtySpy}
          />,
        ),
      );
    }

    render();
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="select-h2h-driver"]')
        ?.click();
    });
    expect(dirtySpy).toHaveBeenLastCalledWith(true);

    lock.at = 0;
    render();
    expect(container.querySelector('[data-testid="h2h-picker-grid"]')).toBe(
      null,
    );
    expect(container.textContent).toContain('so your changes won’t count');
    expect(dirtySpy).toHaveBeenLastCalledWith(false);

    lock.at = Infinity;
    act(() => root.unmount());
    container.remove();
  });
});
