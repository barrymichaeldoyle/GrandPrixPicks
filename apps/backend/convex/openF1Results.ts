import type { DriverStatus } from '@grandprixpicks/shared/driverStatus';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import {
  getSessionsForWeekend,
  SESSION_LABELS_FULL,
} from '@grandprixpicks/shared/sessions';
import { pastCarNumbers } from '@grandprixpicks/shared/teams';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { ActionCtx } from './_generated/server';
import {
  action,
  env,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from './_generated/server';
import { getViewer, requireAdmin, requireViewer } from './lib/auth';
import { driverNumbersForRound, loadStintsForSeason } from './lib/lineups';
import { qualifyingSecondsByDriver } from './lib/qualifyingSegments';
import type { PendingInvestigation } from './openF1LiveTiming';
import {
  deriveFinalOrder,
  evaluateLiveTimingGate,
  findPendingInvestigations,
  findSessionFinishedAt,
  LIVE_TIMING_GATE_ZONE,
  LIVE_TIMING_SETTLE_MS,
  parseOpenF1PositionRows,
  parseRaceControlMessages,
} from './openF1LiveTiming';
import { sessionTypeValidator } from './lib/validators';

const MINUTE = 60_000;
// OpenF1 exposes a session result far sooner than the original 35-minute
// estimate, and an early attempt costs nothing: a miss just retries on the next
// 5-minute poll, and whatever we do publish is reconciled against the official
// classification afterwards (see resultsRecheck).
const FIRST_ATTEMPT_DELAY = 2 * MINUTE;
const DEADLINE_AFTER_EXPECTED_END = 2 * 60 * MINUTE;
const RACE_LOOKBACK = 4 * 24 * 60 * MINUTE;

const EXPECTED_DURATION: Record<SessionType, number> = {
  sprint_quali: 45 * MINUTE,
  quali: 60 * MINUTE,
  sprint: 60 * MINUTE,
  race: 120 * MINUTE,
};

/**
 * The earliest a session could plausibly be over, measured from its start.
 *
 * Separate from EXPECTED_DURATION, which is the *scheduled* length and is what
 * other callers (liveScoring's window, the polling deadline) still want. A
 * grand prix is scheduled for two hours but is run to a lap count and finishes
 * in 87 to 103 minutes, so keying the first poll to the scheduled end left 20
 * to 35 minutes of dead waiting after the flag, which is most of the delay
 * this whole fallback exists to remove.
 *
 * Every value sits below the shortest session of that type seen in 2026, with
 * margin. The race figure is deliberately well under the 87 minutes that was
 * the shortest of the season: Monza is the fastest circuit on the calendar and
 * a clean run there has historically finished inside 75 minutes, so a trigger
 * anywhere near the observed minimum would miss exactly the race it matters
 * most for. The all-time fastest grand prix is a shade over 74 minutes.
 *
 * Polling before the flag costs a 404 and a retry, and nothing is published
 * until race control reports the session over, so being early is free.
 */
const EARLIEST_END: Record<SessionType, number> = {
  sprint_quali: 40 * MINUTE,
  quali: 55 * MINUTE,
  sprint: 25 * MINUTE,
  race: 60 * MINUTE,
};

const OPEN_F1_SESSION_NAMES: Record<SessionType, ReadonlyArray<string>> = {
  sprint_quali: ['Sprint Qualifying', 'Sprint Shootout'],
  quali: ['Qualifying'],
  sprint: ['Sprint'],
  race: ['Race'],
};

type PollTask = {
  raceId: Id<'races'>;
  raceName: string;
  season: number;
  round: number;
  sessionType: SessionType;
  sessionStartAt: number;
  firstAttemptAt: number;
  deadlineAt: number;
  kind: 'poll' | 'timeout';
  /** The previous attempt's error, so a roster gap can hold off the timeout. */
  lastError?: string;
};

type OpenF1Session = {
  session_key: number;
  session_name: string;
  date_start: string;
};

type OpenF1Result = {
  driver_number: number;
  position: number;
  dnf: boolean;
  dns: boolean;
  dsq: boolean;
  /** False for drivers the official result leaves unranked (given a tail position by us). */
  ranked: boolean;
  /** Race and sprint only. Qualifying sends arrays here instead. */
  gapToLeaderSeconds?: number;
  lapsDown?: number;
  laps?: number;
  durationSeconds?: number;
  /** Qualifying only: the best lap in each part. */
  qualifyingSeconds?: Array<number | null>;
};

/**
 * The display-only timing fields of a `session_result` row. Never fatal: a
 * shape we do not recognise just leaves the gap out. `gap_to_leader` is
 * seconds, or "+1 LAP" / "+2 LAPS" for a lapped finisher, or null.
 * Qualifying sends `duration` as one best lap per part ([Q1, Q2, Q3], null
 * where the driver set no time), kept as `qualifyingSeconds`.
 */
export function parseResultTiming(item: Record<string, unknown>): {
  gapToLeaderSeconds?: number;
  lapsDown?: number;
  laps?: number;
  durationSeconds?: number;
  qualifyingSeconds?: Array<number | null>;
} {
  const timing: {
    gapToLeaderSeconds?: number;
    lapsDown?: number;
    laps?: number;
    durationSeconds?: number;
    qualifyingSeconds?: Array<number | null>;
  } = {};
  const gap = item.gap_to_leader;
  if (typeof gap === 'number' && Number.isFinite(gap) && gap >= 0) {
    timing.gapToLeaderSeconds = gap;
  } else if (typeof gap === 'string') {
    const lapped = /^\+?\s*(\d+)\s*LAPS?$/i.exec(gap.trim());
    if (lapped) {
      timing.lapsDown = Number(lapped[1]);
    }
  }
  if (
    typeof item.number_of_laps === 'number' &&
    Number.isInteger(item.number_of_laps) &&
    item.number_of_laps >= 0
  ) {
    timing.laps = item.number_of_laps;
  }
  if (
    typeof item.duration === 'number' &&
    Number.isFinite(item.duration) &&
    item.duration > 0
  ) {
    timing.durationSeconds = item.duration;
  } else if (Array.isArray(item.duration)) {
    const parts = item.duration.map((lap) =>
      typeof lap === 'number' && Number.isFinite(lap) && lap > 0 ? lap : null,
    );
    if (parts.some((lap) => lap !== null)) {
      timing.qualifyingSeconds = parts;
    }
  }
  return timing;
}

export function getFallbackWindow(
  sessionType: SessionType,
  sessionStartAt: number,
) {
  const expectedEndAt = sessionStartAt + EXPECTED_DURATION[sessionType];
  return {
    expectedEndAt,
    firstAttemptAt:
      sessionStartAt + EARLIEST_END[sessionType] + FIRST_ATTEMPT_DELAY,
    deadlineAt: expectedEndAt + DEADLINE_AFTER_EXPECTED_END,
  };
}

export function getSessionStarts(
  race: Pick<
    Doc<'races'>,
    | 'hasSprint'
    | 'qualiStartAt'
    | 'sprintQualiStartAt'
    | 'sprintStartAt'
    | 'raceStartAt'
  >,
): Array<{ sessionType: SessionType; sessionStartAt: number }> {
  const starts: Partial<Record<SessionType, number>> = {
    quali: race.qualiStartAt,
    sprint_quali: race.sprintQualiStartAt,
    sprint: race.sprintStartAt,
    race: race.raceStartAt,
  };

  return getSessionsForWeekend(Boolean(race.hasSprint)).flatMap(
    (sessionType) => {
      const sessionStartAt = starts[sessionType];
      return sessionStartAt === undefined
        ? []
        : [{ sessionType, sessionStartAt }];
    },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseOpenF1Sessions(value: unknown): OpenF1Session[] {
  if (!Array.isArray(value)) {
    throw new Error('OpenF1 sessions response was not an array');
  }

  return value.flatMap((item) => {
    if (
      !isRecord(item) ||
      typeof item.session_key !== 'number' ||
      typeof item.session_name !== 'string' ||
      typeof item.date_start !== 'string'
    ) {
      return [];
    }
    return [
      {
        session_key: item.session_key,
        session_name: item.session_name,
        date_start: item.date_start,
      },
    ];
  });
}

export function parseOpenF1Results(value: unknown): OpenF1Result[] {
  if (!Array.isArray(value)) {
    throw new Error('OpenF1 session result response was not an array');
  }

  const rawRows = value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.driver_number !== 'number' ||
      (typeof item.position !== 'number' && item.position !== null) ||
      typeof item.dnf !== 'boolean' ||
      typeof item.dns !== 'boolean' ||
      typeof item.dsq !== 'boolean'
    ) {
      throw new Error('OpenF1 returned an incomplete result row');
    }
    return {
      driver_number: item.driver_number,
      position: item.position,
      dnf: item.dnf,
      dns: item.dns,
      dsq: item.dsq,
      ...parseResultTiming(item),
    };
  });

  if (rawRows.length < 5) {
    throw new Error(
      `OpenF1 returned only ${rawRows.length} classified drivers`,
    );
  }

  const numbers = new Set(rawRows.map((row) => row.driver_number));
  const numericPositions = rawRows.flatMap((row) =>
    row.position === null ? [] : [row.position],
  );
  const positions = new Set(numericPositions);
  if (
    numbers.size !== rawRows.length ||
    positions.size !== numericPositions.length
  ) {
    throw new Error('OpenF1 returned duplicate drivers or positions');
  }
  if (
    rawRows.some(
      (row) =>
        (row.position !== null &&
          (!Number.isInteger(row.position) || row.position < 1)) ||
        !Number.isInteger(row.driver_number),
    )
  ) {
    throw new Error('OpenF1 returned an invalid driver number or position');
  }

  const classified = rawRows
    .filter(
      (row): row is typeof row & { position: number } => row.position !== null,
    )
    .sort((a, b) => a.position - b.position);
  if (classified.some((row, index) => row.position !== index + 1)) {
    throw new Error('OpenF1 returned a non-contiguous classification');
  }
  // A null position with no flag set means OpenF1 knows the driver did not
  // classify but not why. That is still usable: they go in the unranked tail
  // as 'nc', and the reconciler refuses to apply anything that would move a
  // driver out of the middle of the order.
  const unclassified = rawRows.filter((row) => row.position === null);

  // OpenF1 leaves DNF/DNS/DSQ positions null and returns those rows after the
  // classified finishers in official order. Assign trailing positions so the
  // app can retain its full-grid classification and derive H2H winners.
  return [
    ...classified.map((row) => ({ ...row, ranked: true })),
    ...unclassified.map((row, index) => ({
      ...row,
      position: classified.length + index + 1,
      ranked: false,
    })),
  ];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * How far OpenF1's `date_start` may sit from our scheduled start.
 *
 * OpenF1 records when a session actually started, so a delay moves it. The
 * window was ±10 minutes until Singapore 2026 qualifying started 30 minutes
 * late: discovery matched nothing, OpenF1 answered that with 404 "No results
 * found.", and both the official and live-timing paths (plus the admin fetch)
 * read it as "result not ready yet" until the poll deadline. Every caller picks
 * its session by name, and no two sessions in this span share one, so a wide
 * window costs nothing. Late is the realistic direction (red flags, rain).
 */
const SESSION_DISCOVERY_EARLY = 60 * MINUTE;
const SESSION_DISCOVERY_LATE = 4 * 60 * MINUTE;

export function buildSessionDiscoveryUrl(
  year: number,
  sessionStartAt: number,
): URL {
  const url = new URL('https://api.openf1.org/v1/sessions');
  url.searchParams.set('year', String(year));
  // In OpenF1's `date_start>=value` syntax, `>` is part of the parameter
  // name and `=` is the standard query delimiter.
  url.searchParams.set(
    'date_start>',
    new Date(sessionStartAt - SESSION_DISCOVERY_EARLY).toISOString(),
  );
  url.searchParams.set(
    'date_start<',
    new Date(sessionStartAt + SESSION_DISCOVERY_LATE).toISOString(),
  );
  return url;
}

/**
 * The sessions OpenF1 has near a scheduled start.
 *
 * OpenF1 answers a query that matches nothing with 404 "No results found.",
 * the same words it uses for a session that exists but has no classification
 * yet. Read raw, a discovery miss looked exactly like "result not ready" and
 * nobody could tell the poller was looking in the wrong place. An empty window
 * is an empty list, so callers report "OpenF1 has not exposed the session".
 */
export async function discoverSessions(
  year: number,
  sessionStartAt: number,
): Promise<OpenF1Session[]> {
  try {
    return parseOpenF1Sessions(
      await fetchJson(buildSessionDiscoveryUrl(year, sessionStartAt)),
    );
  } catch (error) {
    if (isMissingSessionResults(error)) {
      return [];
    }
    throw error;
  }
}

async function findOpenF1Session(args: {
  season: number;
  sessionType: SessionType;
  sessionStartAt: number;
  raceName: string;
}): Promise<OpenF1Session> {
  const sessions = await discoverSessions(args.season, args.sessionStartAt);
  const allowedNames = OPEN_F1_SESSION_NAMES[args.sessionType];
  const session = sessions.find((candidate) =>
    allowedNames.includes(candidate.session_name),
  );
  if (!session) {
    throw new Error(`OpenF1 has not exposed the ${args.raceName} session yet`);
  }
  return session;
}

/**
 * When OpenF1 says a session actually started, or null if it cannot say.
 *
 * The polling deadline is keyed to the scheduled start, so a long delay could
 * run it out before the session had even finished. The deadline is moved to
 * follow the real start instead; the discovery window bounds how far.
 */
async function findActualStartAt(task: PollTask): Promise<number | null> {
  try {
    const session = await findOpenF1Session(task);
    const startAt = new Date(session.date_start).getTime();
    return Number.isFinite(startAt) ? startAt : null;
  } catch {
    return null;
  }
}

const RATE_LIMIT_RETRIES = 4;
const RATE_LIMIT_BACKOFF_MS = 2_000;
const TOKEN_EXPIRY_SKEW_MS = 30_000;

let tokenCache: { accessToken: string; expiresAt: number } | null = null;

export class OpenF1AuthenticationError extends Error {
  override name = 'OpenF1AuthenticationError';
}

function parseTokenResponse(value: unknown): {
  accessToken: string;
  expiresIn: number;
} {
  const expiresIn =
    isRecord(value) &&
    (typeof value.expires_in === 'number' ||
      typeof value.expires_in === 'string')
      ? Number(value.expires_in)
      : Number.NaN;
  if (
    !isRecord(value) ||
    typeof value.access_token !== 'string' ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    throw new OpenF1AuthenticationError('OpenF1 token response was incomplete');
  }
  return { accessToken: value.access_token, expiresIn };
}

/** Exchange the paid-plan credentials without ever persisting the token. */
export async function fetchOpenF1AccessToken(
  forceRefresh = false,
): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && tokenCache && tokenCache.expiresAt > now) {
    return tokenCache.accessToken;
  }

  const username = env.OPEN_F1_USERNAME;
  const password = env.OPEN_F1_PASSWORD;
  if (!username || !password) {
    throw new OpenF1AuthenticationError(
      'OPEN_F1_USERNAME and OPEN_F1_PASSWORD are not configured',
    );
  }

  const body = new URLSearchParams({
    grant_type: 'password',
    username,
    password,
  });
  let response: Response;
  try {
    response = await fetch('https://api.openf1.org/token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
  } catch (error) {
    throw new OpenF1AuthenticationError(
      `OpenF1 token exchange failed: ${errorMessage(error)}`,
    );
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new OpenF1AuthenticationError(
      `OpenF1 token exchange failed with HTTP ${response.status}${
        detail ? `: ${detail.slice(0, 300)}` : ''
      }`,
    );
  }

  let tokenPayload: unknown;
  try {
    tokenPayload = (await response.json()) as unknown;
  } catch (error) {
    throw new OpenF1AuthenticationError(
      `OpenF1 token response was not JSON: ${errorMessage(error)}`,
    );
  }
  const parsed = parseTokenResponse(tokenPayload);
  tokenCache = {
    accessToken: parsed.accessToken,
    expiresAt: now + parsed.expiresIn * 1_000 - TOKEN_EXPIRY_SKEW_MS,
  };
  return parsed.accessToken;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * OpenF1 closes the free tier to anonymous callers for as long as any F1
 * session is running, past sessions included, and answers 401 with this in the
 * body. It is a posture, not an outage: it clears by itself when the session
 * ends.
 *
 * Worth naming because it is indistinguishable from a real 401 by status
 * alone, and the two want opposite handling — this one is "come back later",
 * a genuine one is "our access is broken".
 */
const LIVE_SESSION_RESTRICTION = /live .*session in progress/i;

export function isLiveSessionRestriction(error: unknown): boolean {
  return LIVE_SESSION_RESTRICTION.test(errorMessage(error));
}

/**
 * A refusal we only got because OpenF1's own token endpoint was down (5xx or
 * unreachable), so `fetchJson` fell back to anonymous. Paired with the
 * live-session block it is the same "come back later": nothing on our side is
 * broken, and a once-a-minute poll that throws on it pages Sentry every tick.
 * A token failure that is about our credentials (4xx, unset env) still counts
 * as broken access.
 */
const TOKEN_ENDPOINT_OUTAGE =
  /sent anonymously: OpenF1 token exchange failed(?: with HTTP 5\d\d|:)/;

export function isTokenEndpointOutage(error: unknown): boolean {
  return TOKEN_ENDPOINT_OUTAGE.test(errorMessage(error));
}

/**
 * OpenF1 classified a car number our roster does not have: a stand-in driver
 * nobody has added yet. Unlike every other poll failure this one never fixes
 * itself, so waiting is pointless and timing out is wrong. At Mexico City 2026
 * it failed quietly 25 times, then the deadline marked qualifying `timed_out`
 * and the cron never looked at it again: results sat unpublished for 20 hours
 * after Hirakawa replaced Ocon.
 *
 * So a roster gap does two things the generic retry does not. It throws at the
 * end of the run, which reaches Sentry and names the number, and it holds off
 * the timeout, so the poll publishes on its own once `seed:applyLineup` adds
 * the driver. `RACE_LOOKBACK` still bounds how long it keeps trying.
 */
const UNMAPPED_DRIVER = /Unmapped OpenF1 driver number\(s\)/;

export function isRosterGap(error: unknown): boolean {
  return UNMAPPED_DRIVER.test(
    typeof error === 'string' ? error : errorMessage(error),
  );
}

/**
 * Whether a poll past its deadline should be given up on now. A poll whose
 * last failure was a roster gap is not: see `isRosterGap`.
 */
export function shouldTimeOut(args: {
  kind: 'poll' | 'timeout';
  now: number;
  deadlineAt: number;
  lastError: string | undefined;
}): boolean {
  return (
    args.kind === 'timeout' &&
    args.now > args.deadlineAt &&
    !(args.lastError !== undefined && isRosterGap(args.lastError))
  );
}

/**
 * OpenF1 answers `session_result` with 404 `"No results found."` for a session
 * it knows about but has not classified yet. The smoke test only reads, so a
 * session without results is nothing to fix: it is the same "come back later"
 * as the live-session block, and failing the deploy on it would mean no fix
 * can ship between a session appearing and its result being published.
 */
const MISSING_SESSION_RESULTS = /HTTP 404[\s\S]*no results found/i;

export function isMissingSessionResults(error: unknown): boolean {
  return MISSING_SESSION_RESULTS.test(errorMessage(error));
}

/**
 * Practice is the one session type whose entry list is not our roster: teams
 * run reserves in FP1, and `practiceResults` reads their names from OpenF1's
 * own per-session driver list rather than the `drivers` table. So an unmapped
 * number in a practice result is expected, not a gap in the deployed map, and
 * the smoke test's roster check does not apply to it.
 */
export function isPracticeSession(sessionName: string): boolean {
  return /practice/i.test(sessionName);
}

/**
 * OpenF1's free tier rate-limits bursts, which a season-wide sweep hits easily.
 * Back off and retry on 429 rather than reporting the whole session as
 * unverifiable.
 */
export async function fetchJson(url: URL): Promise<unknown> {
  let accessToken: string | null = null;
  // Kept so a refusal of the anonymous fallback says why we were anonymous.
  // Otherwise a broken paid login only shows up as a console warning, and the
  // poll records OpenF1's live-session 401 as if that were the whole story.
  let authFailure: string | null = null;
  try {
    accessToken = await fetchOpenF1AccessToken();
  } catch (error) {
    // Paid access is an enhancement to the existing ingestion path. If the
    // subscription, credentials, or token endpoint are unavailable, keep the
    // anonymous request working so post-session results still arrive.
    authFailure = errorMessage(error);
    console.warn(`OpenF1 authentication unavailable: ${authFailure}`);
  }

  let refreshedAfterUnauthorized = false;
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    if (response.ok) {
      return (await response.json()) as unknown;
    }
    if (response.status === 401 && accessToken && !refreshedAfterUnauthorized) {
      refreshedAfterUnauthorized = true;
      tokenCache = null;
      try {
        accessToken = await fetchOpenF1AccessToken(true);
      } catch (error) {
        authFailure = errorMessage(error);
        console.warn(
          `OpenF1 token refresh unavailable; retrying anonymously: ${authFailure}`,
        );
        accessToken = null;
      }
      attempt -= 1;
      continue;
    }
    if (response.status !== 429 || attempt >= RATE_LIMIT_RETRIES) {
      // The body carries the only account of why. Without it every refusal
      // reads as a bare "HTTP 401", which is what made a routine live-session
      // block look like broken credentials in the deploy log.
      const detail = await response.text().catch(() => '');
      throw new Error(
        `OpenF1 request failed with HTTP ${response.status}${
          detail ? `: ${detail.slice(0, 300)}` : ''
        }${
          response.status === 401 && authFailure
            ? ` (sent anonymously: ${authFailure.slice(0, 200)})`
            : ''
        }`,
      );
    }
    const retryAfter = Number(response.headers.get('retry-after'));
    await sleep(
      Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1_000
        : RATE_LIMIT_BACKOFF_MS * 2 ** attempt,
    );
  }
}

