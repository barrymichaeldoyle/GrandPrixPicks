import type { SessionType } from './sessions';

export type LockUrgency = 'open' | 'closing_soon' | 'locked';
export type LockBadgeTone = 'success' | 'warning';
export type LockStatusViewModel = {
  badgeTone: LockBadgeTone;
  isLocked: boolean;
  label: string;
  shouldPulse: boolean;
  urgency: LockUrgency;
};

const DEFAULT_CLOSING_SOON_MS = 60 * 60 * 1000;
const DEFAULT_PULSE_WINDOW_MS = 10 * 60 * 1000;

export function getLockUrgency(
  msRemaining: number,
  closingSoonWindowMs: number = DEFAULT_CLOSING_SOON_MS,
): LockUrgency {
  if (msRemaining <= 0) {
    return 'locked';
  }
  if (msRemaining <= closingSoonWindowMs) {
    return 'closing_soon';
  }
  return 'open';
}

export function getLockUrgencyLabel(urgency: LockUrgency): string {
  if (urgency === 'locked') {
    return 'Locked';
  }
  if (urgency === 'closing_soon') {
    return 'Closing soon';
  }
  return 'Open';
}

export function getLockUrgencyBadgeTone(urgency: LockUrgency): LockBadgeTone {
  if (urgency === 'open') {
    return 'success';
  }
  return 'warning';
}

/**
 * A countdown to a session lock, as a standalone string.
 *
 * Note the expired return value is the word "Locked", not a zeroed clock. That
 * reads correctly on its own but not inside a sentence: callers writing
 * "<session> locks in {…}" must branch on `msRemaining <= 0` themselves, or
 * they render "Sprint locks in Locked". Both landing-page callers do; the
 * dashboard's did not, which is how that shipped once already.
 *
 * `endedLabel` replaces "Locked" for a countdown to something other than a
 * lock (web's race-start countdown reads "Started").
 */
export function formatLockCountdown(
  msRemaining: number,
  { endedLabel = 'Locked' }: { endedLabel?: string } = {},
): string {
  if (msRemaining <= 0) {
    return endedLabel;
  }

  const totalSeconds = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days.toString().padStart(2, '0')}d ${hours
      .toString()
      .padStart(2, '0')}h ${minutes.toString().padStart(2, '0')}m`;
  }

  return `${hours.toString().padStart(2, '0')}h ${minutes
    .toString()
    .padStart(2, '0')}m ${seconds.toString().padStart(2, '0')}s`;
}

export function shouldPulseLockBadge({
  msRemaining,
  nowMs = Date.now(),
  blinkEverySecond = false,
  closingSoonWindowMs = DEFAULT_CLOSING_SOON_MS,
  pulseWindowMs = DEFAULT_PULSE_WINDOW_MS,
}: {
  msRemaining: number;
  nowMs?: number;
  blinkEverySecond?: boolean;
  closingSoonWindowMs?: number;
  pulseWindowMs?: number;
}): boolean {
  const urgency = getLockUrgency(msRemaining, closingSoonWindowMs);
  if (urgency !== 'closing_soon') {
    return false;
  }
  if (msRemaining <= 0 || msRemaining > pulseWindowMs) {
    return false;
  }
  if (!blinkEverySecond) {
    return true;
  }
  return Math.floor(nowMs / 1000) % 2 === 0;
}

export function getLockStatusViewModel({
  msRemaining,
  nowMs = Date.now(),
  blinkEverySecond = false,
  closingSoonWindowMs = DEFAULT_CLOSING_SOON_MS,
  pulseWindowMs = DEFAULT_PULSE_WINDOW_MS,
}: {
  msRemaining: number;
  nowMs?: number;
  blinkEverySecond?: boolean;
  closingSoonWindowMs?: number;
  pulseWindowMs?: number;
}): LockStatusViewModel {
  const urgency = getLockUrgency(msRemaining, closingSoonWindowMs);
  return {
    badgeTone: getLockUrgencyBadgeTone(urgency),
    isLocked: urgency === 'locked',
    label: getLockUrgencyLabel(urgency),
    shouldPulse: shouldPulseLockBadge({
      blinkEverySecond,
      closingSoonWindowMs,
      msRemaining,
      nowMs,
      pulseWindowMs,
    }),
    urgency,
  };
}

export function getConnectedDraftStorageKey(
  raceSlug: string,
  session: SessionType,
): string {
  return `gpp:draft:connected:${raceSlug}:${session}`;
}

export function getLocalRaceDraftStorageKey(raceSlug: string): string {
  return `gpp:draft:local:${raceSlug}`;
}

export function getWebTop5DraftStorageKey(
  raceId: string,
  sessionType?: SessionType,
): string {
  return `gpp:web:top5:${raceId}:${sessionType ?? 'cascade'}`;
}

export function getWebH2HDraftStorageKey(
  raceId: string,
  sessionType?: SessionType,
): string {
  return `gpp:web:h2h:${raceId}:${sessionType ?? 'cascade'}`;
}

/**
 * A draft made for a family player (`docs/family-players.md`) lives under its
 * own key. The suffix is deliberately outside the pattern
 * {@link parseWebDraftStorageKey} reads, so the sign-in drain never submits a
 * family player's draft as the account holder's picks.
 */
export function forFamilyPlayerDraft(
  draftKey: string,
  playerId: string | undefined,
): string {
  return playerId ? `${draftKey}:player:${playerId}` : draftKey;
}

export type WebDraftKind = 'top5' | 'h2h';

export type ParsedWebDraftStorageKey = {
  kind: WebDraftKind;
  raceId: string;
  /** Undefined for a cascade draft, which applies to every open session. */
  sessionType?: SessionType;
};

const WEB_DRAFT_KEY_PATTERN = /^gpp:web:(top5|h2h):([^:]+):([^:]+)$/;

/**
 * The inverse of the two builders above.
 *
 * Recovering a stranded draft means starting from the key rather than from a
 * race: whoever drains it after sign-in knows only what is in storage, not
 * which race the visitor was looking at. Keeping the parse next to the format
 * is what stops the two drifting apart.
 */
export function parseWebDraftStorageKey(
  key: string,
): ParsedWebDraftStorageKey | null {
  const match = WEB_DRAFT_KEY_PATTERN.exec(key);
  if (!match) {
    return null;
  }
  const [, kind, raceId, session] = match;
  return {
    kind: kind as WebDraftKind,
    raceId,
    sessionType: session === 'cascade' ? undefined : (session as SessionType),
  };
}
