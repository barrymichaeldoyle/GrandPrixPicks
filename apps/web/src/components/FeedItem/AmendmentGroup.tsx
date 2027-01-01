import type { Id } from '@convex-generated/dataModel';
import { SESSION_LABELS } from './helpers';
import { PlayerMark } from './PlayerMark';
import { RaceBlockHeader } from './RaceBlockHeader';
import type { FeedEvent } from './types';
import { UserLink } from './UserLink';

function pointsChange(event: FeedEvent): number {
  return (event.points ?? 0) - (event.previousPoints ?? event.points ?? 0);
}

/**
 * One official amendment to a session, for everyone in the feed it moved.
 *
 * The change is said once, at the top, and each player's row says only what
 * it did to them. Each amended player used to get their own card repeating the
 * same note, and the session board below no longer listed them at all. The
 * full board (`SessionGroup`) now follows this block with every player's
 * current points, amended ones included.
 */
export function AmendmentGroup({
  events,
  viewerId,
}: {
  events: FeedEvent[];
  viewerId?: Id<'users'>;
}) {
  const first = events[0];
  if (!first) {
    return null;
  }
  const label =
    SESSION_LABELS[first.sessionType ?? ''] ?? first.sessionType ?? 'Session';
  const note = events.find((event) => event.amendmentNote)?.amendmentNote;

  // You first, then the biggest gains down to the biggest losses.
  const rows = [...events].sort((a, b) => {
    const aViewer = !!viewerId && a.userId === viewerId;
    const bViewer = !!viewerId && b.userId === viewerId;
    if (aViewer !== bViewer) {
      return aViewer ? -1 : 1;
    }
    return pointsChange(b) - pointsChange(a);
  });

  return (
    <section className="night-panel overflow-hidden">
      <RaceBlockHeader
        raceName={first.raceName}
        raceSlug={first.raceSlug}
        label={`${label} result changed`}
        createdAt={first.createdAt}
      />
      {note ? <p className="px-3 pb-3 sm:px-4">{note}</p> : null}
      <ul>
        {rows.map((event) => {
          const change = pointsChange(event);
          const isViewer = !!viewerId && event.userId === viewerId;
          return (
            <li
              key={event._id}
              className={`flex items-center gap-2 border-t border-ink px-3 py-2 sm:px-4 ${isViewer ? 'night-you' : ''}`}
            >
              <PlayerMark event={event} />
              <span className="-my-1 min-w-0 flex-1 truncate py-1">
                <UserLink
                  username={event.username}
                  displayName={event.displayName}
                />
              </span>
              <span
                className={`shrink-0 text-xl font-black tabular-nums ${
                  isViewer
                    ? ''
                    : change > 0
                      ? 'text-success'
                      : change < 0
                        ? 'text-error'
                        : 'text-text-muted'
                }`}
              >
                {change > 0 ? '+' : change < 0 ? '−' : ''}
                {Math.abs(change)}{' '}
                <span className="text-sm">
                  {Math.abs(change) === 1 ? 'pt' : 'pts'}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