export type DriverStatusEntry = {
  driverId: Id<'drivers'>;
  status: DriverStatus;
};

export type ResultTimingEntry = {
  driverId: Id<'drivers'>;
  gapToLeaderSeconds?: number;
  lapsDown?: number;
  laps?: number;
  durationSeconds?: number;
  qualifyingSeconds?: Array<number | null>;
};

export type OfficialClassification = {
  openF1SessionKey: number;
  classification: Array<Id<'drivers'>>;
  dnfDriverIds: Array<Id<'drivers'>>;
  driverStatuses: Array<DriverStatusEntry>;
  /** Race and sprint gaps, qualifying lap times, for display. */
  timing: Array<ResultTimingEntry>;
};

/** Sessions whose `session_result` carries gaps or lap times. */
const TIMED_SESSIONS: ReadonlySet<SessionType> = new Set([
  'race',
  'sprint',
  'quali',
  'sprint_quali',
]);

export const resultTimingValidator = v.array(
  v.object({
    driverId: v.id('drivers'),
    gapToLeaderSeconds: v.optional(v.number()),
    lapsDown: v.optional(v.number()),
    laps: v.optional(v.number()),
    durationSeconds: v.optional(v.number()),
    qualifyingSeconds: v.optional(v.array(v.union(v.number(), v.null()))),
  }),
);

