import { api } from '@convex-generated/api';
import { SEASON_PICKS_TOP5_TITLE } from '@grandprixpicks/shared/seasonPicksSurfaces';
import { selectionsByTeam } from '@grandprixpicks/shared/seasonPicksGrid';
import { Link } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { ArrowRight, Pencil } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { PicksFocusOverlay } from '@/components/PicksFocusOverlay';
import type { SeasonGrid } from '@/components/seasonPicks/grid';
import { PicksEditor } from '@/components/seasonPicks/PicksEditor';
import { PicksSummary } from '@/components/seasonPicks/PicksSummary';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { formatDateLong, formatTime } from '@/lib/date';
import { useIsBefore } from '@/lib/testing/now';

export type MySeasonPicks = NonNullable<
  FunctionReturnType<typeof api.seasonPicks.getMySeasonPicks>
>;

/**
 * Season picks on the dashboard (`docs/season-picks.md`): make them, edit them
 * until the lock, and read them back after it.
 *
 * Shown only once season picks are announced (`useSeasonPicksAnnounced`);
 * `DashboardPage` decides that and where the card sits. Picking happens in the
 * same full-screen overlay the weekend card uses, in the same two steps.
 *
 * `serverNow` seeds the lock check so the server render and hydration agree;
 * the clock then takes over, so a card left open over the lock turns
 * read-only without a reload.
 */
export function DashboardSeasonPicksCard({
  seasonPicks,
  grid,
  serverNow,
}: {
  seasonPicks: MySeasonPicks;
  grid: SeasonGrid;
  serverNow?: number;
}) {
  const save = useMutation(api.seasonPicks.saveMySeasonPicks);
  const [editing, setEditing] = useState(false);
  const open = useIsBefore(seasonPicks.lockAt, serverNow);
  const picks = seasonPicks.picks;
  const { season, lockAt } = seasonPicks;

  if (!open && !picks) {
    return null;
  }

  const lockLabel = `${formatDateLong(lockAt)}, ${formatTime(lockAt)}`;

  function startEditing() {
    setEditing(true);
    captureAnalyticsEvent('season_picks_editor_opened', {
      season,
      signed_in: true,
      surface: 'dashboard',
      has_picks: picks !== null,
    });
  }

  return (
    <section
      className="pb-8 text-center md:pb-4"
      aria-labelledby="dashboard-season-picks-title"
      data-testid="dashboard-season-picks-card"
    >
      <h2
        id="dashboard-season-picks-title"
        className="gpp-display-h2 text-text"
      >
        {picks ? `Your ${season} season picks` : `${season} season picks`}
      </h2>
      <p
        className="mt-2 text-base font-bold text-text-muted"
        data-testid="season-picks-lock"
        suppressHydrationWarning
      >
        {open ? `Locks ${lockLabel}` : `Locked ${lockLabel}`}
      </p>

      {picks ? (
        <div className="mt-6">
          <PicksSummary
            grid={grid}
            topFive={picks.topFive}
            selections={selectionsByTeam(picks.teammatePicks)}
            top5Title={SEASON_PICKS_TOP5_TITLE}
            big
          />
          {open ? (
            <Button
              variant="secondary"
              size="sm"
              className="mt-5"
              leftIcon={Pencil}
              onClick={startEditing}
              data-testid="season-picks-edit"
            >
              Edit
            </Button>
          ) : null}
        </div>
      ) : (
        <Button
          size="lg"
          className="mt-6 w-full max-w-md px-3!"
          variant="primary"
          onClick={startEditing}
          data-testid="season-picks-start"
        >
          Make your season picks
        </Button>
      )}

      {!open ? (
        <Link
          to="/leaderboard"
          search={{ time: 'season_picks' }}
          className="night-link mt-4 inline-flex min-h-11 items-center gap-1 text-base"
        >
          Season picks board
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : null}

      <PicksFocusOverlay
        open={editing && open}
        onClose={() => setEditing(false)}
        title={`${season} season picks`}
        subtitle={`Locks ${lockLabel}`}
      >
        <div className="pb-4 sm:pb-0">
          <PicksEditor
            id="season-picks"
            grid={grid}
            initialTopFive={picks?.topFive ?? []}
            initialSelections={selectionsByTeam(picks?.teammatePicks ?? [])}
            top5Title={SEASON_PICKS_TOP5_TITLE}
            saveLabel="Save season picks"
            errorMessage="Your season picks weren’t saved. Try again."
            onCancel={() => setEditing(false)}
            onSave={async (topFive, teammatePicks) => {
              await save({ season, topFive, teammatePicks });
              captureAnalyticsEvent('season_picks_saved', {
                season,
                surface: 'dashboard',
                after_sign_in: false,
              });
              setEditing(false);
            }}
          />
        </div>
      </PicksFocusOverlay>
    </section>
  );
}
