import { displayTeamName } from '@/lib/display';
import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from '@/lib/teamColors';

import { Flag } from './Flag';
import { DriverHelmet } from './night/DriverHelmet';
import { plateStyle } from './night/plateStyle';
import { PointsBall } from './night/PointsBall';
import { Tooltip } from './Tooltip';

export { FALLBACK_TEAM_COLOR, TEAM_COLORS };

const BADGE_SIZES = {
  sm: 'h-6 min-w-11 px-1 text-xs',
  md: 'h-8 min-w-13 px-1.5 text-sm',
  lg: 'h-10 min-w-16 px-2 text-lg',
} as const;

interface DriverBadgeProps {
  /** Driver 3-letter code (e.g., "VER", "HAM") */
  code: string;
  /** Team name for color lookup */
  team?: string | null;
  /** Driver's full display name */
  displayName?: string | null;
  /** Driver's racing number */
  number?: number | null;
  /** Driver's nationality (ISO 3166-1 alpha-2 code, e.g., "NL", "GB") */
  nationality?: string | null;
  /** Badge size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Show driver number before code */
  showNumber?: boolean;
  /**
   * Mount the tooltip immediately so its flag image is preloaded. Defaults to
   * on whenever a nationality is given, which is right for the handful of
   * badges on a picks or results card. Long lists (a full championship table)
   * should turn it off — otherwise every row preloads a flag nobody hovers.
   */
  prerenderTooltip?: boolean;
  /**
   * Whether the tooltip trigger takes keyboard focus. Off only inside an
   * `aria-hidden` region that an `sr-only` summary already covers — see the
   * note on Tooltip's own `focusable`.
   */
  tooltipFocusable?: boolean;
  /**
   * Off where the badge sits inside a control that already shows everything
   * the tooltip would. A duel card is the case: it prints the name, flag and
   * number, and a tap on the card opened the tooltip on touch, which then
   * outlived the pick because only a tap elsewhere closes a touch tooltip.
   */
  tooltip?: boolean;
}

/**
 * A driver's code on their team's colour.
 * Used in results tables to visually match picks with actual results.
 */

export function DriverBadge({
  code,
  team,
  displayName,
  number,
  nationality,
  size = 'md',
  showNumber = false,
  prerenderTooltip,
  tooltipFocusable,
  tooltip = true,
}: DriverBadgeProps) {
  const hasTooltip =
    tooltip && (displayName || number != null || team || nationality);

  const tooltipContent = hasTooltip ? (
    <div className="night-panel flex w-max max-w-[min(100vw-2rem,28rem)] items-center gap-3 px-3 py-2.5">
      <DriverHelmet
        code={code}
        team={team}
        number={number}
        blink={false}
        className="w-14 shrink-0"
      />
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          {nationality && <Flag code={nationality} size="sm" />}
          <span className="text-base font-black whitespace-nowrap text-text">
            {displayName ?? code}
          </span>
        </div>
        {team && (
          <span className="text-sm text-text-muted">
            {displayTeamName(team)}
          </span>
        )}
      </div>
    </div>
  ) : null;

  const badge = (
    <span
      className={`night-plate inline-flex items-center justify-center gap-1 uppercase ${BADGE_SIZES[size]} ${hasTooltip ? 'cursor-help' : ''}`}
      style={plateStyle(team)}
    >
      {showNumber && number != null && (
        <span className="font-bold tabular-nums">{number}</span>
      )}
      <span>{code}</span>
    </span>
  );

  if (hasTooltip && tooltipContent) {
    return (
      <Tooltip
        content={tooltipContent}
        prerender={prerenderTooltip ?? !!nationality}
        focusable={tooltipFocusable}
      >
        {badge}
      </Tooltip>
    );
  }

  return badge;
}

/**
 * Skeleton matching DriverBadge dimensions for loading states.
 * Use in tables so layout doesn't shift when driver data loads.
 */
export function DriverBadgeSkeleton({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const classes = [
    'inline-flex animate-pulse items-center justify-center rounded-sm bg-surface-hover',
    size === 'sm' ? 'h-6 min-w-11' : 'h-8 min-w-13',
  ].join(' ');

  return <span className={classes} aria-hidden />;
}

/** A DriverBadge with the points the pick scored in a ball on its corner. */
export function ScoredDriverBadge({
  pickPoints,
  hideDot = false,
  ...driverProps
}: DriverBadgeProps & { pickPoints?: number; hideDot?: boolean }) {
  const missed = pickPoints === 0;
  return (
    <span className="relative inline-flex">
      <span className={`inline-flex ${missed ? 'opacity-50' : ''}`}>
        <DriverBadge {...driverProps} />
      </span>
      {!hideDot && pickPoints !== undefined && (
        <PointsBall
          points={pickPoints}
          size="xs"
          className="pointer-events-none absolute -top-2 -right-2"
        />
      )}
    </span>
  );
}