/** DSQ outranks DNF outranks DNS when OpenF1 sets more than one flag. */
export function toDriverStatus(row: {
  dnf: boolean;
  dns: boolean;
  dsq: boolean;
}): DriverStatus | undefined {
  if (row.dsq) {
    return 'dsq';
  }
  if (row.dns) {
    return 'dns';
  }
  if (row.dnf) {
    return 'dnf';
  }
  return undefined;
}

/**
 * Resolve a session's official classification from OpenF1 and map it onto our
 * driver ids. Shared by the publish fallback (`pollDueResults`) and the
 * post-publish reconciliation in `resultsRecheck`, so both read the same
 * source of truth and apply the same validation.
 */
export async function fetchOfficialClassification(args: {
  season: number;
  sessionType: SessionType;
  sessionStartAt: number;
  raceName: string;
  driverByNumber: Map<number, Id<'drivers'>>;
  /** Automatic publication must wait for the whole session to finish. */
  requireSessionFinished?: boolean;
}): Promise<OfficialClassification> {
  const session = await findOpenF1Session(args);

  const resultsUrl = new URL('https://api.openf1.org/v1/session_result');
  resultsUrl.searchParams.set('session_key', String(session.session_key));
  const rows = parseOpenF1Results(await fetchJson(resultsUrl));
  if (args.requireSessionFinished) {
    const raceControlUrl = new URL('https://api.openf1.org/v1/race_control');
    raceControlUrl.searchParams.set('session_key', String(session.session_key));
    const messages = parseRaceControlMessages(await fetchJson(raceControlUrl));
    if (findSessionFinishedAt(messages, args.sessionType) === undefined) {
      throw new Error(
        'OpenF1 race control has not reported the session as over',
      );
    }
  }
  const unmapped = rows
    .map((row) => row.driver_number)
    .filter((number) => !args.driverByNumber.has(number));
  if (unmapped.length > 0) {
    throw new Error(`Unmapped OpenF1 driver number(s): ${unmapped.join(', ')}`);
  }

  return {
    openF1SessionKey: session.session_key,
    classification: rows.map((row) =>
      args.driverByNumber.get(row.driver_number)!,
    ),
    dnfDriverIds: rows
      .filter((row) => row.dnf || row.dns || row.dsq)
      .map((row) => args.driverByNumber.get(row.driver_number)!),
    timing: TIMED_SESSIONS.has(args.sessionType)
      ? rows.map((row) => {
          const entry: ResultTimingEntry = {
            driverId: args.driverByNumber.get(row.driver_number)!,
          };
          if (row.gapToLeaderSeconds !== undefined) {
            entry.gapToLeaderSeconds = row.gapToLeaderSeconds;
          }
          if (row.lapsDown !== undefined) {
            entry.lapsDown = row.lapsDown;
          }
          if (row.laps !== undefined) {
            entry.laps = row.laps;
          }
          if (row.durationSeconds !== undefined) {
            entry.durationSeconds = row.durationSeconds;
          }
          if (row.qualifyingSeconds !== undefined) {
            entry.qualifyingSeconds = row.qualifyingSeconds;
          }
          return entry;
        })
      : [],
    // Trust an explicit flag when OpenF1 sets one; fall back to 'nc' when it
    // only tells us the driver has no position.
    driverStatuses: rows.flatMap((row) => {
      const status = toDriverStatus(row);
      if (status === undefined && row.ranked) {
        return [];
      }
      return [
        {
          driverId: args.driverByNumber.get(row.driver_number)!,
          status: status ?? 'nc',
        },
      ];
    }),
  };
}

