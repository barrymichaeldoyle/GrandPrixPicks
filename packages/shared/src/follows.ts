/**
 * The suggested-follows "why" line, shared by web and mobile.
 *
 * Deliberately free of Convex types, like `practice.ts`: both apps generate
 * their own `api`, so the input is declared structurally and each caller
 * passes its own row from `follows.getSuggestedLeagueMembersToFollow`.
 */
export type FollowSuggestionReason = {
  mutualFollowerCount: number;
  mutualFollowers: Array<{ displayName: string }>;
  sharedLeagueNames: string[];
  sharedLeagueCount: number;
};

/**
 * Says why this person is worth following, strongest reason first.
 *
 * "Two people you follow follow them" beats "you are both in a league", so
 * mutuals win the line when there are any — and the backend ranks the whole
 * list that way too. Names are spelled out up to the point where they stop
 * being recognisable and start being a list.
 */
export function reasonText(user: FollowSuggestionReason): string {
  const { mutualFollowerCount, mutualFollowers } = user;

  if (mutualFollowerCount > 0) {
    const named = mutualFollowers.map((mutual) => mutual.displayName);
    const unnamed = mutualFollowerCount - named.length;

    if (named.length === 0) {
      return `Followed by ${mutualFollowerCount} ${mutualFollowerCount === 1 ? 'player' : 'players'} you follow`;
    }
    if (unnamed > 0) {
      const others = mutualFollowerCount - 1;
      return `Followed by ${named[0]} and ${others} ${others === 1 ? 'other' : 'others'} you follow`;
    }
    if (named.length === 1) {
      return `Followed by ${named[0]}`;
    }
    return `Followed by ${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
  }

  if (user.sharedLeagueNames.length > 0) {
    return `In ${user.sharedLeagueNames.join(' and ')}`;
  }
  return `In ${user.sharedLeagueCount} leagues with you`;
}

/**
 * A follow list's rows for this visit: the latest from the server, plus any
 * row that has dropped out of it since the list opened.
 *
 * The lists are live, so unfollowing someone from your own Following list
 * removed their row the instant the tap landed, with nothing to undo a slip.
 * Keeping the row (its button now reads Follow) makes the tap reversible, the
 * same as on a profile. Rows keep the order they were first seen in.
 */
export function keepSeenRows<T extends { _id: string }>(
  seen: readonly T[],
  latest: readonly T[],
): T[] {
  const latestById = new Map(latest.map((row) => [row._id, row]));
  const seenIds = new Set(seen.map((row) => row._id));
  return [
    ...seen.map((row) => latestById.get(row._id) ?? row),
    ...latest.filter((row) => !seenIds.has(row._id)),
  ];
}

/**
 * A follow-list row's place on the season board, worded like players-near-you
 * (`P3 · 147 pts`). Null for someone with no scored session this season.
 */
export function seasonStandingText(row: {
  seasonRank?: number;
  seasonPoints?: number;
}): string | null {
  if (row.seasonRank === undefined || row.seasonPoints === undefined) {
    return null;
  }
  return `P${row.seasonRank} · ${row.seasonPoints.toLocaleString('en-GB')} pts`;
}
