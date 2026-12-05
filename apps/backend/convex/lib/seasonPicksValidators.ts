import { v } from 'convex/values';

/**
 * Validators shared by the schema (`seasonPicks`, `defaultPicks`) and the
 * functions in `seasonPicks.ts` and `defaultPicks.ts`, so a stored row and the
 * payload a client receives cannot drift apart.
 */

/**
 * One team's duel in a season pick or a default pick: who the player backs,
 * and who that driver's team-mate was when they chose. The team-mate is what
 * lets a default follow a seat after a lineup change (`defaultPicks.ts`).
 */
export const teammatePickValidator = v.object({
  team: v.string(),
  driverId: v.id('drivers'),
  teammateId: v.id('drivers'),
});

/** What a client sends for a duel: the team-mate is filled in server-side. */
export const teammateChoiceValidator = v.object({
  team: v.string(),
  driverId: v.id('drivers'),
});

/**
 * Where a stored pick came from, when it is not the player's own save. Only
 * `'default'` exists: a session's lock wrote the player's default picks
 * (`defaultPicks.ts`). A pick the player saved has no `source`.
 */
export const pickSourceValidator = v.literal('default');

/** How a player's default picks were made. */
export const defaultPicksSourceValidator = v.union(
  v.literal('season_picks'),
  v.literal('first_weekend'),
  v.literal('manual'),
);

export const sessionTypeValidator = v.union(
  v.literal('quali'),
  v.literal('sprint_quali'),
  v.literal('sprint'),
  v.literal('race'),
);

/** `lib/seasonPicks.ts` `SeasonPickScore`. */
export const seasonPickScoreValidator = v.object({
  points: v.number(),
  topFivePoints: v.number(),
  topFiveBreakdown: v.array(
    v.object({
      driverId: v.id('drivers'),
      predictedPosition: v.number(),
      actualPosition: v.union(v.number(), v.null()),
      points: v.number(),
    }),
  ),
  teammatePoints: v.number(),
  teammateResults: v.array(
    v.object({
      team: v.string(),
      driverId: v.id('drivers'),
      teammateId: v.id('drivers'),
      correct: v.boolean(),
    }),
  ),
});