/**
 * The classification as live timing has it, plus everything needed to decide
 * whether it can be trusted yet.
 *
 * Read when `session_result` is not available. See `openF1LiveTiming` for why
 * the race-control gate makes this safe rather than a guess.
 */
export type LiveTimingClassification = {
  openF1SessionKey: number;
  /** When the session ended, per race control. */
  finishedAt: number;
  /** The earliest moment the position feed is trusted. */
  settledAt: number;
  /** Driver numbers, finishing order. */
  order: number[];
  classification: Array<Id<'drivers'>>;
  /** Everything the stewards still have open, wherever it sits in the order. */
  pending: PendingInvestigation[];
  /** The subset near the front, which is what makes the result provisional. */
  pendingInZone: PendingInvestigation[];
  /** True when a stewards' decision could still move the scoring positions. */
  provisional: boolean;
  /** Whether the position feed has had long enough to settle. */
  settled: boolean;
};

export async function fetchLiveTimingClassification(args: {
  season: number;
  sessionType: SessionType;
  sessionStartAt: number;
  raceName: string;
  driverByNumber: Map<number, Id<'drivers'>>;
  now: number;
}): Promise<LiveTimingClassification> {
  const session = await findOpenF1Session(args);

  const raceControlUrl = new URL('https://api.openf1.org/v1/race_control');
  raceControlUrl.searchParams.set('session_key', String(session.session_key));
  const messages = parseRaceControlMessages(await fetchJson(raceControlUrl));
  const finishedAt = findSessionFinishedAt(messages, args.sessionType);
  if (finishedAt === undefined) {
    throw new Error('OpenF1 race control has not reported the session as over');
  }

  const positionUrl = new URL('https://api.openf1.org/v1/position');
  positionUrl.searchParams.set('session_key', String(session.session_key));
  const order = deriveFinalOrder(
    parseOpenF1PositionRows(await fetchJson(positionUrl)),
  );

  const unmapped = order.filter((number) => !args.driverByNumber.has(number));
  if (unmapped.length > 0) {
    throw new Error(`Unmapped OpenF1 driver number(s): ${unmapped.join(', ')}`);
  }

  const pending = findPendingInvestigations(messages, finishedAt);
  const { provisional, pendingInZone } = evaluateLiveTimingGate({
    order,
    pending,
    zone: LIVE_TIMING_GATE_ZONE,
  });
  const settledAt = finishedAt + LIVE_TIMING_SETTLE_MS;

  return {
    openF1SessionKey: session.session_key,
    finishedAt,
    settledAt,
    order,
    classification: order.map((number) => args.driverByNumber.get(number)!),
    pending,
    pendingInZone,
    provisional,
    settled: args.now >= settledAt,
  };
}

/**
 * Car number to driver for one round. Round-scoped because a number can pass
 * between drivers mid-season: see `driverNumbersForRound`.
 */
export async function loadDriverNumberMap(
  ctx: { runQuery: ActionCtx['runQuery'] },
  race: { season: number; round: number },
): Promise<Map<number, Id<'drivers'>>> {
  const mappings: Array<{ number: number; driverId: Id<'drivers'> }> =
    await ctx.runQuery(internal.openF1Results.getDriverNumberMap, {
      season: race.season,
      round: race.round,
    });
  return new Map(mappings.map(({ number, driverId }) => [number, driverId]));
}

