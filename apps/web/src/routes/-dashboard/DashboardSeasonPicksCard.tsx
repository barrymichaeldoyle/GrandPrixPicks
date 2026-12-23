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
import { weekendCardShell } from '@/components/WeekendCardSkeleton';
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
  leading,
  serverNow,
}: {
  seasonPicks: MySeasonPicks;
  grid: SeasonGrid;
  leading: boolean;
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
      className={weekendCardShell(leading)}
      aria-labelledby="dashboard-season-picks-title"
      data-testid="dashboard-season-picks-card"
    >
      <div className="broadcast-field flex items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <h2
            id="dashboard-season-picks-title"
            className="text-base leading-tight font-extrabold tracking-tight text-white uppercase italic min-[420px]:text-xl sm:text-2xl"
          >
            {picks ? `Your ${season} season picks` : `${season} season picks`}
          </h2>
          <p
            className="mt-2 text-xs font-medium text-white min-[420px]:text-sm"
            data-testid="season-picks-lock"
            suppressHydrationWarning
          >
            {open ? `Locks ${lockLabel}` : `Locked ${lockLabel}`}
          </p>
        </div>
        {open && picks ? (
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0 border-white/50 px-3! text-white"
            leftIcon={Pencil}
            onClick={startEditing}
            data-testid="season-picks-edit"
          >
            Edit
          </Button>
        ) : null}
      </div>

      <div className="border-t border-border p-4 sm:p-5">
        {picks ? (
          <PicksSummary
            grid={grid}
            topFive={picks.topFive}
            selections={selectionsByTeam(picks.teammatePicks)}
            top5Title={SEASON_PICKS_TOP5_TITLE}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-muted">
              Pick the championship Top 5 and who finishes ahead at each team.
            </p>
            <Button
              size="md"
              rightIcon={ArrowRight}
              className="w-full sm:w-fit"
              variant="primary"
              onClick={startEditing}
              data-testid="season-picks-start"
            >
              Make your season picks
            </Button>
          </div>
        )}
      </div>

      {!open ? (
        <div className="border-t border-border px-4 py-3 sm:px-5">
          <Link
            to="/leaderboard"
            search={{ time: 'season_picks' }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent-hover pointer-coarse:min-h-11"
          >
            Season picks board
            <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
        </div>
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
