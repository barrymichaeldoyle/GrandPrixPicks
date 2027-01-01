import { Link } from '@tanstack/react-router';

import { PlayerHelmet } from '../night/PlayerHelmet';
import type { FeedEvent } from './types';

/**
 * The helmet of the player a feed item belongs to. The name beside it is the
 * same link, so this one is for pointers only.
 */
export function PlayerMark({
  event,
}: {
  event: Pick<
    FeedEvent,
    | 'userId'
    | 'username'
    | 'displayName'
    | 'helmetColor'
    | 'carColor'
    | 'accessory'
  >;
}) {
  const helmet = (
    <PlayerHelmet
      player={{
        userId: event.userId ?? event.username ?? '',
        helmetColor: event.helmetColor,
        carColor: event.carColor,
        accessory: event.accessory,
      }}
      blink={false}
      className="w-9"
    />
  );
  if (!event.username) {
    return <span className="shrink-0">{helmet}</span>;
  }
  return (
    <Link
      to="/p/$username"
      params={{ username: event.username }}
      search={{ from: undefined, fromLabel: undefined }}
      className="shrink-0"
      tabIndex={-1}
      aria-hidden="true"
    >
      {helmet}
    </Link>
  );
}