export const getDuePolls = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, args): Promise<PollTask[]> => {
    const races = await ctx.db
      .query('races')
      .withIndex('by_raceStartAt', (q) =>
        q.gte('raceStartAt', args.now - RACE_LOOKBACK),
      )
      .take(10);
    const tasks: PollTask[] = [];

    for (const race of races) {
      if (race.status === 'cancelled') {
        continue;
      }
      for (const { sessionType, sessionStartAt } of getSessionStarts(race)) {
        const { firstAttemptAt, deadlineAt } = getFallbackWindow(
          sessionType,
          sessionStartAt,
        );
        if (args.now < firstAttemptAt) {
          continue;
        }

        const result = await ctx.db
          .query('results')
          .withIndex('by_race_session', (q) =>
            q.eq('raceId', race._id).eq('sessionType', sessionType),
          )
          .unique();
        if (result) {
          continue;
        }

        const poll = await ctx.db
          .query('openF1ResultPolls')
          .withIndex('by_raceId_and_sessionType', (q) =>
            q.eq('raceId', race._id).eq('sessionType', sessionType),
          )
          .unique();
        if (
          poll?.status === 'published' ||
          poll?.status === 'already_published' ||
          poll?.status === 'timed_out'
        ) {
          continue;
        }

        tasks.push({
          raceId: race._id,
          raceName: race.name,
          season: race.season,
          round: race.round,
          sessionType,
          sessionStartAt,
          firstAttemptAt,
          deadlineAt,
          kind: args.now > deadlineAt ? 'timeout' : 'poll',
          lastError: poll?.lastError,
        });
      }
    }

    return tasks.slice(0, 8);
  },
});

export const getDriverNumberMap = internalQuery({
  args: { season: v.number(), round: v.number() },
  handler: async (ctx, args) => {
    const drivers = await ctx.db.query('drivers').take(40);
    const stints = await loadStintsForSeason(ctx, args.season);
    return [
      ...driverNumbersForRound(drivers, stints, args.round, args.season),
    ].map(([number, driverId]) => ({ number, driverId }));
  },
});

/**
 * Every car number on the roster, whoever holds it, and every number a driver
 * raced under in an earlier season (`pastCarNumbers`). Only for the deploy
 * smoke test, which asks whether a number is known at all, not whose it is.
 * It reads a 2026 race, so Norris's #1 has to count after he moved to #4.
 */
export const getRosterNumbers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const drivers = await ctx.db.query('drivers').take(40);
    return [
      ...drivers.flatMap((driver) =>
        driver.number === undefined ? [] : [driver.number],
      ),
      ...pastCarNumbers(),
    ];
  },
});

export const recordAttempt = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    firstAttemptAt: v.number(),
    deadlineAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('openF1ResultPolls')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        status: 'polling',
        attemptCount: existing.attemptCount + 1,
        lastAttemptAt: now,
        lastError: undefined,
        updatedAt: now,
      });
      return;
    }
    await ctx.db.insert('openF1ResultPolls', {
      raceId: args.raceId,
      sessionType: args.sessionType,
      status: 'polling',
      attemptCount: 1,
      firstAttemptAt: args.firstAttemptAt,
      deadlineAt: args.deadlineAt,
      lastAttemptAt: now,
      updatedAt: now,
    });
  },
});

/**
 * Store a session's official finishing gaps on its result, and nothing else.
 * Kept apart from publishing so gaps can never change a classification, a
 * score or a notification (the silent-rescore invariant). A result that is
 * not there yet, or a session without gaps, is left alone.
 */
export const recordResultTiming = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: v.union(
      v.literal('quali'),
      v.literal('sprint_quali'),
      v.literal('sprint'),
      v.literal('race'),
    ),
    timing: resultTimingValidator,
  },
  handler: async (ctx, args) => {
    if (args.timing.length === 0) {
      return { recorded: false };
    }
    const result = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();
    if (!result) {
      return { recorded: false };
    }
    await ctx.db.patch('results', result._id, { timing: args.timing });
    return { recorded: true };
  },
});

export const recordOutcome = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    status: v.union(
      v.literal('retrying'),
      v.literal('published'),
      v.literal('already_published'),
      v.literal('timed_out'),
    ),
    error: v.optional(v.string()),
    openF1SessionKey: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('openF1ResultPolls')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();
    const now = Date.now();
    if (!existing) {
      return;
    }
    await ctx.db.patch(existing._id, {
      status: args.status,
      lastError: args.error,
      openF1SessionKey: args.openF1SessionKey,
      publishedAt: args.status === 'published' ? now : undefined,
      updatedAt: now,
    });
  },
});

export const pollDueResults = internalAction({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const tasks: PollTask[] = await ctx.runQuery(
      internal.openF1Results.getDuePolls,
      { now },
    );
    if (tasks.length === 0) {
      return { processed: 0 };
    }

    const rosterGaps: string[] = [];

    for (const task of tasks) {
      const driverByNumber = await loadDriverNumberMap(ctx, task);
      await ctx.runMutation(internal.openF1Results.recordAttempt, {
        raceId: task.raceId,
        sessionType: task.sessionType,
        firstAttemptAt: task.firstAttemptAt,
        deadlineAt: task.deadlineAt,
      });

      const actualStartAt =
        task.kind === 'timeout' ? await findActualStartAt(task) : null;
      const deadlineAt =
        actualStartAt === null
          ? task.deadlineAt
          : Math.max(
              task.deadlineAt,
              getFallbackWindow(task.sessionType, actualStartAt).deadlineAt,
            );
      if (
        shouldTimeOut({
          kind: task.kind,
          now,
          deadlineAt,
          lastError: task.lastError,
        })
      ) {
        await ctx.runMutation(internal.openF1Results.recordOutcome, {
          raceId: task.raceId,
          sessionType: task.sessionType,
          status: 'timed_out',
          error: 'No valid OpenF1 result arrived before the polling deadline',
        });
        continue;
      }

      let openF1SessionKey: number | undefined;
      try {
        const official = await fetchOfficialClassification({
          season: task.season,
          sessionType: task.sessionType,
          sessionStartAt: task.sessionStartAt,
          raceName: task.raceName,
          driverByNumber,
          requireSessionFinished: true,
        });
        openF1SessionKey = official.openF1SessionKey;
        const { classification, dnfDriverIds, driverStatuses } = official;
        const outcome: { status: 'published' | 'already_published' } =
          await ctx.runMutation(internal.results.autoPublishResults, {
            raceId: task.raceId,
            sessionType: task.sessionType,
            classification,
            dnfDriverIds,
            driverStatuses,
          });
        await ctx.runMutation(internal.openF1Results.recordResultTiming, {
          raceId: task.raceId,
          sessionType: task.sessionType,
          timing: official.timing,
        });
        await ctx.runMutation(internal.openF1Results.recordOutcome, {
          raceId: task.raceId,
          sessionType: task.sessionType,
          status: outcome.status,
          openF1SessionKey,
        });
      } catch (error) {
        // `session_result` is not there yet. It can lag the flag by over an
        // hour, which is far too long to leave players without scores, so fall
        // back to live timing when race control says the order is settled and
        // the stewards are holding nothing near the top of it.
        const fallback = await publishFromLiveTiming(ctx, task, driverByNumber);
        await ctx.runMutation(internal.openF1Results.recordOutcome, {
          raceId: task.raceId,
          sessionType: task.sessionType,
          status: fallback.status === 'published' ? 'published' : 'retrying',
          error:
            fallback.status === 'published'
              ? undefined
              : `${errorMessage(error)} | live timing: ${fallback.reason}`.slice(
                  0,
                  500,
                ),
          openF1SessionKey: fallback.openF1SessionKey ?? openF1SessionKey,
        });
        if (fallback.status !== 'published' && isRosterGap(error)) {
          rosterGaps.push(
            `${task.raceName} ${task.sessionType}: ${errorMessage(error)}`,
          );
        }
      }
    }

    // Thrown after the loop so one session's gap cannot stop the others
    // publishing. It repeats every tick until the driver is added, which is
    // the point: nothing else will publish that session.
    if (rosterGaps.length > 0) {
      throw new Error(
        `OpenF1 result blocked on the roster. Add the driver to seed.ts and ` +
          `run seed:applyLineup --prod. ${rosterGaps.join('; ')}`,
      );
    }

    return { processed: tasks.length };
  },
});

