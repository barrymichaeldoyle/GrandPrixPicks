import type { Id } from '@convex-generated/dataModel';
import { Link } from '@tanstack/react-router';
import { Flag } from 'lucide-react';

import { getCountryCodeForRace } from '@/lib/raceCountries';
import { Avatar } from '../Avatar';
import { RaceFlag } from '../RaceFlag';
import type { FeedEvent } from './types';
import { UserLink } from './UserLink';
import { SESSION_LABELS, formatRelativeTime } from './helpers';

/** Same bleed as `SessionGroup`, so the two blocks stack as one weekend. */
const SHELL = 'bg-surface max-md:-mx-4 max-md:-mt-px';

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
  const countryCode = first.raceSlug
    ? getCountryCodeForRace({ slug: first.raceSlug })
    : null;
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

  const header = (
    <div className="flex items-stretch border-b border-border bg-surface-elevated">
      {countryCode ? (
        <div className="h-10 shrink-0 self-stretch overflow-hidden border-r border-border">
          <RaceFlag countryCode={countryCode} size="full" />
        </div>
      ) : (
        <div className="flex w-10 shrink-0 items-center justify-center">
          <Flag className="h-4 w-4 text-accent" />
        </div>
      )}
      <div className="flex flex-1 items-center justify-between gap-2 px-2 py-1">
        <div>
          <p className="font-title text-sm leading-tight font-semibold text-text">
            {first.raceName}
          </p>
          <p className="text-xs font-medium text-warning">
            {label} result amended
          </p>
        </div>
        <span
          className="shrink-0 text-xs text-text-muted"
          suppressHydrationWarning
        >
          {formatRelativeTime(first.createdAt)}
        </span>
      </div>
    </div>
  );

  return (
    <section className={SHELL}>
      <div className="overflow-hidden border border-border max-md:rounded-none max-md:border-x-0 md:rounded-t-sm">
        {first.raceSlug ? (
          <Link to="/races/$raceSlug" params={{ raceSlug: first.raceSlug }}>
            {header}
          </Link>
        ) : (
          header
        )}
        {note ? (
          <p className="bg-surface-elevated px-2.5 py-2.5 text-sm text-text">
            {note}
          </p>
        ) : null}
      </div>
      <ul>
        {rows.map((event, i) => {
          const change = pointsChange(event);
          const isViewer = !!viewerId && event.userId === viewerId;
          return (
            <li
              key={event._id}
              className={`flex items-center gap-2 border border-t-0 border-border px-2.5 py-2 max-md:border-x-0 ${
                i === rows.length - 1 ? 'rounded-b-sm max-md:rounded-none' : ''
              } ${isViewer ? 'bg-accent/8 ring-1 ring-accent/40 ring-inset' : 'bg-surface'}`}
            >
              <Link
                to="/p/$username"
                params={{ username: event.username ?? '' }}
                search={{ from: undefined, fromLabel: undefined }}
                className="shrink-0"
                // The name beside it is the same link; this one is for pointers.
                tabIndex={-1}
                aria-hidden="true"
              >
                <Avatar
                  avatarUrl={event.avatarUrl}
                  username={event.username}
                  size="sm"
                />
              </Link>
              <span className="-my-1 min-w-0 flex-1 truncate py-1 text-sm">
                <UserLink
                  username={event.username}
                  displayName={event.displayName}
                />
              </span>
              <span
                className={`gpp-mono shrink-0 text-sm font-semibold ${
                  change > 0
                    ? 'text-success'
                    : change < 0
                      ? 'text-error'
                      : 'text-text-muted'
                }`}
              >
                {change > 0 ? '+' : change < 0 ? '−' : ''}
                {Math.abs(change)} {Math.abs(change) === 1 ? 'pt' : 'pts'}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
