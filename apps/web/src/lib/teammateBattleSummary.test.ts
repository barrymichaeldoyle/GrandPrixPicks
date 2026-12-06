import { describe, expect, it } from 'vitest';

import { teammateBattleSummary } from './teammateBattleSummary';

function record(displayName: string, total: number) {
  return {
    displayName,
    total,
    qualifying: total,
    race: 0,
    sprintQualifying: 0,
    sprint: 0,
  };
}

describe('teammateBattleSummary', () => {
  it('calls it a lead while the season runs', () => {
    expect(
      teammateBattleSummary(
        record('Alonso', 46),
        record('Stroll', 12),
        false,
        false,
      ),
    ).toBe(
      'Alonso leads Stroll by 46 wins to 12. Qualifying: 46 to 12. Race: 0 to 0.',
    );
  });

  it('says who beat whom once the season is over', () => {
    expect(
      teammateBattleSummary(
        record('Alonso', 46),
        record('Stroll', 12),
        false,
        true,
      ),
    ).toBe(
      'Alonso beat Stroll by 46 wins to 12. Qualifying: 46 to 12. Race: 0 to 0.',
    );
  });

  it('reports a tie in the right tense', () => {
    expect(
      teammateBattleSummary(
        record('Ocon', 20),
        record('Bearman', 20),
        false,
        true,
      ),
    ).toMatch(/^Ocon and Bearman finished tied at 20 wins each\./);
    expect(
      teammateBattleSummary(
        record('Ocon', 20),
        record('Bearman', 20),
        false,
        false,
      ),
    ).toMatch(/^Ocon and Bearman are tied at 20 wins each\./);
  });
});
