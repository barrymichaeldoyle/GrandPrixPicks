import type { Doc } from '@convex-generated/dataModel';
import type { CSSProperties, ReactNode } from 'react';
import { Fragment } from 'react';

import { InlineLoader } from '@/components/InlineLoader';
import { Kerb } from '@/components/night/Kerb';
import type { PodiumDriver } from '@/components/RaceDetailHeader';
import { RaceDetailHeader } from '@/components/RaceDetailHeader';
import type { TabSwitchOption } from '@/components/TabSwitch';
import { TabSwitch } from '@/components/TabSwitch';
import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';

import type { SessionSchedule, ViewerState, WeekendStatus } from '../types';

/** Ties the session tablist to the region it swaps. */
const SESSION_PANEL_ID = 'race-session-panel';

/** Accent text is chartreuse, which a cream page cannot carry. */
const READING_VARS = {
  '--accent': 'var(--rd-head)',
  '--accent-hover': 'var(--rd-head)',
} as CSSProperties;

type RaceEventPageLayoutProps = {
  race: Doc<'races'>;
  viewer: ViewerState;
  isPredictionsLoading: boolean;
  weekendStatus: WeekendStatus;
  schedule: SessionSchedule;
  selectedSession: SessionType;
  onSelectedSessionChange: (session: SessionType) => void;
  sessionTabOptions: TabSwitchOption<SessionType>[];
  showSessionTabs: boolean;
  backLink?: ReactNode;
  leaderboardLink?: ReactNode;
  statusLine?: string | null;
  /** The race's first three, once it has a result. */
  podium?: readonly PodiumDriver[];
  /** The circuit, in the header until there is a podium. */
  picture?: ReactNode;
  /** The header's yellow button. Shown while the viewer has picks to make. */
  entry?: ReactNode;
  /** Every session, practice included, with its result or its time. */
  sessions?: ReactNode;
  liveScoring?: ReactNode;
  /** The viewer's points and place. */
  points?: ReactNode;
  /** The selected session before its result: the picks, and their Edit. */
  picks?: ReactNode;
  /** The selected session once it is scored. */
  results: ReactNode;
  /** Everyone's weekend, beside the viewer's own. */
  board?: ReactNode;
  /** How everyone picked each session that has locked. */
  allPicks?: ReactNode;
  startingGrid?: ReactNode;
  /** The weekend in a paragraph, from the published classifications. */
  report?: ReactNode;
  news?: ReactNode;
  /** The circuit piece and its map, or the older circuit guide. */
  track?: ReactNode;
  /** Pre-season testing and the standings, in the weeks before a race. */
  context?: ReactNode;
  /** The last thing on the page: pick now, or on to the next round. */
  closing?: ReactNode;
};

/**
 * One order for a race page on every day of its life; a section with nothing
 * to say is left out. The night (result, picks, grid) runs down to the first
 * kerb, and from there it is reading: the news, then the track.
 * See `docs/race-weekend-page.md`.
 */
export function RaceEventPageLayout({
  race,
  viewer,
  isPredictionsLoading,
  weekendStatus,
  schedule,
  selectedSession,
  onSelectedSessionChange,
  sessionTabOptions,
  showSessionTabs,
  backLink,
  leaderboardLink,
  statusLine,
  podium,
  picture,
  entry,
  sessions,
  liveScoring,
  points,
  picks,
  results,
  board,
  allPicks,
  startingGrid,
  report,
  news,
  track,
  context,
  closing,
}: RaceEventPageLayoutProps) {
  const { hasPredictions, hasPublishedResults, scoredEventCount } =
    weekendStatus;
  const hasAnyPicks = weekendStatus.hasAnyPicks ?? hasPredictions;
  const isLoading = !viewer.isAuthLoaded || isPredictionsLoading;
  const showPicks = !isLoading && Boolean(hasPublishedResults || picks);

  const bands = [
    report || news ? (
      <div
        key="news"
        className="mx-auto max-w-(--page-max) space-y-8 px-4 py-9 md:py-14"
      >
        {report}
        {news}
      </div>
    ) : null,
    track || context ? (
      <Fragment key="track">
        {track}
        {context ? (
          <div className="mx-auto max-w-(--page-max) space-y-10 px-4 pb-10 empty:hidden md:pb-14">
            {context}
          </div>
        ) : null}
      </Fragment>
    ) : null,
  ].filter((band) => band !== null);

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-(--page-max) px-4 pt-3 pb-12 md:pb-16">
        {(backLink || leaderboardLink) && (
          <div className="mb-3 flex items-center justify-between">
            {backLink ?? <span />}
            {leaderboardLink ?? <span />}
          </div>
        )}

        <RaceDetailHeader
          race={race}
          trackTimeZone={schedule.trackTimeZone}
          statusLine={statusLine}
          scored={
            hasPublishedResults
              ? {
                  count: scoredEventCount,
                  total: schedule.weekendSessions.length,
                }
              : undefined
          }
          podium={podium}
          picture={picture}
          entry={entry}
        />

        <div className="mt-6 md:mt-8">{sessions}</div>

        {liveScoring}

        {isLoading ? (
          // The testid is the race page's "still loading" signal for the e2e
          // helpers, which otherwise guess at whichever section a given race
          // state renders.
          <div className="py-8" data-testid="race-page-loading">
            <InlineLoader />
          </div>
        ) : null}

        {showPicks ? (
          <div
            className={`mt-14 grid items-start gap-x-12 gap-y-12 ${
              hasPublishedResults ? 'lg:grid-cols-2' : ''
            }`}
          >
            <div className="min-w-0">
              {points}
              <section
                aria-labelledby="session-picks"
                className={points ? 'mt-8' : ''}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2
                    id="session-picks"
                    className="night-title text-[2rem] whitespace-nowrap md:text-[2.75rem]"
                  >
                    {hasAnyPicks || picks ? 'Your picks' : 'Team-mate picks'}
                  </h2>
                  {showSessionTabs ? (
                    <TabSwitch
                      value={selectedSession}
                      onChange={onSelectedSessionChange}
                      options={sessionTabOptions}
                      ariaLabel="Picks by session"
                      panelId={SESSION_PANEL_ID}
                    />
                  ) : null}
                </div>
                <div
                  id={SESSION_PANEL_ID}
                  role={showSessionTabs ? 'tabpanel' : undefined}
                  aria-label={
                    showSessionTabs
                      ? `${SESSION_LABELS[selectedSession]} picks and results`
                      : undefined
                  }
                  tabIndex={showSessionTabs ? -1 : undefined}
                  className="mt-4"
                >
                  {schedule.isPublished(selectedSession)
                    ? results
                    : (picks ?? (
                        <p className="text-lg font-bold">No result yet</p>
                      ))}
                </div>
              </section>
            </div>
            {hasPublishedResults ? board : null}
          </div>
        ) : null}

        <div className="mt-14 empty:hidden">{allPicks}</div>
      </div>

      <div className="pb-12 empty:hidden md:pb-16">{startingGrid}</div>

      {bands.length > 0 ? <Kerb /> : null}
      {bands.map((band, index) => (
        // Two fixed slots; the order is the identity.
        // oxlint-disable-next-line react/no-array-index-key
        <Fragment key={index}>
          <div className="night-read" style={READING_VARS}>
            {band}
          </div>
          <Kerb />
        </Fragment>
      ))}

      {closing}
    </div>
  );
}
