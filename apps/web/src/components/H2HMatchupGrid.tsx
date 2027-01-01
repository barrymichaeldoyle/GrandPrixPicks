import type { Id } from '@convex-generated/dataModel';
import type { ReactNode } from 'react';

import { displayTeamName } from '@/lib/display';

import { DriverNameStack } from './DriverNameStack';
import { DriverHelmet } from './night/DriverHelmet';
import { plateStyle } from './night/plateStyle';
import { PointsBall } from './night/PointsBall';
import { Tooltip } from './Tooltip';

export type H2HDriver = {
  _id: Id<'drivers'>;
  code: string;
  displayName: string;
  number?: number | null;
  team?: string | null;
  nationality?: string | null;
};

export type H2HMatchup = {
  _id: Id<'h2hMatchups'>;
  team: string;
  driver1: H2HDriver;
  driver2: H2HDriver;
};

interface H2HMatchupGridProps {
  matchups: H2HMatchup[];
  selections: Record<string, Id<'drivers'> | undefined>;
  mode?: 'interactive' | 'readonly' | 'results';
  onSelect?: (matchupId: Id<'h2hMatchups'>, driverId: Id<'drivers'>) => void;
  className?: string;
  actionCard?: ReactNode;
  winners?: Record<string, Id<'drivers'> | undefined>;
  pointsByMatchup?: Record<string, number | undefined>;
  readonlyClickTooltip?: string;
}

export function H2HMatchupGrid({
  matchups,
  selections,
  mode = 'interactive',
  onSelect,
  className = '',
  actionCard,
  winners = {},
  pointsByMatchup = {},
  readonlyClickTooltip,
}: H2HMatchupGridProps) {
  const isInteractive = mode === 'interactive';
  const isResults = mode === 'results';

  return (
    <div className="@container">
      <div
        className={`grid grid-cols-1 gap-3 pb-2 @min-[46rem]:grid-cols-2 @min-[66rem]:grid-cols-3 ${className}`}
      >
        {matchups.map((matchup) => {
          const selected = selections[matchup._id];
          const winner = winners[matchup._id];

          return (
            <div
              key={matchup._id}
              role="group"
              aria-label={displayTeamName(matchup.team)}
              className="relative flex gap-1.5"
            >
              {[matchup.driver1, matchup.driver2].map((driver) => {
                const isSelected = selected === driver._id;
                const isWinner = winner === driver._id;
                const points = pointsByMatchup[matchup._id] ?? 0;
                // The one that lost out: to the pick, or to the result.
                const faded = isResults
                  ? winner !== undefined && !isWinner
                  : selected !== undefined && !isSelected;
                const cellClassName = `@container relative flex min-h-16 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-ink bg-(--plate-fill) px-1.5 pt-1.5 pb-2.5 text-left text-(--plate-ink) shadow-[inset_0_-5px_0_#0003] transition-[scale,opacity] duration-200 ${
                  faded ? 'opacity-40' : ''
                } ${isInteractive ? 'active:scale-95' : ''} ${
                  isInteractive && faded ? 'hover:opacity-75' : ''
                }`;

                const content = (
                  <>
                    <span className="block w-7 shrink-0 @min-[10rem]:w-8">
                      <DriverHelmet
                        code={driver.code}
                        team={driver.team}
                        blink={false}
                        mood={
                          faded
                            ? 'sad'
                            : isSelected || (isResults && isWinner)
                              ? 'happy'
                              : 'ok'
                        }
                      />
                    </span>
                    <span className="min-w-0">
                      <span
                        translate="no"
                        className="block text-2xl leading-none font-black tracking-tight"
                      >
                        {driver.code}
                      </span>
                      <DriverNameStack
                        name={driver.displayName}
                        nationality={driver.nationality}
                        className="mt-1 text-xs"
                        flagClassName="hidden @min-[8.75rem]:block"
                      />
                    </span>
                    {isResults ? (
                      isSelected ? (
                        <span className="absolute -top-2 -right-1 z-1">
                          <PointsBall points={points} />
                          <span className="sr-only">
                            {points > 0 ? 'Winner, your pick' : 'Your pick'}
                          </span>
                        </span>
                      ) : isWinner ? (
                        <span className="sr-only">Winner</span>
                      ) : null
                    ) : isSelected ? (
                      <span className="sr-only">Picked</span>
                    ) : null}
                  </>
                );

                if (!isInteractive) {
                  if (readonlyClickTooltip && mode === 'readonly') {
                    return (
                      <Tooltip
                        key={driver._id}
                        content={readonlyClickTooltip}
                        openOnClick
                        triggerClassName="flex-1"
                      >
                        <button
                          type="button"
                          aria-label={`${displayTeamName(matchup.team)}: ${driver.displayName}. Click edit above to change`}
                          className={`${cellClassName} w-full cursor-pointer`}
                          style={plateStyle(driver.team)}
                        >
                          {content}
                        </button>
                      </Tooltip>
                    );
                  }

                  return (
                    <div
                      key={driver._id}
                      className={cellClassName}
                      style={plateStyle(driver.team)}
                      data-picked={isSelected || undefined}
                    >
                      {content}
                    </div>
                  );
                }

                return (
                  <button
                    key={driver._id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${displayTeamName(matchup.team)}: Pick ${driver.displayName}`}
                    onClick={() => onSelect?.(matchup._id, driver._id)}
                    className={cellClassName}
                    style={plateStyle(driver.team)}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          );
        })}
        {actionCard}
      </div>
    </div>
  );
}
