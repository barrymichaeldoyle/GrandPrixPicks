import type { Id } from '@convex-generated/dataModel';
import { inferH2HPicks } from '@grandprixpicks/shared/h2hInference';

import { picksSignature } from './picksSignature';

type MatchupShape = {
  _id: string;
  driver1: { _id: string };
  driver2: { _id: string };
};

/** Driver ids in Top 5 order, from the slot-per-driver map. */
export function topFiveOrder(
  positions: Record<string, number | undefined> | undefined,
): string[] {
  if (!positions) {
    return [];
  }
  return Object.entries(positions)
    .filter((entry): entry is [string, number] => entry[1] !== undefined)
    .sort((a, b) => a[1] - b[1])
    .map(([driverId]) => driverId);
}

/**
 * What the team-mate form shows and whether it is worth saving, derived from
 * the calls the player made (`explicitPicks`) and the ones their Top 5 answers.
 *
 * Duels the Top 5 answers are layered underneath at render rather than copied
 * into the player's picks, so they keep following the Top 5 until the player
 * taps one, and a draft only ever holds what the player actually chose.
 */
export function deriveH2HSelection({
  matchups,
  explicitPicks,
  topFivePositions,
  existingPicks,
  persistedSignature,
}: {
  matchups: readonly MatchupShape[];
  explicitPicks: Record<string, Id<'drivers'>>;
  topFivePositions: Record<string, number | undefined> | undefined;
  existingPicks: Record<string, Id<'drivers'>> | undefined;
  /** Signature of the picks last known to be on the server. */
  persistedSignature: string;
}) {
  const inferredPicks = inferH2HPicks(
    matchups.map((matchup) => ({
      matchupId: matchup._id,
      driver1Id: matchup.driver1._id,
      driver2Id: matchup.driver2._id,
    })),
    topFiveOrder(topFivePositions),
  ) as Record<string, Id<'drivers'>>;
  const selections: Record<string, Id<'drivers'>> = {
    ...inferredPicks,
    ...explicitPicks,
  };
  /** Duels currently showing the Top 5's answer rather than a tap. */
  const inferredMatchupIds = new Set(
    Object.keys(inferredPicks).filter((id) => !(id in explicitPicks)),
  );

  const totalMatchups = matchups.length;
  const selectedCount = matchups.filter(
    (matchup) => selections[matchup._id] !== undefined,
  ).length;
  const allSelected = totalMatchups > 0 && selectedCount === totalMatchups;
  const selectionsSignature = picksSignature(selections);
  const explicitSignature = picksSignature(explicitPicks);
  const savedCount = existingPicks ? Object.keys(existingPicks).length : 0;
  const isFirstEntry = savedCount === 0;
  const hasChanges = selectionsSignature !== persistedSignature;
  /**
   * Whether the player has done anything worth keeping. Calls filled in from
   * the Top 5 are re-derived on every open, so on their own they are neither a
   * draft to restore nor unsaved work to warn about.
   */
  const hasPlayerChanges = explicitSignature !== persistedSignature;
  const isUnchangedFromSaved = Boolean(
    allSelected &&
    !hasChanges &&
    ((existingPicks && savedCount === totalMatchups) ||
      (isFirstEntry &&
        persistedSignature === selectionsSignature &&
        persistedSignature !== picksSignature({}))),
  );

  return {
    selections,
    inferredMatchupIds,
    inferredCount: inferredMatchupIds.size,
    totalMatchups,
    selectedCount,
    allSelected,
    selectionsSignature,
    isFirstEntry,
    hasChanges,
    hasPlayerChanges,
    isUnchangedFromSaved,
  };
}
