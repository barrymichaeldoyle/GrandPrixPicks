import {
  getStoredStringSync,
  listStoredKeysSync,
  removeStoredValueSync,
  setStoredStringSync,
} from './storage';

/**
 * The last value of each Convex read, kept on the phone so the app opens with
 * something to show when there is no connection (`docs/mobile-mvp.md`,
 * offline). `useQuery` in `integrations/convex/query.ts` is the only reader
 * and writer.
 *
 * Keys carry the viewer, so one account's picks never render for another,
 * and sign-out clears that viewer's entries: a phone gets handed around.
 */

const PREFIX = 'gpp:q:';
const INDEX_KEY = 'gpp:qindex';
/** Enough for every tab and a few pushed screens; the oldest go first. */
export const MAX_ENTRIES = 80;
/** A value this large is a list nobody needs offline; skip it. */
export const MAX_VALUE_CHARS = 200_000;

/**
 * `build` is the app build the value was written by. Without it an update that
 * changed a query's return shape read the old shape back as the new type, and
 * offline, with no live answer to replace it, rendered from that. It sits after
 * the viewer so sign-out's per-viewer clear still removes every build's copy.
 */
export function persistedQueryKey(
  viewer: string,
  functionName: string,
  args: unknown,
  build = '',
): string | null {
  try {
    return `${PREFIX}${viewer}:${build}:${functionName}:${JSON.stringify(args ?? {})}`;
  } catch {
    return null;
  }
}

function readIndex(): string[] {
  const raw = getStoredStringSync(INDEX_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((key): key is string => typeof key === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeIndex(keys: string[]) {
  setStoredStringSync(INDEX_KEY, JSON.stringify(keys));
}

export function readPersistedQuery(key: string): unknown {
  const raw = getStoredStringSync(key);
  if (raw === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

export function writePersistedQuery(key: string, value: unknown) {
  let raw: string;
  try {
    raw = JSON.stringify(value);
  } catch {
    // Not JSON (a bigint, an ArrayBuffer): live-only.
    return;
  }
  if (raw === undefined || raw.length > MAX_VALUE_CHARS) {
    return;
  }
  if (getStoredStringSync(key) === raw) {
    return;
  }
  setStoredStringSync(key, raw);

  const index = readIndex().filter((existing) => existing !== key);
  index.push(key);
  while (index.length > MAX_ENTRIES) {
    const evicted = index.shift();
    if (evicted) {
      removeStoredValueSync(evicted);
    }
  }
  writeIndex(index);
}

/** Forget everything stored for one viewer (sign-out, account deletion). */
export function clearPersistedQueries(viewer: string) {
  const prefix = `${PREFIX}${viewer}:`;
  for (const key of listStoredKeysSync(prefix)) {
    removeStoredValueSync(key);
  }
  writeIndex(readIndex().filter((key) => !key.startsWith(prefix)));
}

/**
 * Which value a screen gets.
 *
 * Once Convex's auth has settled the live value wins, and the stored copy only
 * fills the wait for it. Before that, a signed-in viewer's queries answer as
 * if signed out for a moment; the stored copy is the viewer's own and is the
 * truer of the two, so it wins until auth lands. Those early answers are never
 * written for the same reason.
 *
 * Only `undefined` means "no answer yet". `null` is an answer, and a common
 * one for a guest: their own predictions, their profile, their unread count.
 * This used to fall through `??` from a live null to the stored value, and
 * with nothing stored that is `undefined`, so a signed-out Home held its paint
 * for the full timeout and never showed the weekend card at all, because the
 * card waits for those queries to answer.
 *
 * A stored empty list is withheld while a live answer is expected
 * (`expectLive`): it would draw an empty state ("Not following anyone yet.")
 * that the live answer replaces a moment later, and an empty state is a
 * claim, not a placeholder. The screen shows its loading state instead.
 * Known offline, it stands in like any other stored value.
 */
export function choosePersistedOrLive<T>(input: {
  live: T | undefined;
  stored: T | undefined;
  authSettled: boolean;
  expectLive: boolean;
}): T | undefined {
  const stored =
    input.expectLive && Array.isArray(input.stored) && input.stored.length === 0
      ? undefined
      : input.stored;
  if (input.authSettled) {
    return input.live !== undefined ? input.live : stored;
  }
  return stored !== undefined ? stored : input.live;
}
