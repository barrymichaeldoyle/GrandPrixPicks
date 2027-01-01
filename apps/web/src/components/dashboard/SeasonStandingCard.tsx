import { api } from '@convex-generated/api';
import type { FunctionReturnType } from 'convex/server';
import { ArrowRight } from 'lucide-react';
import { Link } from '@tanstack/react-router';

import { formatPts } from '@/lib/points';
import { InlineLoader } from '@/components/InlineLoader';

type SeasonLeaderboard = FunctionReturnType<
  typeof api.leaderboards.getCombinedSeasonLeaderboard
>;

export function SeasonStandingCard({
  leaderboard,
  hideWhenEmpty = false,
}: {
  leaderboard: SeasonLeaderboard | undefined;
  /**
   * Render nothing until the viewer has a rank, instead of the placeholder.
   *
   * For the mobile stack, where these cards are a vertical run below the picks
   * card rather than a column beside it. "Your rank appears after your first
   * scored session" is a fair thing to say in a rail that would otherwise be
   * empty, and a wasted screen on a phone. See `LatestResultCard`.
   */
  hideWhenEmpty?: boolean;
}) {
  if (leaderboard === undefined) {
    // Same reasoning as `LatestResultCard`: no skeleton for a card that may
    // never appear, so nothing below it moves.
    if (hideWhenEmpty) {
      return null;
    }

    return (
      <div className="night-panel overflow-hidden p-4">
        <SeasonStandingHeading />
        <InlineLoader
          label="Loading your season standing"
          className="mt-3 h-10"
          size="sm"
        />
        <SeasonStandingLink />
      </div>
    );
  }

  const entry = leaderboard.viewerEntry;
  if (!entry && hideWhenEmpty) {
    return null;
  }

  // No Top 5 / H2H split. One standing is the thing a player has: the season
  // leaderboard stopped separating the two, and a rank in H2H alone is not a
  // number anyone came here for. The full breakdown lives on the leaderboard.
  return (
    <div className="night-panel overflow-hidden p-4">
      <SeasonStandingHeading />
      {entry ? (
        <>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-4xl font-black tracking-tight text-accent">
                P{entry.rank}
              </p>
              <p className="text-sm text-text-muted">
                of {leaderboard.totalCount} players
              </p>
            </div>
            <p className="text-lg font-black text-text">
              {formatPts(entry.points)}
            </p>
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm text-text-muted">
          Your rank appears after your first scored session.
        </p>
      )}
      <SeasonStandingLink />
    </div>
  );
}

function SeasonStandingHeading() {
  return (
    <div className="flex items-center gap-2">
      <h2 className="text-lg font-black text-text">Season standing</h2>
    </div>
  );
}

function SeasonStandingLink() {
  return (
    <Link
      to="/leaderboard"
      // 17px of text is a fine mouse target and a poor thumb one. On coarse
      // pointers the row grows to the 44px touch target and the top margin
      // gives most of it back, so the card keeps its spacing.
      className="gpp-touch-target mt-4 inline-flex items-center gap-1 text-sm font-bold text-accent hover:text-accent-hover pointer-coarse:mt-2 pointer-coarse:min-h-11"
    >
      View leaderboard
      <ArrowRight className="h-3 w-3" aria-hidden />
    </Link>
  );
}
