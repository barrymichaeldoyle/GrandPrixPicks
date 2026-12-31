import { ArrowRight } from 'lucide-react';

import { Flag } from '@/components/Flag';
import { CodePlate } from '@/components/night/CodePlate';
import { DriverHelmet } from '@/components/night/DriverHelmet';
import { displayTeamName } from '@/lib/display';

import { formatRelativeTime } from './helpers';
import type { FeedEvent } from './types';

/**
 * A mid-season driver swap, announced to everyone.
 *
 * The one feed item with no author. Every other event is a player's ("Barry
 * scored 18"), so the card deliberately drops the avatar-and-name row that
 * opens the others and leads with a label instead: a reader should be able to
 * tell at a glance that the site is talking, not somebody they follow.
 *
 * It is framed as seats changing hands rather than drivers moving because that
 * is what it does to a player's game. A duel pick backs one side of a garage,
 * so when the person in that seat changes the pick moves with them, and the
 * card says which seat so the reader can find their own picks in it.
 */
export function LineupChangeItem({ event }: { event: FeedEvent }) {
  const moves = event.seatMoves ?? [];

  return (
    <>
      <p className="text-lg leading-tight font-black">
        {event.raceName
          ? `New line-up from the ${event.raceName}`
          : 'The line-up has changed'}
        <span className="ml-2 text-sm font-normal whitespace-nowrap text-text-muted">
          {formatRelativeTime(event.createdAt)}
        </span>
      </p>

      <ul className="mt-3 space-y-3">
        {moves.map((move) => (
          <li
            key={`${move.team}-${move.inDriverCode}`}
            className="flex items-center gap-3"
          >
            {move.outDriverCode ? (
              <>
                <span className="inline-flex opacity-50">
                  <CodePlate code={move.outDriverCode} team={null} />
                </span>
                <ArrowRight
                  className="size-5 shrink-0"
                  strokeWidth={3}
                  aria-hidden="true"
                />
              </>
            ) : null}
            <DriverHelmet
              code={move.inDriverCode}
              team={move.team}
              className="w-12 shrink-0"
            />
            <CodePlate code={move.inDriverCode} team={move.team} />
            {/* The codes are the picture; this is the sentence. */}
            <span className="min-w-0 text-sm leading-tight">
              <span className="flex items-center gap-1.5 font-bold">
                {move.inNationality ? (
                  <Flag code={move.inNationality} size="xs" />
                ) : null}
                {move.inDriverName}
              </span>
              <span className="text-text-soft">
                {displayTeamName(move.team)}
                {move.outDriverName ? (
                  <span className="sr-only">, for {move.outDriverName}</span>
                ) : null}
              </span>
            </span>
          </li>
        ))}
      </ul>

      {event.lineupNote ? (
        <p className="mt-3 text-text-soft">{event.lineupNote}</p>
      ) : null}
    </>
  );
}
