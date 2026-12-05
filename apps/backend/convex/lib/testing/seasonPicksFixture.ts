import { pairingsForRound } from '@grandprixpicks/shared/teams';

import type { Doc, Id } from '../../_generated/dataModel';
import type { MutationCtx } from '../../_generated/server';

/**
 * Database fixtures for `seasonPicks.test.ts` and `defaultPicks.test.ts`: a
 * roster holding a season's declared round-1 grid plus extra drivers, and
 * players. Writes only what a test asks for; nothing here seeds a real season.
 */

export async function insertRoster(
  ctx: MutationCtx,
  season: number,
  extraCodes: string[] = [],
): Promise<Record<string, Id<'drivers'>>> {
  const codes = [
    ...pairingsForRound(1, season).flatMap((p) => [
      p.driver1Code,
      p.driver2Code,
    ]),
    ...extraCodes,
  ];
  const ids: Record<string, Id<'drivers'>> = {};
  for (const code of codes) {
    ids[code] = await ctx.db.insert('drivers', {
      code,
      displayName: `Driver ${code}`,
      createdAt: 0,
      updatedAt: 0,
    });
  }
  return ids;
}

export async function insertPlayer(
  ctx: MutationCtx,
  name: string,
): Promise<Id<'users'>> {
  return await ctx.db.insert('users', {
    clerkUserId: name,
    username: name,
    createdAt: 0,
    updatedAt: 0,
  });
}

export async function insertRace(
  ctx: MutationCtx,
  fields: Pick<
    Doc<'races'>,
    'season' | 'round' | 'slug' | 'status' | 'predictionLockAt'
  > &
    Partial<Doc<'races'>>,
): Promise<Id<'races'>> {
  return await ctx.db.insert('races', {
    name: `Round ${fields.round}`,
    raceStartAt: fields.predictionLockAt,
    createdAt: 0,
    updatedAt: 0,
    ...fields,
  });
}

/** h2hMatchups rows for a round's declared pairings, as `seed:applyLineup` would. */
export async function insertMatchups(
  ctx: MutationCtx,
  season: number,
  drivers: Record<string, Id<'drivers'>>,
  pairings: Array<{
    team: string;
    driver1Code: string;
    driver2Code: string;
    fromRound: number;
    toRound?: number;
  }>,
): Promise<Record<string, Id<'h2hMatchups'>>> {
  const ids: Record<string, Id<'h2hMatchups'>> = {};
  for (const pairing of pairings) {
    ids[`${pairing.team}:${pairing.fromRound}`] = await ctx.db.insert(
      'h2hMatchups',
      {
        season,
        team: pairing.team,
        driver1Id: drivers[pairing.driver1Code],
        driver2Id: drivers[pairing.driver2Code],
        fromRound: pairing.fromRound,
        toRound: pairing.toRound,
        createdAt: 0,
        updatedAt: 0,
      },
    );
  }
  return ids;
}
