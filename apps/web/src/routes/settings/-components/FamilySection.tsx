import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { useMutation } from 'convex/react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PlayerCar } from '@/components/night/PlayerCar';
import { CarEditor } from '@/components/YourCar/CarEditor';
import { SettingsSection } from '@/components/SettingsSection';
import { useQuery } from '@/integrations/convex/query';
import { toUserFacingMessage } from '@/lib/userFacingError';

/** Must match `MAX_FAMILY_PLAYERS` in apps/backend/convex/lib/familyPlayers.ts. */
const MAX_FAMILY_PLAYERS = 6;
const NICKNAME_MAX_LENGTH = 20;

const SAVE_ERROR = 'That change wasn’t saved. Try again.';

const INPUT_CLASS = 'night-input w-full px-3 py-2';

type FamilyPlayer = {
  _id: Id<'users'>;
  nickname: string;
  helmetColor?: string;
  carColor?: string;
  accessory?: string | null;
};

/**
 * Family players: people who play through this account. See
 * docs/family-players.md.
 */
export function FamilySection() {
  const players = useQuery(api.familyPlayers.myFamilyPlayers, {});
  const addPlayer = useMutation(api.familyPlayers.addFamilyPlayer);
  const [nickname, setNickname] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onAdd(event: React.FormEvent) {
    event.preventDefault();
    if (!nickname.trim()) {
      return;
    }
    setAdding(true);
    setError(null);
    try {
      await addPlayer({ nickname });
      setNickname('');
    } catch (cause) {
      setError(toUserFacingMessage(cause, SAVE_ERROR));
    } finally {
      setAdding(false);
    }
  }

  const atLimit = (players?.length ?? 0) >= MAX_FAMILY_PLAYERS;

  return (
    <SettingsSection id="family" title="Family">
      <div className="space-y-4">
        <p className="text-sm text-text-muted">
          Make picks for someone without an account, like a child. They only
          appear in private leagues you add them to.
        </p>

        {players && players.length > 0 ? (
          <ul className="divide-y divide-border">
            {players.map((player) => (
              <FamilyPlayerRow key={player._id} player={player} />
            ))}
          </ul>
        ) : null}

        {atLimit ? (
          <p className="text-sm text-text-muted">
            You can add up to {MAX_FAMILY_PLAYERS} family players.
          </p>
        ) : (
          <form onSubmit={onAdd} className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="family-nickname"
                className="mb-1 block text-sm font-medium text-text-muted"
              >
                Nickname
              </label>
              <input
                id="family-nickname"
                type="text"
                value={nickname}
                maxLength={NICKNAME_MAX_LENGTH}
                autoComplete="off"
                onChange={(event) => setNickname(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <Button
              type="submit"
              size="sm"
              loading={adding}
              disabled={!nickname.trim()}
            >
              Add player
            </Button>
          </form>
        )}

        {error ? (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        ) : null}
      </div>
    </SettingsSection>
  );
}

function FamilyPlayerRow({ player }: { player: FamilyPlayer }) {
  const rename = useMutation(api.familyPlayers.renameFamilyPlayer);
  const remove = useMutation(api.familyPlayers.removeFamilyPlayer);
  const [editing, setEditing] = useState(false);
  const [painting, setPainting] = useState(false);
  const [draft, setDraft] = useState(player.nickname);
  const [saving, setSaving] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSave(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await rename({ playerId: player._id, nickname: draft });
      setEditing(false);
    } catch (cause) {
      setError(toUserFacingMessage(cause, SAVE_ERROR));
    } finally {
      setSaving(false);
    }
  }

  async function onRemove() {
    setRemoving(true);
    setError(null);
    try {
      await remove({ playerId: player._id });
      setConfirmingRemove(false);
    } catch (cause) {
      setError(toUserFacingMessage(cause, SAVE_ERROR));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <li className="py-3">
      {editing ? (
        <form onSubmit={onSave} className="flex items-center gap-2">
          <label htmlFor={`family-${player._id}`} className="sr-only">
            Nickname
          </label>
          <input
            id={`family-${player._id}`}
            type="text"
            value={draft}
            maxLength={NICKNAME_MAX_LENGTH}
            autoComplete="off"
            onChange={(event) => setDraft(event.target.value)}
            className={INPUT_CLASS}
          />
          <Button
            type="button"
            size="sm"
            variant="text"
            onClick={() => {
              setDraft(player.nickname);
              setEditing(false);
              setError(null);
            }}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            Save
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="flex min-w-0 items-center gap-3 font-bold text-text">
            <PlayerCar
              player={{ ...player, userId: player._id }}
              className="w-16 shrink-0"
            />
            <span className="truncate">{player.nickname}</span>
          </p>
          <div className="flex shrink-0 gap-1">
            <Button
              size="sm"
              variant={painting ? 'light' : 'secondary'}
              aria-expanded={painting}
              onClick={() => setPainting((open) => !open)}
            >
              {painting ? 'Done' : 'Car'}
              <span className="sr-only"> for {player.nickname}</span>
            </Button>
            <Button size="sm" variant="text" onClick={() => setEditing(true)}>
              Rename
            </Button>
            <Button
              size="sm"
              variant="text"
              onClick={() => setConfirmingRemove(true)}
            >
              Remove
            </Button>
          </div>
        </div>
      )}
      {painting && !editing ? (
        <CarEditor
          player={{ ...player, userId: player._id }}
          familyPlayerId={player._id}
          className="py-4"
        />
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-error">
          {error}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirmingRemove}
        onClose={() => setConfirmingRemove(false)}
        onConfirm={() => void onRemove()}
        title={`Remove ${player.nickname}?`}
        description="Their picks and scores are deleted, and they leave every league."
        confirmLabel="Remove"
        loading={removing}
        initialFocus="cancel"
      />
    </li>
  );
}
