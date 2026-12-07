import { describe, expect, it } from 'vitest';

import { groupFeedEvents, newsRunWeekend, weekendStarts } from './feedGroups';

function news(id: string) {
  return { _id: id, type: 'race_news' };
}

function score(id: string, race = 'r1', session = 'race') {
  return {
    _id: id,
    type: 'score_published',
    raceId: race,
    sessionType: session,
  };
}

function amended(id: string) {
  return { ...score(id), type: 'results_amended' };
}

function lineup(id: string) {
  return { _id: id, type: 'lineup_change', raceSlug: 'azerbaijan-2026' };
}

describe('groupFeedEvents', () => {
  it('states an amendment once, above the full session board', () => {
    const groups = groupFeedEvents([
      amended('a'),
      news('n'),
      amended('b'),
      score('c'),
    ]);

    expect(groups).toEqual([
      {
        kind: 'amendment',
        key: 'r1_race',
        events: [amended('a'), amended('b')],
      },
      {
        kind: 'session',
        key: 'r1_race',
        events: [amended('a'), amended('b'), score('c')],
      },
      { kind: 'news', events: [news('n')] },
    ]);
  });

  it('folds a run of news into one block', () => {
    // The point of the change: two adjacent cards each repeated the eyebrow,
    // the chips and the same policy link.
    const groups = groupFeedEvents([news('a'), news('b')]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ kind: 'news' });
    expect((groups[0] as { events: { _id: string }[] }).events).toHaveLength(2);
  });

  it('does not join news separated by another event', () => {
    // Adjacency is the whole rule. Joining these would lift the later item up
    // beside the earlier one and reorder the weekend.
    const groups = groupFeedEvents([news('a'), score('s'), news('b')]);

    expect(groups.map((g) => g.kind)).toEqual(['news', 'session', 'news']);
  });

  it('still keys session groups, so a split session rejoins', () => {
    // The deliberate asymmetry: scores for one session belong together
    // wherever they land, which is why they are keyed and news is not.
    const groups = groupFeedEvents([score('a'), news('n'), score('b')]);

    expect(groups.map((g) => g.kind)).toEqual(['session', 'news']);
    expect((groups[0] as { events: { _id: string }[] }).events).toHaveLength(2);
  });

  it('starts a new news block when the race changes', () => {
    const sepang = { ...news('a'), raceId: 'sepang' };
    const baku = { ...news('b'), raceId: 'baku' };
    const unraced = news('c');
    const groups = groupFeedEvents([sepang, unraced, baku]);

    expect(groups).toEqual([
      { kind: 'news', events: [sepang, unraced] },
      { kind: 'news', events: [baku] },
    ]);
    expect(weekendStarts(groups)).toEqual([false, true]);
  });

  it('leaves a lone news item as its own block', () => {
    const groups = groupFeedEvents([news('a')]);
    expect(groups).toEqual([{ kind: 'news', events: [news('a')] }]);
  });

  it('keeps a grid change in the adjacent news run without reordering', () => {
    const groups = groupFeedEvents([news('a'), lineup('l'), news('b')]);
    expect(groups).toEqual([
      { kind: 'news', events: [news('a'), lineup('l'), news('b')] },
    ]);
  });

  it('keeps unrelated activity standalone', () => {
    const groups = groupFeedEvents([{ _id: 'l', type: 'other_activity' }]);
    expect(groups[0]).toMatchObject({ kind: 'standalone' });
  });
});

describe('weekendStarts', () => {
  it('marks the block where the race changes', () => {
    const groups = groupFeedEvents([
      score('a', 'monza'),
      score('b', 'monza', 'quali'),
      score('c', 'spa'),
    ]);

    expect(weekendStarts(groups)).toEqual([false, false, true]);
  });

  it('never marks the first block', () => {
    // Nothing above it to separate it from; a separator there reads as a
    // heading on the stream.
    expect(weekendStarts(groupFeedEvents([score('a', 'monza')]))).toEqual([
      false,
    ]);
  });

  it('does not let a raceless block close a weekend', () => {
    // A streak milestone between two Monza sessions would otherwise draw a
    // separator on both sides of itself.
    const groups = groupFeedEvents([
      score('a', 'monza'),
      { _id: 'm', type: 'streak_milestone' },
      score('b', 'monza', 'quali'),
      score('c', 'spa'),
    ]);

    // Four blocks: Monza's race, the milestone, Monza's quali, Spa. Only Spa
    // opens a weekend.
    expect(weekendStarts(groups)).toEqual([false, false, false, true]);
  });
});

describe('newsRunWeekend', () => {
  const baku = {
    raceSlug: 'azerbaijan-2026',
    raceName: 'Azerbaijan Grand Prix',
  };
  const sepang = { raceSlug: 'bahrain-2026', raceName: 'Bahrain Grand Prix' };
  const global = {};

  it('heads a block with its race when stories about no race sit in it', () => {
    expect(newsRunWeekend([baku, global, global, baku])).toBe(baku);
  });

  it('claims no weekend when the races disagree', () => {
    expect(newsRunWeekend([baku, sepang])).toBeUndefined();
  });

  it('claims no weekend when no story names a race', () => {
    expect(newsRunWeekend([global, global])).toBeUndefined();
  });
});
