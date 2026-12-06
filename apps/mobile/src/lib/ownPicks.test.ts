import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PICKS_USED_LINE,
  defaultAppliedForSession,
  defaultPicksSessionLine,
  hasAnySessionPicks,
  withoutDefaultSessions,
} from './ownPicks';

const weekend = {
  sprint_quali: ['a', 'b'],
  sprint: null,
  quali: ['c'],
  race: null,
};

describe('withoutDefaultSessions', () => {
  it('returns the picks unchanged when no session used defaults', () => {
    expect(withoutDefaultSessions(weekend, [])).toBe(weekend);
    expect(withoutDefaultSessions(weekend, undefined)).toBe(weekend);
  });

  it('drops the sessions a lock filled from default picks', () => {
    expect(withoutDefaultSessions(weekend, ['sprint_quali'])).toEqual({
      sprint_quali: null,
      sprint: null,
      quali: ['c'],
      race: null,
    });
  });

  it('treats missing picks as none', () => {
    expect(withoutDefaultSessions(null, ['quali'])).toEqual({});
  });
});

describe('hasAnySessionPicks', () => {
  it('counts only sessions with picks', () => {
    expect(hasAnySessionPicks(weekend)).toBe(true);
    expect(hasAnySessionPicks({ quali: null, race: null })).toBe(false);
    expect(hasAnySessionPicks(undefined)).toBe(false);
  });

  it('is false when every pick came from default picks', () => {
    const own = withoutDefaultSessions({ quali: ['a'], race: null }, ['quali']);
    expect(hasAnySessionPicks(own)).toBe(false);
  });
});

describe('defaultAppliedForSession', () => {
  it('reads each half on its own', () => {
    expect(defaultAppliedForSession('quali', ['quali'], [])).toEqual({
      top5: true,
      h2h: false,
    });
    expect(defaultAppliedForSession('race', ['quali'], ['race'])).toEqual({
      top5: false,
      h2h: true,
    });
    expect(defaultAppliedForSession('race', undefined, null)).toEqual({
      top5: false,
      h2h: false,
    });
  });
});

describe('defaultPicksSessionLine', () => {
  const locked = { editable: false, hasResult: false, hasCard: true };

  it('says the defaults were used on a locked, unscored session', () => {
    expect(
      defaultPicksSessionLine({
        ...locked,
        defaultApplied: { top5: false, h2h: true },
      }),
    ).toBe(DEFAULT_PICKS_USED_LINE);
  });

  it('says nothing for picks the player made', () => {
    expect(
      defaultPicksSessionLine({
        ...locked,
        defaultApplied: { top5: false, h2h: false },
      }),
    ).toBeNull();
  });

  it('says nothing while open, once scored, or with no card', () => {
    const used = { top5: true, h2h: true };
    expect(
      defaultPicksSessionLine({
        ...locked,
        editable: true,
        defaultApplied: used,
      }),
    ).toBeNull();
    expect(
      defaultPicksSessionLine({
        ...locked,
        hasResult: true,
        defaultApplied: used,
      }),
    ).toBeNull();
    expect(
      defaultPicksSessionLine({
        ...locked,
        hasCard: false,
        defaultApplied: used,
      }),
    ).toBeNull();
  });
});