/**
 * Lap times for a qualifying result published from live timing.
 *
 * That path has no `session_result`, so the result went out with no times and
 * stayed that way until the +3h recheck: a sprint qualifying classification
 * on the TRMNL with an empty time column all evening. The laps feed has the
 * same facts, split into segments the way the live board splits them. The
 * recheck still replaces them with the official ones. Display only, and never
 * throws: a missing time is the state we were already in.
 */
async function recordLiveQualifyingTiming(
  ctx: ActionCtx,
  task: PollTask,
  sessionKey: number | undefined,
  driverByNumber: Map<number, Id<'drivers'>>,
) {
  if (
    sessionKey === undefined ||
    (task.sessionType !== 'quali' && task.sessionType !== 'sprint_quali')
  ) {
    return;
  }
  try {
    const lapsUrl = new URL('https://api.openf1.org/v1/laps');
    lapsUrl.searchParams.set('session_key', String(sessionKey));
    const raceControlUrl = new URL('https://api.openf1.org/v1/race_control');
    raceControlUrl.searchParams.set('session_key', String(sessionKey));
    const [laps, raceControl] = await Promise.all([
      fetchJson(lapsUrl),
      fetchJson(raceControlUrl),
    ]);
    const byDriver = qualifyingSecondsByDriver(laps, raceControl);
    if (!byDriver) {
      return;
    }
    const timing: ResultTimingEntry[] = [...byDriver].flatMap(
      ([number, qualifyingSeconds]) => {
        const driverId = driverByNumber.get(number);
        return driverId && qualifyingSeconds.some((lap) => lap !== null)
          ? [{ driverId, qualifyingSeconds }]
          : [];
      },
    );
    await ctx.runMutation(internal.openF1Results.recordResultTiming, {
      raceId: task.raceId,
      sessionType: task.sessionType,
      timing,
    });
  } catch (error) {
    console.warn(
      `Live qualifying times unavailable for ${task.raceName} ${task.sessionType}: ${errorMessage(error)}`,
    );
  }
}

/**
 * Try the live-timing path for one session. Never throws: a failure here just
 * means the caller records a retry and the next poll tries again.
 */
