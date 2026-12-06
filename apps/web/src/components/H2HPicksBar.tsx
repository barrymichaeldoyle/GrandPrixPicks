import type { CSSProperties } from 'react';

import { teamCode } from '@grandprixpicks/shared/teamCode';

import { displayTeamName } from '@/lib/display';

import { teamFillStyle } from '@/lib/teamColors';

import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from './DriverBadge';
import type { H2HDriver, H2HMatchup } from './H2HMatchupGrid';

/**
 * Every team-mate call at a glance: a team-coloured cell per battle showing the
 * driver you picked, or the team's code (MCL) if you have not called it yet.
 * It used to show the battle number there, so one bar mixed two kinds of
 * label: "NOR 2 3 LEC". Three-letter codes throughout read as one row, and
 * the fill still tells a call from an open battle.
 *
 * It is both halves of the team-mate game's chrome. Inside the duel picker it
 * is progress ("which of the eleven am I on"); on a finished card it *is* the
 * card, because eleven codes in a compact grid are readable at a glance where
 * the full grid spends a screen on twenty-two names. Either way a cell is the
 * way back into a single battle, so the two surfaces share one component rather
 * than drifting apart.
 */
export function H2HPicksBar({
  matchups,
  selections,
  activeIndex = -1,
  inferredMatchupIds,
  onSelectIndex,
  ariaLabel = 'Team-mate picks',
  className = 'mt-2',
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
   * `fill` paints a call in its team's colour: inside the picker, where the
   * fill is what tells a call from an open battle. `quiet` keeps every cell
   * on the dark surface with the 3px team bar, for a saved card, where every
   * cell is a call and eleven solid liveries were the loudest thing on the
   * page (`docs/design-display-register.md`, "Picked drivers").
   */
  tone?: 'fill' | 'quiet';
}) {
  const interactive = onSelectIndex !== undefined;

  // Eleven cells on one line is a desktop luxury. At 375px it left each cell
  // 27px wide, which truncated every three-letter code to "N…" and gave a
  // touch target half the width of a fingertip. Narrow screens get two rows of
  // six instead: the codes are legible and the cells are actually tappable,
  // which matters more here than the single unbroken line.
  const narrowColumns = Math.min(matchups.length, 6);

  return (
    <div
      className={`grid [grid-template-columns:repeat(var(--h2h-cols-narrow),minmax(0,1fr))] gap-1 sm:[grid-template-columns:repeat(var(--h2h-cols),minmax(0,1fr))] ${className}`}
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
        const teamColor = TEAM_COLORS[matchup.team] ?? FALLBACK_TEAM_COLOR;
        // The cell's visible text has to be part of its name (WCAG 2.5.3), or
        // a voice-control user who says what they see reaches nothing. A
        // picked cell shows the driver's code and an open one the team's, so
        // the name carries whichever is on screen. As a word of its own, not
        // in brackets: axe drops bracketed text before it compares.
        const label = `Battle ${index + 1} of ${matchups.length}, ${displayTeamName(
          matchup.team,
        )}${picked ? '' : `, ${teamCode(matchup.team)}`}. ${
          picked
            ? `${picked.code}, ${picked.displayName} picked${inferred ? ' from your Top 5' : ''}`
            : 'Not called yet'
        }.`;

        // A decided duel wears the team's colour, as a Top 5 pick does, and
        // that includes one decided by the Top 5 itself: left unfilled, the
        // five picks a player made first read as the ones still to make. The
        // cell being edited keeps the accent edge.
        const filled = tone === 'fill' && Boolean(picked) && !isActive;
        const cellStyle = {
          '--team-colour': teamColor,
          ...(filled ? teamFillStyle(matchup.team) : {}),
        } as CSSProperties;

        const cellClassName = `gpp-team-bar flex h-9 min-w-0 items-center justify-center overflow-hidden rounded-sm border transition-colors sm:h-7 ${
          // Centred in the space right of the team bar, so a cell that still
          // draws the bar pads its left side by the bar's width.
          filled ? 'px-1.5 sm:px-1' : 'pr-1 pl-2 sm:pr-0.5 sm:pl-1.5'
        } ${
          interactive
            ? 'focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:outline-none'
            : ''
        } ${
          isActive
            ? 'border-accent bg-surface-elevated'
            : filled
              ? 'gpp-team-fill'
              : picked
                ? `border-border bg-surface-elevated ${interactive ? 'hover:border-border-strong hover:bg-surface-hover' : ''}`
                : `border-dashed border-border bg-page ${interactive ? 'hover:border-border-strong' : ''}`
        }`;

        // Re-keying on the code replays the settle, so a cell visibly takes the
        // driver's name the instant the call is made. The key change remounts
        // the span, which restarts the CSS animation the same way it restarted
        // the JS one, so this needs no engine.
        const cellContent = (
          <span
            key={picked ? picked.code : 'open'}
            className={`gpp-row-in gpp-mono truncate text-xs leading-none ${
              picked
                ? isActive
                  ? 'text-text'
                  : filled
                    ? 'font-semibold'
                    : 'font-semibold text-text'
                : 'text-text-muted'
            }`}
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
  );
}
