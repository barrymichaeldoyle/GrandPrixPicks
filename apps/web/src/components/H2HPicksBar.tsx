import type { CSSProperties } from 'react';

import { teamCode } from '@grandprixpicks/shared/teamCode';

import { displayTeamName } from '@/lib/display';

import type { H2HDriver, H2HMatchup } from './H2HMatchupGrid';
import { plateStyle } from './night/plateStyle';

/**
 * Every team-mate call at a glance. As plates, each is a team-colour code: the
 * driver you picked, or the team's code (MCL) in a dashed cell while the
 * battle is open. As `pips` it is only progress: yellow is the battle on
 * screen, cream is answered. Either way each one is the way back into its
 * battle, so the picker and the finished card share one component.
 */
export function H2HPicksBar({
  matchups,
  selections,
  activeIndex = -1,
  inferredMatchupIds,
  onSelectIndex,
  ariaLabel = 'Team-mate picks',
  className = '',
  testId = 'h2h-picks-bar',
  tone = 'fill',
}: {
  matchups: H2HMatchup[];
  selections: Record<string, H2HDriver['_id'] | undefined>;
  /** Cell currently being asked about, or -1 when nothing is. */
  activeIndex?: number;
  /**
   * Calls filled in from the Top 5. They read quieter than a tapped call (no
   * raised fill, muted code) so a player can see which ones they made.
   */
  inferredMatchupIds?: ReadonlySet<string>;
  /** Omit to render a read-only bar (a locked session's saved calls). */
  onSelectIndex?: (index: number) => void;
  ariaLabel?: string;
  className?: string;
  testId?: string;
  /**
   * `fill` paints each call in its team's colour. `quiet` keeps the cells dark
   * with a team-colour edge, for a page where the picks are not the subject.
   * `pips` is progress dots inside the duel sequence.
   */
  tone?: 'fill' | 'quiet' | 'pips';
}) {
  const interactive = onSelectIndex !== undefined;

  // Eleven codes do not fit across a phone, nor the tablet dashboard's middle
  // column: two rows of six stay legible and big enough to tap. So the strip
  // answers to its own width, not the screen's.
  const isPips = tone === 'pips';
  const narrowColumns = isPips ? matchups.length : Math.min(matchups.length, 6);

  return (
    <div className={`@container w-full ${className}`}>
      <div
        className={`grid [grid-template-columns:repeat(var(--h2h-cols-narrow),minmax(0,1fr))] ${isPips ? 'gap-0' : 'gap-1.5'} @min-[640px]:[grid-template-columns:repeat(var(--h2h-cols),minmax(0,1fr))]`}
        style={
          {
            '--h2h-cols-narrow': narrowColumns,
            '--h2h-cols': matchups.length,
          } as CSSProperties
        }
        role="group"
        aria-label={ariaLabel}
        data-testid={testId}
      >
        {matchups.map((matchup, index) => {
          const selectedId = selections[matchup._id];
          const picked = [matchup.driver1, matchup.driver2].find(
            (driver) => driver._id === selectedId,
          );
          const isActive = index === activeIndex;
          const inferred = Boolean(
            picked && inferredMatchupIds?.has(matchup._id),
          );

          // The cell's visible text has to be part of its name (WCAG 2.5.3), or
          // a voice-control user who says what they see reaches nothing. A
          // picked cell shows the driver's code and an open one the team's, so
          // the name carries whichever is on screen. As a word of its own, not
          // in brackets: axe drops bracketed text before it compares.
          const label = `Team-mate pick ${index + 1} of ${matchups.length}, ${displayTeamName(
            matchup.team,
          )}${picked ? '' : `, ${teamCode(matchup.team)}`}. ${
            picked
              ? `${picked.code}, ${picked.displayName} picked${inferred ? ' from your Top 5' : ''}`
              : 'Not picked yet'
          }.`;

          const cellStyle = picked ? plateStyle(matchup.team) : undefined;
          const cellClassName = isPips
            ? 'group grid min-h-11 place-items-center'
            : `flex min-h-11 min-w-0 items-center justify-center rounded-md border leading-none ${
                picked
                  ? tone === 'fill'
                    ? 'border-ink bg-(--plate-fill) pb-1 text-(--plate-ink) shadow-[inset_0_-4px_0_#0003]'
                    : 'border-ink bg-panel text-text shadow-[inset_0_-5px_0_var(--plate-fill)] pb-1'
                  : 'border-dashed border-border bg-panel-deep text-text-muted'
              } ${interactive ? 'transition-[scale] active:scale-95' : ''}`;

          // Re-keying on the code replays the settle, so a cell visibly takes
          // the driver the instant the call is made.
          const cellContent = isPips ? (
            <span
              className={`rounded-full border border-ink transition-[scale] group-hover:scale-115 ${
                isActive
                  ? 'size-6 bg-button-accent'
                  : picked
                    ? 'size-4.5 bg-text'
                    : 'size-4.5 bg-row'
              }`}
            />
          ) : (
            <span
              key={picked ? picked.code : 'open'}
              translate="no"
              className="gpp-row-in truncate text-xs font-black tracking-tight @min-[640px]:text-lg @min-[16rem]:text-sm @min-[19rem]:text-base"
            >
              {picked ? picked.code : teamCode(matchup.team)}
            </span>
          );

          if (!interactive) {
            return (
              <span
                key={matchup._id}
                aria-label={label}
                className={cellClassName}
                style={cellStyle}
              >
                {cellContent}
              </span>
            );
          }

          return (
            <button
              key={matchup._id}
              type="button"
              onClick={() => onSelectIndex(index)}
              aria-current={isActive ? 'step' : undefined}
              aria-label={label}
              className={cellClassName}
              style={cellStyle}
            >
              {cellContent}
            </button>
          );
        })}
      </div>
    </div>
  );
}
