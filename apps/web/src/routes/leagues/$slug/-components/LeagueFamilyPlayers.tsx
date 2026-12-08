import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { useMutation } from 'convex/react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { useQuery } from '@/integrations/convex/query';
import { toUserFacingMessage } from '@/lib/userFacingError';

/**
 * Add or remove the viewer's family players (`docs/family-players.md`) in a
 * private league they belong to. Renders nothing for a viewer with none.
 */
export function LeagueFamilyPlayers({ leagueId }: { leagueId: Id<'leagues'> }) {
  const players = useQuery(api.familyPlayers.myFamilyPlayers, {});
  const add = useMutation(api.familyPlayers.addFamilyPlayerToLeague);
  const remove = useMutation(api.familyPlayers.removeFamilyPlayerFromLeague);
  const [pending, setPending] = useState<Id<'users'> | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!players || players.length === 0) {
    return null;
  }

  async function toggle(playerId: Id<'users'>, inLeague: boolean) {
    setPending(playerId);
    setError(null);
    try {
      await (inLeague ? remove : add)({ playerId, leagueId });
    } catch (cause) {
      setError(
        toUserFacingMessage(cause, 'That change was not saved. Try again.'),
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <section
      aria-labelledby="league-family-heading"
      className="mb-6 rounded-xl border border-border bg-surface p-4"
    >
      <h2
        id="league-family-heading"
        className="mb-2 text-sm font-semibold text-text-muted"
      >
        Family players
      </h2>
      <ul className="divide-y divide-border">
        {players.map((player) => {
          const inLeague = player.leagueIds.includes(leagueId);
          return (
            <li
              key={player._id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span className="min-w-0 truncate text-sm font-medium text-text">
                {player.nickname}
              </span>
              <Button
                size="sm"
                variant={inLeague ? 'text' : 'secondary'}
                loading={pending === player._id}
                disabled={pending !== null && pending !== player._id}
                onClick={() => void toggle(player._id, inLeague)}
              >
                {inLeague ? 'Remove' : 'Add'}
                <span className="sr-only"> {player.nickname}</span>
              </Button>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-error">
          {error}
        </p>
      ) : null}
    </section>
  );
}
