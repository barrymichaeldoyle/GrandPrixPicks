import type { Doc, Id } from '@convex-generated/dataModel';
import {
  DEFAULT_PICKS_USED_LINE,
  type DefaultApplied,
} from '@grandprixpicks/shared/ownPicks';
import { ArrowRight, Pencil } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Suspense, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { CalendarSubscribe } from '@/components/CalendarSubscribe';
import { DefaultPicksLabel } from '@/components/seasonPicks/DefaultPicksLabel';
import { H2HDuelFocusModal } from '@/components/H2HDuelFocusModal';
import { H2HDuelFormGuide } from '@/components/H2HDuelFormGuide';
import type { H2HMatchup } from '@/components/H2HMatchupGrid';
import { H2HPicksBar } from '@/components/H2HPicksBar';
import { PicksFocusOverlay } from '@/components/PicksFocusOverlay';
import { PicksFormActionRow } from '@/components/PicksSaveStatus';
import { PredictionForm } from '@/components/PredictionForm/PredictionForm';
import { SharePicksButton } from '@/components/SharePicksButton';
import { TopFivePicksBar } from '@/components/TopFivePicksBar';
import { UsernamePrompt } from '@/components/UsernamePrompt';
import { SESSION_LABELS } from '@/lib/sessions';
import { buildPicksMessageText, buildPicksSharePageUrl } from '@/lib/share';

import type { DashboardSessionState } from './dashboardState';
import { LazyH2HPredictionForm } from '@/components/LazyH2HPredictionForm';

/**
 * The label row above a picks bar keeps its height whether or not the session
 * is editable. The "Edit" button and the team-mate hint only exist on an open
 * session, so without a reserved slot every switch between a locked tab and an
 * open one moved both bars (and everything under them) by a few pixels. The
 * coarse-pointer floor matches the inline button's touch target for the same
 * reason.
 */
const PICKS_LABEL_ROW =
  'flex min-h-5 items-center justify-between gap-3 pointer-coarse:min-h-11';

export type SessionPicks = {
  top5: Id<'drivers'>[] | null;
  h2h: Record<string, Id<'drivers'>> | null;
};

/**
 * The saved prediction card, on the dashboard, for one session.
 *
 * Everything a player does with a finished card happens here rather than on the
 * race page: read it, switch which session you are reading, change one Top 5,
 * change one team-mate call. The race page is still linked for the full weekend
 * view, but it is no longer the only place picks can be edited, because sending
 * someone off the dashboard to change their mind is how a two-second edit turns
 * into a navigation.
 *
 * Scope is always this one session, and deliberately only that. The first save
 * cascades across the weekend (see DashboardWeekendPicks), so every session
 * starts from the same card and a player who never opens a tab is already done.
 * From there an edit means one session. There is no way to re-cascade: offering
 * one meant explaining scope on every edit, and the whole point of cascading
 * the first save is that scope is a question most players never have to answer.
 */
