import type { ReactNode } from 'react';

import { Flag } from '@/components/Flag';
import { CodePlate } from '@/components/night/CodePlate';
import { TeamCar } from '@/components/night/TeamCar';
import { displayTeamName } from '@/lib/display';

/**
 * The scroll container every data table on the night sits in: one ink block,
 * so the gaps between its rows read as ink lines.
 *
 * `role="region"` with a name and a tab stop is what makes a table that can
 * scroll sideways reachable by keyboard: without it the only way to reach the
 * columns past the edge of a phone is a swipe.
 */
export function StandingsTableFrame({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="@container overflow-x-auto rounded-2xl border-4 border-ink bg-ink focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-text"
    >
      {children}
    </div>
  );
}

/** A driver's cell: code plate, flag, name, and whatever sits under the name. */
export function DriverCell({
  code,
  team,
  nationality,
  name,
  children,
}: {
  code: string;
  team: string | null;
  nationality?: string | null;
  name: ReactNode;
  children?: ReactNode;
}) {
  return (
    <span className="flex items-center gap-1.5 min-[360px]:gap-2.5 sm:gap-3">
      <CodePlate
        code={code}
        team={team}
        size="sm"
        className="shrink-0 sm:min-w-14 sm:text-base"
      />
      {nationality ? (
        <span className="hidden @min-[26rem]:inline-flex">
          <Flag code={nationality} size="md" />
        </span>
      ) : null}
      <span className="min-w-0">
        <span className="block font-bold wrap-anywhere text-text sm:text-base">
          {name}
        </span>
        {children}
      </span>
    </span>
  );
}

/** A team's cell: its car and its name. */
export function TeamCell({ team }: { team: string }) {
  return (
    <span className="flex items-center gap-2.5 sm:gap-3">
      <TeamCar team={team} className="max-w-12 shrink-0 sm:max-w-16" />
      <span className="min-w-0 font-bold wrap-anywhere text-text sm:text-base">
        {displayTeamName(team)}
      </span>
    </span>
  );
}
