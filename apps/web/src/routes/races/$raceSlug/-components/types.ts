import type { SessionType } from '@/lib/sessions';

/** Auth state as seen by the race event pages. */
export type ViewerState = {
  isAuthLoaded: boolean;
  isSignedIn: boolean;
};

/** Aggregate prediction/result status for the whole weekend. */
export type WeekendStatus = {
  /**
   * The viewer saved a Top 5 for some session of this weekend. Picks a lock
   * wrote from their default picks (`docs/season-picks.md`) do not count:
   * this is "have they picked", which decides the start-picking prompts.
   */
  hasPredictions: boolean;
  /** As `hasPredictions`, for duel picks. */
  hasH2HPredictions: boolean;
  /**
   * Any Top 5 for this weekend, default picks included: they are scored, so
   * the weekend's score, recap and session tabs show for them. Defaults to
   * `hasPredictions`.
   */
  hasAnyPicks?: boolean;
  hasPublishedResults: boolean;
  allEventsScored: boolean;
  pointsSoFar: number;
  scoredEventCount: number;
};

/** Session list plus per-session timing/publishing lookups. */
export type SessionSchedule = {
  weekendSessions: readonly SessionType[];
  trackTimeZone: string;
  getStartAt: (session: SessionType) => number;
  getLockAt: (session: SessionType) => number;
  isPublished: (session: SessionType) => boolean;
};

/** Controlled editing state for one picks flow (Top 5 or H2H). */
export type PicksEditingState = {
  session: SessionType | null;
  onSessionChange: (session: SessionType | null) => void;
  hasUnsavedChanges: boolean;
  onDirtyChange: (dirty: boolean) => void;
};