export function DashboardPicksSummary({
  raceId,
  raceSlug,
  raceName,
  session,
  picks,
  drivers,
  matchups,
  defaultApplied,
}: {
  raceId: Id<'races'>;
  raceSlug: string;
  raceName: string;
  session: DashboardSessionState;
  picks: SessionPicks;
  drivers: Doc<'drivers'>[];
  matchups: H2HMatchup[] | undefined;
  /** Which half of this session's picks a lock wrote from default picks. */
  defaultApplied?: DefaultApplied;
}) {
  const [top5OverlayOpen, setTop5OverlayOpen] = useState(false);
  const [h2hOverlayOpen, setH2HOverlayOpen] = useState(false);
  const [duelIndex, setDuelIndex] = useState<number | null>(null);

  const editable = session.canCreate || session.canEdit;
  const top5 = picks.top5 ?? [];
  const h2hSelections = picks.h2h ?? {};
  const h2hCalled = matchups
    ? matchups.filter((matchup) => h2hSelections[matchup._id]).length
    : 0;
  const h2hTotal = matchups?.length ?? 0;
  const h2hComplete = h2hTotal > 0 && h2hCalled === h2hTotal;

  const topFivePositions = Object.fromEntries(
    top5.map((driverId, index) => [driverId, index + 1]),
  );

  const sessionLabel = SESSION_LABELS[session.sessionType];
  const activeDuel =
    duelIndex === null ? null : (matchups?.[duelIndex] ?? null);
  // A session can be missing a card entirely: the cascade skips sessions that
  // were already locked when the picks were first submitted.
  const hasCard = top5.length > 0;

  const detail = summaryDetail({
    session,
    editable,
    hasCard,
    usedDefaults: Boolean(defaultApplied?.top5 || defaultApplied?.h2h),
  });

  // The share lives on the saved card because that is where a player is when
  // the picks are fresh and the group chat is one tap away. It stays until the
  // result is in: a locked Top 5 is still a challenge for the sessions that
  // have not run.
  const sharedDrivers = top5.flatMap((driverId) => {
    const driver = drivers.find((candidate) => candidate._id === driverId);
    return driver
      ? [{ code: driver.code, nationality: driver.nationality }]
      : [];
  });
  const share =
    hasCard &&
    !session.hasResult &&
    // Picks a lock wrote from defaults are not shared as the player's picks.
    !defaultApplied?.top5 &&
    sharedDrivers.length === 5 ? (
      <SharePicksButton
        text={buildPicksMessageText({
          raceName,
          sessionLabel,
          picks: sharedDrivers,
        })}
        url={buildPicksSharePageUrl({
          raceSlug,
          card: {
            variant: 'picks',
            session: session.sessionType,
            picks: sharedDrivers.map((driver) => driver.code),
          },
          source: 'share',
          campaign: 'share_picks',
        })}
        analyticsProps={{
          race_slug: raceSlug,
          session_type: session.sessionType,
          surface: 'dashboard',
        }}
      />
    ) : null;
  function renderInsight(matchup: H2HMatchup) {
    return (
      <H2HDuelFormGuide
        matchup={matchup}
        sessionType={session.sessionType}
        raceId={raceId}
      />
    );
  }
  const action =
    !hasCard && editable ? (
      <Button
        size="sm"
        variant="primary"
        onClick={() => setTop5OverlayOpen(true)}
      >
        Make {sessionLabel.toLowerCase()} picks
      </Button>
    ) : session.hasResult ? (
      <Button asChild size="sm" variant="secondary" rightIcon={ArrowRight}>
        <Link
          to="/races/$raceSlug"
          params={{ raceSlug }}
          search={{ from: 'home', session: session.sessionType }}
        >
          View results
        </Link>
      </Button>
    ) : null;

  return (
    <div data-testid="dashboard-picks-summary">
      {/* Nothing at all in the usual case. This row held a heading ("Your
          qualifying picks") over a status line ("Saved. Change anything here
          until this session locks."), and on a saved, open session both were
          describing what the rest of the card already shows: the tab row says
          which session and when it locks, "Edit" says the Top 5 can change, and
          the duel chips are tappable. `summaryDetail` now returns null for the
          states something else speaks for, and the row goes with it rather than
          collapsing to an empty 0px flex box above a 20px margin. */}
      {detail || action ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {detail ? (
            <p className="min-w-0 text-sm text-text-muted">{detail}</p>
          ) : null}
          {/* `ml-auto` rather than relying on `justify-between`: with no status
              line the button is the only child and would sit on the left. */}
          {action ? <div className="ml-auto">{action}</div> : null}
        </div>
      ) : null}

      {hasCard ? (
        <>
          <div>
            <div className={PICKS_LABEL_ROW}>
              {/* A default is labelled as one and never called "your" Top 5:
                  the player did not pick it for this session. */}
              {defaultApplied?.top5 ? (
                <p className="flex items-center gap-2 text-xs font-medium text-text-muted">
                  Top 5
                  <DefaultPicksLabel />
                </p>
              ) : (
                <p className="text-xs font-medium text-text-muted">
                  Your Top 5
                </p>
              )}
              {share || editable ? (
                <div className="flex items-center gap-3">
                  {share}
                  {editable ? (
                    <Button
                      variant="text"
                      size="inline"
                      leftIcon={Pencil}
                      onClick={() => setTop5OverlayOpen(true)}
                      data-testid="summary-edit-top5"
                    >
                      Edit
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
            {/* The cells open the same editor "Edit" does. The duel chips
                below have always been tappable, so a Top 5 that looked
                identical and did nothing read as the locked half of the
                card. */}
            <TopFivePicksBar
              picks={top5}
              drivers={drivers}
              onEdit={editable ? () => setTop5OverlayOpen(true) : undefined}
            />
          </div>

          <div className="mt-5">
            <div className={PICKS_LABEL_ROW}>
              {/* No tick. Top 5 never had one (it is always five drivers or
                  the card does not render), so a tick here read as the two
                  halves being graded on different scales. Whether the duels are
                  finished is already the whole point of the hint opposite. */}
              <p className="flex items-center gap-2 text-xs font-medium text-text-muted">
                Team-mate picks
                {defaultApplied?.h2h ? <DefaultPicksLabel /> : null}
              </p>
              {/* A hint, not a heading: quiet, and on the row it belongs to. */}
              {editable && h2hTotal > 0 ? (
                <p className="text-xs text-text-muted">
                  {h2hComplete
                    ? 'Tap one to change it'
                    : `${h2hTotal - h2hCalled} left to pick`}
                </p>
              ) : null}
            </div>
            {matchups === undefined ? (
              <div
                className="mt-2 h-7 animate-pulse rounded-sm bg-surface-muted"
                aria-hidden
              />
            ) : (
              <H2HPicksBar
                matchups={matchups}
                selections={h2hSelections}
                onSelectIndex={editable ? setDuelIndex : undefined}
                testId="summary-h2h-bar"
                tone="quiet"
              />
            )}
            {editable && matchups && !h2hComplete ? (
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setH2HOverlayOpen(true)}
                  data-testid="summary-finish-h2h"
                >
                  {h2hCalled === 0
                    ? 'Make your team-mate picks'
                    : 'Finish team-mate picks'}
                </Button>
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      <PicksFocusOverlay
        open={top5OverlayOpen}
        onClose={() => setTop5OverlayOpen(false)}
        title="Your Top 5"
        subtitle={`${sessionLabel} only`}
      >
        <div className="pb-4 sm:pb-0">
          <PredictionForm
            raceId={raceId}
            sessionType={session.sessionType}
            initialDrivers={drivers}
            existingPicks={picks.top5 ?? undefined}
            hidePicksHeading
            inlineSaveStatus
            enableNavigationBlocker={false}
            // No `onSuccess` close. This card is already saved, so every write
            // in here is a background auto-save of an edit, and letting one
            // close the overlay meant the screen vanished mid-swap: drag a
            // driver, pause, and the debounce fired the exit for you. Leaving
            // is the player's move and theirs only.
            //
            // Matches the weekend card's overlay. Without it this one ended on
            // a disabled "Saved" button: the picks were safe, but the only way
            // out was the X in the corner, so the state that means "you're
            // finished" looked like the state that means "this is broken".
            renderActionArea={({ complete, saveState, saveNow }) => (
              <PicksFormActionRow
                complete={complete}
                saveState={saveState}
                primaryLabel="Done"
                primaryTestId="summary-top5-done"
                showSaveStatus={false}
                onPrimary={async () => {
                  // Flush first: an edit made in the last second is still
                  // sitting behind the debounce, and closing unmounts the
                  // form that owns the timer.
                  await saveNow();
                  setTop5OverlayOpen(false);
                }}
              />
            )}
          />
        </div>
      </PicksFocusOverlay>

      <PicksFocusOverlay
        open={h2hOverlayOpen}
        onClose={() => setH2HOverlayOpen(false)}
        title="Team-mate picks"
        subtitle={`${sessionLabel} only`}
      >
        {matchups ? (
          <Suspense fallback={<div className="h-40" aria-busy />}>
            <LazyH2HPredictionForm
              // A half-called card opens as an empty one on purpose. Resuming
              // mid-sequence drops the player on battle four of eleven with no
              // account of the three behind it, and the calls it skips are
              // exactly the ones they stopped to think about. Eleven quick
              // questions from the top is the shape this flow is good at, and
              // re-answering three is cheaper than wondering what they were.
              // A single call they want to revisit has its own duel modal.
              existingPicks={h2hComplete ? (picks.h2h ?? undefined) : undefined}
              raceId={raceId}
              sessionType={session.sessionType}
              matchups={matchups}
              topFivePositions={topFivePositions}
              onSuccess={() => setH2HOverlayOpen(false)}
              // Eleven stacked rows in a full-screen takeover is a scroll, not
              // a decision.
              layout="sequential"
              renderInsight={renderInsight}
            />
          </Suspense>
        ) : null}
      </PicksFocusOverlay>

      {/* A saved, still-open card is when a reminder for the next one is
          worth offering: the player has just shown they will play. */}
      {hasCard && !session.hasResult ? (
        <UsernamePrompt surface="dashboard">
          <CalendarSubscribe surface="dashboard" />
        </UsernamePrompt>
      ) : null}

      <H2HDuelFocusModal
        open={activeDuel !== null}
        onClose={() => setDuelIndex(null)}
        raceId={raceId}
        sessionType={session.sessionType}
        matchup={activeDuel}
        selectedDriverId={
          activeDuel ? h2hSelections[activeDuel._id] : undefined
        }
        topFivePositions={topFivePositions}
        renderInsight={renderInsight}
      />
    </div>
  );
}

/**
 * The panel's status line, or null when the card already says it.
 *
 * Null is the common case, and deliberately so. Every state a player can act on
 * has a control that states it better than a sentence can: an unsaved session
 * has a "Make picks" button, unfinished duels have a count and a "Finish"
 * button, and a saved open session has "Edit", tappable chips and a countdown
 * in the tab row above. Writing "Saved. Change anything here until this session
 * locks." underneath all of that is narration.
 *
 * What survives is the states with nothing else to speak for them: a locked
 * session, where the only remaining question is when points arrive, and a
 * scored one, where the bars below are the picks rather than the results and a
 * reader should not have to work that out.
 *
 * A locked session the lock filled from default picks says so: "Locked in"
 * would claim the player picked it. The label beside each half says which.
 */
function summaryDetail({
  session,
  editable,
  hasCard,
  usedDefaults,
}: {
  session: DashboardSessionState;
  editable: boolean;
  hasCard: boolean;
  usedDefaults: boolean;
}): string | null {
  if (!hasCard) {
    return editable ? null : 'This session locked before you picked for it.';
  }
  if (session.hasResult) {
    return null;
  }
  if (!editable) {
    return usedDefaults
      ? DEFAULT_PICKS_USED_LINE
      : 'Locked in. Points land once the results are published.';
  }
  return null;
}