async function publishFromLiveTiming(
  ctx: ActionCtx,
  task: PollTask,
  driverByNumber: Map<number, Id<'drivers'>>,
): Promise<{
  status: 'published' | 'skipped';
  reason: string;
  openF1SessionKey?: number;
}> {
  try {
    const live = await fetchLiveTimingClassification({
      season: task.season,
      sessionType: task.sessionType,
      sessionStartAt: task.sessionStartAt,
      raceName: task.raceName,
      driverByNumber,
      now: Date.now(),
    });

    if (!live.settled) {
      return {
        status: 'skipped',
        reason: 'position feed still settling',
        openF1SessionKey: live.openF1SessionKey,
      };
    }

    // An open investigation deliberately does NOT hold publication. A
    // post-session penalty routinely takes hours, and players who watched the
    // session are not going to wait that long for a result they already know.
    // So publish the provisional classification the way the sport itself does
    // and let resultsRecheck amend it if the stewards move anyone.

    // No DNF/DSQ detail: live timing does not carry the flags, and every
    // backtested session placed retirees correctly by position alone. The
    // recheck fills in the statuses from the official feed when it lands.
    const outcome: { status: 'published' | 'already_published' } =
      await ctx.runMutation(internal.results.autoPublishResults, {
        raceId: task.raceId,
        sessionType: task.sessionType,
        classification: live.classification,
        dnfDriverIds: [],
      });
    if (outcome.status === 'published') {
      await recordLiveQualifyingTiming(
        ctx,
        task,
        live.openF1SessionKey,
        driverByNumber,
      );
    }
    const provisionalNote = live.provisional
      ? ` (provisional: stewards still hold ${live.pendingInZone
          .map((entry) => `#${entry.driverNumber}`)
          .join(', ')})`
      : '';
    return {
      status: outcome.status === 'published' ? 'published' : 'skipped',
      reason:
        outcome.status === 'published'
          ? `published ${live.classification.length} drivers from live timing${provisionalNote}`
          : 'already published',
      openF1SessionKey: live.openF1SessionKey,
    };
  } catch (error) {
    return { status: 'skipped', reason: errorMessage(error) };
  }
}

/**
 * What live timing currently says, without writing anything.
 *
 * The admin counterpart to the automatic path: it answers "what would you
 * publish, and why are you holding it?" so a human watching the session can
 * check the order against the broadcast and publish it themselves when the
 * gate is being cautious. Deliberately read-only — publication goes through
 * `results:adminPublishResults` like any other manual publish.
 */
export const adminPreviewLiveResults = action({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    ok: boolean;
    message: string;
    finishedAt?: number;
    settledAt?: number;
    settled?: boolean;
    provisional?: boolean;
    openF1SessionKey?: number;
    order?: Array<{
      position: number;
      driverId: Id<'drivers'>;
      driverNumber: number;
      code: string;
      displayName: string;
      team: string;
      blocked: boolean;
    }>;
    stewardsMessages?: string[];
  }> => {
    // Admin enforcement lives in getManualFetchTask, which every path here
    // goes through; an action has no `db` to check identity against itself.
    const task = await ctx.runQuery(internal.openF1Results.getManualFetchTask, {
      raceId: args.raceId,
      sessionType: args.sessionType,
    });
    if (task.alreadyPublished) {
      return {
        ok: false,
        message: `${SESSION_LABELS_FULL[args.sessionType]} results are already published.`,
      };
    }

    const driverByNumber = await loadDriverNumberMap(ctx, task);
    try {
      const live = await fetchLiveTimingClassification({
        season: task.season,
        sessionType: args.sessionType,
        sessionStartAt: task.sessionStartAt,
        raceName: task.raceName,
        driverByNumber,
        now: Date.now(),
      });
      const flagged = new Set(
        live.pendingInZone.map((entry) => entry.driverNumber),
      );
      const drivers: Array<{
        driverId: Id<'drivers'>;
        number: number;
        code: string;
        displayName: string;
        team: string;
      }> = await ctx.runQuery(internal.openF1Results.getDriverDisplayMap, {});
      const byId = new Map(drivers.map((driver) => [driver.driverId, driver]));

      return {
        ok: true,
        message: live.provisional
          ? 'Provisional: the stewards still have something open near the front. Check the messages below against the broadcast.'
          : 'Live timing is settled and nothing is pending near the front.',
        finishedAt: live.finishedAt,
        settledAt: live.settledAt,
        settled: live.settled,
        provisional: live.provisional,
        openF1SessionKey: live.openF1SessionKey,
        order: live.classification.map((driverId, index) => {
          const driver = byId.get(driverId);
          return {
            position: index + 1,
            driverId,
            driverNumber: live.order[index]!,
            code: driver?.code ?? '???',
            displayName: driver?.displayName ?? 'Unknown driver',
            team: driver?.team ?? '',
            blocked: flagged.has(live.order[index]!),
          };
        }),
        stewardsMessages: live.pending.map((entry) => entry.message),
      };
    } catch (error) {
      return {
        ok: false,
        message: isLiveSessionRestriction(error)
          ? `OpenF1 blocks access while a session is running. (${errorMessage(error)})`
          : errorMessage(error),
      };
    }
  },
});

export const getDriverDisplayMap = internalQuery({
  args: {},
  handler: async (ctx) => {
    const drivers = await ctx.db.query('drivers').take(40);
    return drivers.flatMap((driver) =>
      driver.number === undefined
        ? []
        : [
            {
              driverId: driver._id,
              number: driver.number,
              code: driver.code,
              displayName: driver.displayName,
              team: driver.team ?? '',
            },
          ],
    );
  },
});

/**
 * The session the smoke test reads when it is not told one: the 2026 Belgian
 * Grand Prix race, long classified and never live again, so its answer only
 * changes if OpenF1 itself does. `scripts/convex/smoke-openf1.mjs` passes the
 * same key; the default is here so a hand-run `convex run
 * openF1Results:smokeTest` is a check, not an argument error.
 */
export const SMOKE_TEST_SESSION_KEY = 11334;

/**
 * Production-safe post-deployment smoke test. Exercises Convex outbound
 * networking, the same OpenF1 session discovery/result endpoints, response
 * validation, and the deployed driver-number mapping without writing data.
 */
export const smokeTest = internalAction({
  args: { sessionKey: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const sessionKey = args.sessionKey ?? SMOKE_TEST_SESSION_KEY;
    if (!Number.isInteger(sessionKey) || sessionKey <= 0) {
      throw new Error(
        `sessionKey must be a positive OpenF1 session key, got ${sessionKey}`,
      );
    }
    try {
      return await runSmokeTest(ctx, sessionKey);
    } catch (error) {
      // A live-session block is not a failed smoke test, and failing the
      // deploy on it means the app cannot ship on a race weekend -- the one
      // time shipping a fix matters most. Worse, Convex has already deployed
      // by the time this runs, so aborting here leaves the backend live and
      // the web bundle behind it.
      //
      // Every other error still throws: "OpenF1 changed under us" has to keep
      // blocking the deploy, which is the whole point of the check.
      if (isLiveSessionRestriction(error)) {
        console.warn(
          `OpenF1 smoke test skipped: ${errorMessage(error)}. ` +
            'Access is restricted while a session runs and returns by itself ' +
            'once it ends. Not treated as a deployment failure.',
        );
        return { ok: true, skipped: 'live_session_in_progress' as const };
      }
      if (error instanceof OpenF1AuthenticationError) {
        console.warn(
          `OpenF1 smoke test skipped: ${errorMessage(error)}. ` +
            'Paid access is unavailable; anonymous result polling remains enabled.',
        );
        return { ok: true, skipped: 'authentication_unavailable' as const };
      }
      if (isMissingSessionResults(error)) {
        console.warn(
          `OpenF1 smoke test skipped: ${errorMessage(error)}. ` +
            'The session has no published classification yet, which is a ' +
            'timing fact about that session, not a deployment failure.',
        );
        return { ok: true, skipped: 'results_not_published' as const };
      }
      throw error;
    }
  },
});

/**
 * The smoke test proper. Split out so the action above is only the decision of
 * what counts as a deployment failure.
 */
async function runSmokeTest(ctx: ActionCtx, sessionKey: number) {
  // Explicitly exercise the token endpoint. fetchJson deliberately falls back
  // to anonymous access, so relying on it alone would let a broken paid-plan
  // setup pass unnoticed outside a live session.
  await fetchOpenF1AccessToken(true);
  const sessionUrl = new URL('https://api.openf1.org/v1/sessions');
  sessionUrl.searchParams.set('session_key', String(sessionKey));
  const sessionRows = parseOpenF1Sessions(await fetchJson(sessionUrl));
  const sourceSession = sessionRows.find(
    (session) => session.session_key === sessionKey,
  );
  if (!sourceSession) {
    throw new Error(`OpenF1 session ${sessionKey} was not found`);
  }

  // Re-run the same time-window discovery used by the polling action.
  const sessionStartAt = new Date(sourceSession.date_start).getTime();
  if (!Number.isFinite(sessionStartAt)) {
    throw new Error('OpenF1 returned an invalid session start time');
  }
  const discoveredSessions = await discoverSessions(
    new Date(sessionStartAt).getUTCFullYear(),
    sessionStartAt,
  );
  if (
    !discoveredSessions.some(
      (session) =>
        session.session_key === sessionKey &&
        session.session_name === sourceSession.session_name,
    )
  ) {
    throw new Error('OpenF1 time-window session discovery did not round-trip');
  }

  const resultsUrl = new URL('https://api.openf1.org/v1/session_result');
  resultsUrl.searchParams.set('session_key', String(sessionKey));
  const results = parseOpenF1Results(await fetchJson(resultsUrl));
  const mappedNumbers = new Set<number>(
    await ctx.runQuery(internal.openF1Results.getRosterNumbers, {}),
  );
  const unmappedNumbers = results
    .map(({ driver_number }) => driver_number)
    .filter((number) => !mappedNumbers.has(number));
  // Practice is exempt: a reserve in FP1 is not on the roster by design, and
  // practice ingestion never looks them up there.
  const practice = isPracticeSession(sourceSession.session_name);
  if (unmappedNumbers.length > 0 && !practice) {
    throw new Error(
      `Deployed drivers are missing OpenF1 number(s): ${unmappedNumbers.join(', ')}`,
    );
  }
  if (unmappedNumbers.length > 0) {
    console.warn(
      `OpenF1 ${sourceSession.session_name} ran driver number(s) that are not ` +
        `on the roster: ${unmappedNumbers.join(', ')}. Expected in practice.`,
    );
  }

  return {
    ok: true,
    sessionKey: sessionKey,
    sessionName: sourceSession.session_name,
    driverCount: results.length,
    dnfCount: results.filter((row) => row.dnf || row.dns || row.dsq).length,
    firstDriverNumber: results[0]?.driver_number ?? null,
    lastDriverNumber: results.at(-1)?.driver_number ?? null,
  };
}

export const getAdminPollStatus = query({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args) => {
    // Null, not a throw: a subscription briefly runs without auth while the
    // client refreshes its token (a phone tab waking up), and a throw here
    // takes the whole admin page down to the error fallback.
    const viewer = await getViewer(ctx);
    if (!viewer?.isAdmin) {
      return null;
    }
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return null;
    }
    const start = getSessionStarts(race).find(
      (item) => item.sessionType === args.sessionType,
    );
    if (!start) {
      return null;
    }
    const poll = await ctx.db
      .query('openF1ResultPolls')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();
    const unattendedSetting = await ctx.db
      .query('unattendedResultSessions')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();
    return {
      ...getFallbackWindow(args.sessionType, start.sessionStartAt),
      poll,
      unattended: unattendedSetting?.enabled ?? false,
    };
  },
});

/**
 * Everything the manual fetch needs about one session, plus the admin check.
 * Auth propagates through `runQuery`, so the action's caller is the viewer
 * here: an admin-only query is a real gate, not a UI courtesy.
 */
export const getManualFetchTask = internalQuery({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getViewer(ctx));
    requireAdmin(viewer);
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }
    const start = getSessionStarts(race).find(
      (item) => item.sessionType === args.sessionType,
    );
    if (!start) {
      throw new Error(
        `${SESSION_LABELS_FULL[args.sessionType]} is not part of this weekend`,
      );
    }
    const existingResult = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();

    return {
      raceName: race.name,
      season: race.season,
      round: race.round,
      sessionStartAt: start.sessionStartAt,
      alreadyPublished: existingResult !== null,
      ...getFallbackWindow(args.sessionType, start.sessionStartAt),
    };
  },
});

type ManualFetchOutcome = {
  ok: boolean;
  status: 'published' | 'already_published' | 'failed';
  message: string;
  driverCount?: number;
  openF1SessionKey?: number;
};

/**
 * Run the OpenF1 fetch-and-publish for one session right now, instead of
 * waiting for the 5-minute cron to reach its scheduled window.
 *
 * This is the same work `pollDueResults` does for one task, including the poll
 * bookkeeping, so a manual success stops the cron from repeating it and the
 * status panel above the button keeps telling the truth. What it does *not*
 * do is bypass any rule: a session with published results comes back
 * `already_published` and is left alone (rescoring stays with the publish
 * form, which is where the silent-rescore guards live).
 *
 * A failure is returned, not thrown: "OpenF1 has not exposed this session yet"
 * and "access is blocked while the session runs" are the two normal answers
 * before a result exists, and both are information for the admin rather than
 * an error to swallow.
 */
export const adminFetchResultsNow = action({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args): Promise<ManualFetchOutcome> => {
    const task = await ctx.runQuery(internal.openF1Results.getManualFetchTask, {
      raceId: args.raceId,
      sessionType: args.sessionType,
    });

    if (task.alreadyPublished) {
      return {
        ok: true,
        status: 'already_published',
        message: `${SESSION_LABELS_FULL[args.sessionType]} results are already published.`,
      };
    }

    const driverByNumber = await loadDriverNumberMap(ctx, task);
    await ctx.runMutation(internal.openF1Results.recordAttempt, {
      raceId: args.raceId,
      sessionType: args.sessionType,
      firstAttemptAt: task.firstAttemptAt,
      deadlineAt: task.deadlineAt,
    });

    let openF1SessionKey: number | undefined;
    try {
      const official = await fetchOfficialClassification({
        season: task.season,
        sessionType: args.sessionType,
        sessionStartAt: task.sessionStartAt,
        raceName: task.raceName,
        driverByNumber,
        requireSessionFinished: true,
      });
      openF1SessionKey = official.openF1SessionKey;
      const { classification, dnfDriverIds, driverStatuses } = official;
      const outcome: { status: 'published' | 'already_published' } =
        await ctx.runMutation(internal.results.autoPublishResults, {
          raceId: args.raceId,
          sessionType: args.sessionType,
          classification,
          dnfDriverIds,
          driverStatuses,
        });
      await ctx.runMutation(internal.openF1Results.recordResultTiming, {
        raceId: args.raceId,
        sessionType: args.sessionType,
        timing: official.timing,
      });
      await ctx.runMutation(internal.openF1Results.recordOutcome, {
        raceId: args.raceId,
        sessionType: args.sessionType,
        status: outcome.status,
        openF1SessionKey,
      });

      return {
        ok: true,
        status: outcome.status,
        message:
          outcome.status === 'published'
            ? `Published ${classification.length} classified drivers from OpenF1 session ${openF1SessionKey}.`
            : 'Results were already published, so nothing was changed.',
        driverCount: classification.length,
        openF1SessionKey,
      };
    } catch (error) {
      // The official result can lag the flag by over an hour, which is exactly
      // when an admin presses this. Take the same live-timing path the cron
      // falls back to, with the same gate.
      const fallback = await publishFromLiveTiming(
        ctx,
        {
          raceId: args.raceId,
          raceName: task.raceName,
          season: task.season,
          round: task.round,
          sessionType: args.sessionType,
          sessionStartAt: task.sessionStartAt,
          firstAttemptAt: task.firstAttemptAt,
          deadlineAt: task.deadlineAt,
          kind: 'poll',
        },
        driverByNumber,
      );
      if (fallback.status === 'published') {
        await ctx.runMutation(internal.openF1Results.recordOutcome, {
          raceId: args.raceId,
          sessionType: args.sessionType,
          status: 'published',
          openF1SessionKey: fallback.openF1SessionKey ?? openF1SessionKey,
        });
        return {
          ok: true,
          status: 'published',
          message: `Official result not out yet, so ${fallback.reason}. The recheck replaces it with the official classification.`,
          openF1SessionKey: fallback.openF1SessionKey,
        };
      }

      const message = `${errorMessage(error)} | live timing: ${fallback.reason}`;
      await ctx.runMutation(internal.openF1Results.recordOutcome, {
        raceId: args.raceId,
        sessionType: args.sessionType,
        status: 'retrying',
        error: message.slice(0, 500),
        openF1SessionKey: fallback.openF1SessionKey ?? openF1SessionKey,
      });

      return {
        ok: false,
        status: 'failed',
        message: isLiveSessionRestriction(error)
          ? `OpenF1 blocks result access while a session is running. It returns by itself once the session ends. (${message})`
          : message,
      };
    }
  },
});

export const adminSetUnattended = mutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    enabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getViewer(ctx));
    requireAdmin(viewer);
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }
    const sessionExists = getSessionStarts(race).some(
      (item) => item.sessionType === args.sessionType,
    );
    if (!sessionExists) {
      throw new Error(
        `${SESSION_LABELS_FULL[args.sessionType]} is not part of this weekend`,
      );
    }

    if (args.enabled) {
      const result = await ctx.db
        .query('results')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
        )
        .unique();
      if (result) {
        throw new Error('Results have already been published for this session');
      }
    }

    const existing = await ctx.db
      .query('unattendedResultSessions')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        enabled: args.enabled,
        updatedAt: now,
      });
      return existing._id;
    }
    return await ctx.db.insert('unattendedResultSessions', {
      raceId: args.raceId,
      sessionType: args.sessionType,
      enabled: args.enabled,
      createdAt: now,
      updatedAt: now,
    });
  },
});

/**
 * Public banner candidates. Time-window checks remain client-side so the
 * banner appears when time advances without requiring a database write.
 * Published sessions are omitted, making either manual or automatic
 * publication close the banner reactively.
 */
export const getUnattendedDelayBanners = query({
  args: {},
  handler: async (ctx) => {
    const settings = await ctx.db
      .query('unattendedResultSessions')
      .withIndex('by_enabled', (q) => q.eq('enabled', true))
      .order('desc')
      .take(40);
    const banners: Array<{
      _id: Id<'unattendedResultSessions'>;
      message: string;
      startsAt: number;
      expiresAt: number;
      updatedAt: number;
    }> = [];

    for (const setting of settings) {
      const race = await ctx.db.get(setting.raceId);
      if (!race || race.status === 'cancelled') {
        continue;
      }
      const start = getSessionStarts(race).find(
        (item) => item.sessionType === setting.sessionType,
      );
      if (!start) {
        continue;
      }
      const result = await ctx.db
        .query('results')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', setting.raceId).eq('sessionType', setting.sessionType),
        )
        .unique();
      if (result) {
        continue;
      }
      const window = getFallbackWindow(
        setting.sessionType,
        start.sessionStartAt,
      );
      banners.push({
        _id: setting._id,
        message: `${race.name} ${SESSION_LABELS_FULL[setting.sessionType]} results will be posted around 45 minutes after the session ends.`,
        startsAt: window.expectedEndAt,
        expiresAt: window.deadlineAt,
        updatedAt: setting.updatedAt,
      });
    }

    return banners.sort((a, b) => b.startsAt - a.startsAt);
  },
});
