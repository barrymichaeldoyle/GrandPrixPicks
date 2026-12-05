import {
  defaultSeasonPicksSeason,
  SEASON_PICKS_ANNOUNCED,
  seasonPicksLockAt,
} from '@grandprixpicks/shared/seasonPicks';
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

/**
 * Whether season picks and default picks may be shown, for components.
 *
 * The value is `SEASON_PICKS_ANNOUNCED` (`@grandprixpicks/shared/seasonPicks`)
 * and nothing in the app overrides it. The provider exists so a test or a
 * Storybook story can render the announced state while the flag is still off;
 * nothing outside those may mount it.
 *
 * Route loaders, which run outside React, read the constant directly.
 */
const SeasonPicksAnnouncedContext = createContext<boolean>(
  SEASON_PICKS_ANNOUNCED,
);

export function SeasonPicksAnnouncedProvider({
  announced,
  children,
}: {
  announced: boolean;
  children: ReactNode;
}) {
  return (
    <SeasonPicksAnnouncedContext.Provider value={announced}>
      {children}
    </SeasonPicksAnnouncedContext.Provider>
  );
}

export function useSeasonPicksAnnounced(): boolean {
  return useContext(SeasonPicksAnnouncedContext);
}

/**
 * Whether `/leaderboard` offers the season picks board: once announced, and
 * from the lock of the season it is about. Before the lock nobody's picks are
 * public (`docs/season-picks.md`, "Privacy"), so the board would be empty.
 */
export function seasonPicksBoardVisible(
  announced: boolean,
  now: number,
): boolean {
  if (!announced) {
    return false;
  }
  const season = defaultSeasonPicksSeason(now);
  const lockAt = season === null ? null : seasonPicksLockAt(season);
  return lockAt !== null && now >= lockAt;
}
