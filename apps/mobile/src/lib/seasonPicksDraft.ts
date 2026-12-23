import {
  getStoredJson,
  listStoredKeys,
  removeStoredValue,
  setStoredJson,
} from './storage';

const PREFIX = 'gpp:draft:season-picks:';

/**
 * Season picks made before there is an account, on this device. The same shape
 * the web app keeps (`apps/web/src/lib/seasonPicksDraft.ts`).
 *
 * `awaitingAccount` is set by the editor's Save, not by an edit: the save
 * takes a whole set, so half a Top 5 is never picks waiting to be sent.
 */
export type SeasonPicksDraft = {
  topFive: string[];
  teammatePicks: Array<{ team: string; driverId: string }>;
  awaitingAccount: boolean;
};

export async function loadSeasonPicksDraft(
  season: number,
): Promise<SeasonPicksDraft | null> {
  return getStoredJson<SeasonPicksDraft>(`${PREFIX}${season}`);
}

export async function saveSeasonPicksDraft(
  season: number,
  draft: SeasonPicksDraft,
) {
  await setStoredJson(`${PREFIX}${season}`, draft);
}

export async function clearSeasonPicksDraft(season: number) {
  await removeStoredValue(`${PREFIX}${season}`);
}

/** At sign-out, for the reason `clearAllConnectedDrafts` gives. */
export async function clearAllSeasonPicksDrafts() {
  const keys = await listStoredKeys(PREFIX);
  await Promise.all(keys.map((key) => removeStoredValue(key)));
}

/** Drafts a guest pressed Save on, to submit once they are signed in. */
export async function listPendingSeasonPicksDrafts(): Promise<
  Array<SeasonPicksDraft & { season: number }>
> {
  const keys = await listStoredKeys(PREFIX);
  const pending: Array<SeasonPicksDraft & { season: number }> = [];
  for (const key of keys) {
    const season = Number(key.slice(PREFIX.length));
    const draft = await getStoredJson<SeasonPicksDraft>(key);
    if (
      Number.isInteger(season) &&
      draft?.awaitingAccount &&
      draft.topFive.length === 5
    ) {
      pending.push({ ...draft, season });
    }
  }
  return pending;
}
