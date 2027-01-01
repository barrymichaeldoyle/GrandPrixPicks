import { api } from '@convex-generated/api';
import { seasonPicksLockAt } from '@grandprixpicks/shared/seasonPicks';
import { selectionsByTeam } from '@grandprixpicks/shared/seasonPicksGrid';
import { SEASON_PICKS_TOP5_TITLE } from '@grandprixpicks/shared/seasonPicksSurfaces';
import { useEffect, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { InlineLoader } from '@/components/InlineLoader';
import { PicksFocusOverlay } from '@/components/PicksFocusOverlay';
import { PicksEditor } from '@/components/seasonPicks/PicksEditor';
import { useClerkRuntimeControl } from '@/integrations/clerk/runtime-control';
import { useQuery } from '@/integrations/convex/query';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { formatDateLong, formatTime } from '@/lib/date';
import {
  loadPredictionDraft,
  savePredictionDraft,
  setPendingSubmit,
} from '@/lib/predictionDrafts';
import {
  seasonPicksDraftKey,
  type WebSeasonPicksDraft,
} from '@/lib/seasonPicksDraft';

/**
 * "Make your season picks" for a signed-out visitor, in `OffSeasonHero` while
 * season picks are open.
 *
 * It used to be a sign-in button, so a visitor had to make an account before
 * seeing a single pick. Now they make the picks first, in the same overlay
 * and editor as the dashboard card, and the save asks for an email the way a
 * weekend card does: the draft is kept in `localStorage`, flagged for
 * submission, and `PendingPickSubmitter` saves it once they are signed in.
 * They land on the dashboard, where the season picks card shows what they
 * picked.
 *
 * The grid is read only once the overlay opens, so the landing page's first
 * paint does not wait on it.
 */
export function GuestSeasonPicks({ season }: { season: number }) {
  const { requestPickSaveSignIn } = useClerkRuntimeControl();
  const [open, setOpen] = useState(false);
  // Read when the overlay opens, so a visitor who closed it and came back
  // finds what they had, and one who never saved starts empty.
  const [draft, setDraft] = useState<WebSeasonPicksDraft | null>(null);
  const grid = useQuery(
    api.seasonPicks.getSeasonPicksGrid,
    open ? { season, scope: 'season_picks' } : 'skip',
  );
  const draftKey = seasonPicksDraftKey(season);
  const lockAt = seasonPicksLockAt(season);

  function start() {
    setDraft(loadPredictionDraft<WebSeasonPicksDraft>(draftKey));
    setOpen(true);
    captureAnalyticsEvent('season_picks_editor_opened', {
      season,
      signed_in: false,
      surface: 'landing',
    });
  }

  return (
    <>
      <Button
        type="button"
        size="lg"
        className="w-full sm:w-auto"
        data-page-cta="true"
        data-testid="guest-season-picks-start"
        onClick={start}
      >
        Make your season picks
      </Button>

      <PicksFocusOverlay
        open={open}
        onClose={() => setOpen(false)}
        title={`${season} season picks`}
        subtitle={
          lockAt === null
            ? undefined
            : `Locks ${formatDateLong(lockAt)}, ${formatTime(lockAt)}`
        }
      >
        <div className="pb-4 text-left sm:pb-0">
          {grid === undefined ? (
            <GridLoading />
          ) : (
            <PicksEditor
              id="guest-season-picks"
              grid={grid}
              initialTopFive={draft?.topFive ?? []}
              initialSelections={selectionsByTeam(draft?.teammatePicks ?? [])}
              top5Title={SEASON_PICKS_TOP5_TITLE}
              saveLabel="Save season picks"
              saveNote="Free with an email."
              errorMessage="Your season picks weren’t saved. Try again."
              onCancel={() => setOpen(false)}
              onSave={async (topFive, teammatePicks) => {
                savePredictionDraft<WebSeasonPicksDraft>(draftKey, {
                  topFive,
                  teammatePicks,
                  updatedAt: new Date().toISOString(),
                });
                setPendingSubmit(draftKey, 'landing_season_picks');
                captureAnalyticsEvent('season_picks_signin_prompted', {
                  season,
                  surface: 'landing',
                });
                setOpen(false);
                requestPickSaveSignIn();
              }}
            />
          )}
        </div>
      </PicksFocusOverlay>
    </>
  );
}

/** Long enough that only a connection in trouble sees the message. */
const STALLED_AFTER_MS = 10_000;

function GridLoading() {
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setStalled(true), STALLED_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <InlineLoader label="Loading the grid" />
      <div role="status" className="text-center">
        {stalled ? (
          <>
            <p className="mb-4 font-bold">
              The drivers haven’t loaded. Check your connection.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => window.location.reload()}
            >
              Reload
            </Button>
          </>
        ) : null}
      </div>
    </>
  );
}
