import { declaredLineupSeasons } from '@grandprixpicks/shared/teams';
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { internal } from './_generated/api';
import schema from './schema';
import { RACE_CALENDARS } from './seed';

const modules = import.meta.glob('./**/*.ts');

describe('season-scoped seeders', () => {
  it.each(Object.entries(RACE_CALENDARS))(
    'the %s calendar keeps its slugs and rounds to itself',
    (season, calendar) => {
      for (const race of calendar) {
        // A slug copied from another year would overwrite that year's race:
        // `seedRaces` finds an existing race by slug alone.
        expect(race.slug.endsWith(`-${season}`)).toBe(true);
      }
      const rounds = calendar.map((race) => race.round);
      expect(new Set(rounds).size).toBe(rounds.length);
    },
  );

  it('writes the season it is asked for', async () => {
    const t = convexTest(schema, modules);
    const season = declaredLineupSeasons()[0];

    await t.mutation(internal.seed.seedDrivers, {});
    const stints = await t.mutation(internal.seed.seedDriverTeamStints, {
      season,
    });
    const matchups = await t.mutation(internal.seed.seedH2HMatchups, {
      season,
    });

    expect(stints.season).toBe(season);
    expect(stints.missing).toEqual([]);
    expect(matchups.season).toBe(season);
    const rows = await t.run(
      async (ctx) => await ctx.db.query('h2hMatchups').take(200),
    );
    expect(rows.length).toBe(matchups.total);
    expect(rows.every((row) => row.season === season)).toBe(true);
  });

  it('refuses a season nothing is declared for, and writes nothing', async () => {
    const t = convexTest(schema, modules);
    const undeclared = Math.max(...declaredLineupSeasons()) + 1;
    await t.mutation(internal.seed.seedDrivers, {});

    await expect(
      t.mutation(internal.seed.seedH2HMatchups, { season: undeclared }),
    ).rejects.toThrow(/Nothing is declared/);
    await expect(
      t.mutation(internal.seed.seedDriverTeamStints, { season: undeclared }),
    ).rejects.toThrow(/Nothing is declared/);

    const undeclaredCalendar =
      Math.max(...Object.keys(RACE_CALENDARS).map(Number)) + 1;
    await expect(
      t.mutation(internal.seed.seedRaces, { season: undeclaredCalendar }),
    ).rejects.toThrow(/Nothing is declared/);

    const written = await t.run(async (ctx) => ({
      matchups: await ctx.db.query('h2hMatchups').take(1),
      races: await ctx.db.query('races').take(1),
    }));
    expect(written.matchups).toEqual([]);
    expect(written.races).toEqual([]);
  });
});
