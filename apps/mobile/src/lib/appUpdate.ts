/**
 * Decisions behind `AppUpdateGate`, kept free of native modules so they can be
 * tested. The policy comes from `mobileApp.getVersionPolicy`.
 */

/** Compares dotted numeric versions; a missing part counts as 0. */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) {
      return Math.sign(diff);
    }
  }
  return 0;
}

/**
 * Whether this install is older than the minimum. An unknown installed version
 * or a malformed one never blocks: being wrong here locks a player out.
 */
export function isBelowMinimum(
  installed: string | null,
  minimum: string | null,
): boolean {
  if (!installed || !minimum || !/^\d+(\.\d+)*$/.test(installed)) {
    return false;
  }
  return compareVersions(installed, minimum) < 0;
}

/**
 * Whether to fetch the newest bundle and reload now: the running bundle was
 * published before the cut-off, and this cut-off has not already caused a
 * reload. The second condition stops a loop when the newest bundle on the
 * channel is itself older than the cut-off (set too late by hand).
 */
export function shouldReloadBundle({
  runningCreatedAt,
  reloadBefore,
  alreadyReloadedFor,
}: {
  runningCreatedAt: number | null;
  reloadBefore: number | null;
  alreadyReloadedFor: number | null;
}): boolean {
  return (
    runningCreatedAt !== null &&
    reloadBefore !== null &&
    runningCreatedAt < reloadBefore &&
    alreadyReloadedFor !== reloadBefore
  );
}
