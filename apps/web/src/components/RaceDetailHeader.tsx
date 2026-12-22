import type { Doc } from '@convex-generated/dataModel';

import { useUserDateFormat } from '@/lib/useUserDateFormat';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { RaceFlag } from './RaceFlag';
import { Pill } from './Pill';

interface RaceDetailHeaderProps {
  race: Doc<'races'>;
  isNextRace: boolean;
  resultsSummary?: {
    label: string;
    points: number;
    showResultsPendingBadge: boolean;
    scoredEventCount: number;
    totalEvents: number;
    allEventsScored: boolean;
    /**
     * Whether to show the viewer's own points. False when signed out, where
     * the total is always zero. The scoring progress either side of it is
     * public, so the summary itself still renders.
     */
    showViewerPoints: boolean;
  };
  /**
   * Weekend page only: one line on where the weekend is ("Qualifying in
   * 2d 4h", "Kimi Antonelli won"), from `weekendStatusLine`.
   */
  statusLine?: string | null;
}

export function RaceDetailHeader({
  race,
  isNextRace,
  resultsSummary,
  statusLine,
}: RaceDetailHeaderProps) {
  const { settings, formatDateLong, formatTime, formatTimeZoneAbbreviation } =
    useUserDateFormat();
  const countryCode = getCountryCodeForRace(race);

  // The race time is rendered in the viewer's own zone, which made
  // "Sun, Aug 23 · 1:00 PM" unreadable as a fact: no year on a page about a
  // race that has already run, and no way to tell whose clock it is. Both are
  // cheap to state, and the zone abbreviation is what removes the ambiguity.
  const viewerTimeZone =
    settings.timezone ??
    (typeof Intl === 'undefined'
      ? undefined
      : Intl.DateTimeFormat().resolvedOptions().timeZone);
  const timeZoneLabel = viewerTimeZone
    ? formatTimeZoneAbbreviation(race.raceStartAt, viewerTimeZone)
    : undefined;

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        {countryCode && <RaceFlag countryCode={countryCode} size="sm" />}
        <span className="gpp-mono text-xs font-medium tracking-wider text-white uppercase">
          {race.season} · Round {race.round}
          {isNextRace ? ' · Next race' : ''}
        </span>
      </div>
      <h1 className="mt-3 text-[clamp(1.75rem,5.6vw,4.75rem)] leading-[0.96] font-black tracking-display text-balance [overflow-wrap:anywhere] text-white uppercase italic">
        {race.name}
      </h1>
      <p className="mt-3 text-sm text-white/90" suppressHydrationWarning>
        {formatDateLong(race.raceStartAt)}
        {/* Spaces outside the hidden dot, so a screen reader still hears a
                break between the two parts. */}{' '}
        <span aria-hidden="true">·</span>{' '}
        <span className="gpp-mono">{formatTime(race.raceStartAt)}</span>
        {timeZoneLabel ? (
          <span className="gpp-mono"> {timeZoneLabel}</span>
        ) : null}
      </p>
      {statusLine ? (
        // The countdown is computed from the render time, so the server's
        // minute and the browser's can differ by one.
        <p
          className="mt-1 text-sm font-semibold text-white"
          suppressHydrationWarning
        >
          {statusLine}
        </p>
      ) : null}
      {resultsSummary && (
        <div
          data-testid="race-results-summary"
          className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1"
        >
          <div className="flex flex-wrap items-center gap-2">
            {resultsSummary.showViewerPoints ? (
              <span className="text-sm text-white/90">
                {resultsSummary.label}
              </span>
            ) : (
              <Pill
                tone={resultsSummary.allEventsScored ? 'success' : 'neutral'}
              >
                {resultsSummary.allEventsScored
                  ? 'All sessions scored'
                  : 'Results in progress'}
              </Pill>
            )}
            {resultsSummary.showResultsPendingBadge ? (
              <Pill tone="accent">Results pending</Pill>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
            {resultsSummary.showViewerPoints ? (
              <div className="gpp-mono text-lg leading-none font-medium text-accent">
                +{resultsSummary.points} pts
              </div>
            ) : null}
            {!resultsSummary.allEventsScored ? (
              <p className="gpp-mono text-xs text-white/90">
                {resultsSummary.scoredEventCount}/{resultsSummary.totalEvents}{' '}
                events scored
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
