import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

import {
  raceNewsStartingGridValidator,
  resolvedStartingGridValidator,
} from './lib/raceNewsStartingGrid';
import {
  newsApiPlanValidator,
  newsTopicValidator,
  newsTranslationLanguageValidator,
} from './lib/newsApiValidators';
import { raceNewsWriteUpImageValidator } from './lib/raceNewsWriteUpImage';
import { weatherDayValidator, weatherHourValidator } from './lib/weather';
import { raceVideoKind } from './lib/raceVideos';
import { unitSystemValidator } from './lib/validators';
import {
  defaultPicksSourceValidator,
  pickSourceValidator,
  teammatePickValidator,
} from './lib/seasonPicksValidators';

const sessionType = v.union(
  v.literal('quali'),
  v.literal('sprint_quali'),
  v.literal('sprint'),
  v.literal('race'),
);

/**
 * Race lifecycle. This was `v.string()` with the union written as a comment,
 * which had already drifted: `cancelled` was in use in 33 places but missing
 * from the comment. Keep it a real union so `Doc<'races'>['status']` carries
 * the type through to both apps.
 */
/** Which half of a creator poll's race weekend a row belongs to. */
const creatorPollPhase = v.union(v.literal('pre'), v.literal('post'));

const pickSource = pickSourceValidator;
const teammatePick = teammatePickValidator;

const raceStatus = v.union(
  v.literal('upcoming'),
  v.literal('locked'),
  v.literal('finished'),
  v.literal('cancelled'),
);

export default defineSchema({
  youtubeSubscription: defineTable({
    key: v.string(),
    requestedAt: v.number(),
    verifyToken: v.string(),
    expiresAt: v.number(),
    lastError: v.optional(v.string()),
  }).index('by_key', ['key']),
  youtubeUploads: defineTable({
    videoId: v.string(),
    title: v.string(),
    publishedAt: v.number(),
    sourceUpdatedAt: v.number(),
    status: v.union(
      v.literal('pending'),
      v.literal('review'),
      v.literal('published'),
      v.literal('ignored'),
      v.literal('rejected'),
    ),
    verified: v.boolean(),
    reason: v.string(),
    attempts: v.number(),
    raceSlug: v.optional(v.string()),
    kind: v.optional(raceVideoKind),
    reviewedBy: v.optional(v.id('users')),
    reviewedAt: v.optional(v.number()),
  })
    .index('by_videoId', ['videoId'])
    .index('by_status', ['status']),
  /**
   * Posts the app makes as @GrandPrixPicks on X, one row per (race, session,
   * kind): a session's classification, the drivers' standings after a race,
   * the players' consensus at a session lock. The row is the double-post
   * guard: `socialPosts.ts` scans and posts each once. `revision` is the
   * content the post carries, so a queued post whose source changed can be
   * cancelled before it goes out.
   */
  socialPosts: defineTable({
    raceId: v.id('races'),
    sessionType: sessionType,
    kind: v.union(
      v.literal('results'),
      v.literal('standings'),
      v.literal('consensus'),
    ),
    revision: v.string(),
    status: v.union(
      v.literal('creating'),
      v.literal('scheduled'),
      v.literal('sent'),
      v.literal('cancelled'),
      v.literal('failed'),
    ),
    text: v.string(),
    dueAt: v.number(),
    bufferPostId: v.optional(v.string()),
    attempts: v.number(),
    error: v.optional(v.string()),
    updatedAt: v.number(),
  }).index('by_race_session_kind', ['raceId', 'sessionType', 'kind']),

  raceVideos: defineTable({
    raceId: v.id('races'),
    kind: raceVideoKind,
    videoId: v.string(),
    title: v.string(),
    updatedAt: v.number(),
  }).index('by_race_kind', ['raceId', 'kind']),

  users: defineTable({
    clerkUserId: v.string(),
    clerkSubject: v.optional(v.string()),
    email: v.optional(v.string()),
    displayName: v.optional(v.string()),
    username: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    usernameChangedAt: v.optional(v.number()),
    // Notification preferences (all optional — undefined treated as default)
    // Email: opt-out, default true
    emailPredictionReminders: v.optional(v.boolean()),
    emailResults: v.optional(v.boolean()),
    newsPushPreference: v.optional(
      v.union(v.literal('off'), v.literal('pick_related'), v.literal('all')),
    ),
    notificationQuietHours: v.optional(v.boolean()),
    preferPushReminders: v.optional(v.boolean()),
    emailSuppressed: v.optional(v.boolean()),
    unsubscribeToken: v.optional(v.string()),
    // Push: opt-out, default true (if device is subscribed)
    pushPredictionReminders: v.optional(v.boolean()),
    pushPredictionLockReminders: v.optional(v.boolean()),
    pushResults: v.optional(v.boolean()),
    pushSessionLocked: v.optional(v.boolean()),
    // Season updates: off-season and new-season announcements. Email defaults
    // on, push follows pushResults (lib/notificationChannels.ts).
    emailSeasonUpdates: v.optional(v.boolean()),
    pushSeasonUpdates: v.optional(v.boolean()),
    timezone: v.optional(v.string()),
    locale: v.optional(v.string()),
    // Units for weather figures. Absent means automatic: each app detects
    // them from the browser or device (`@grandprixpicks/shared/units`).
    units: v.optional(unitSystemValidator),
    isAdmin: v.optional(v.boolean()),
    deletingAt: v.optional(v.number()),
    // Set on a family player: a nickname-only player the account holder
    // picks for. No login, no email, never public. See docs/family-players.md.
    managedBy: v.optional(v.id('users')),
    // Denormalized social-graph counts, kept in sync by follow/unfollow and
    // account deletion so a profile view is a single read instead of scanning
    // every follows edge. Optional so pre-backfill documents stay valid; treat
    // undefined as 0. Backfilled by users:backfillFollowCounts.
    followerCount: v.optional(v.number()),
    followingCount: v.optional(v.number()),
    // When this account was counted as a signup in analytics. It is a
    // bookkeeping stamp, not a second `createdAt`: the row can be created by
    // whichever mutation the new player happens to reach first (submitting a
    // landing draft, joining a league), so "did we already report this one"
    // has to be a fact about the row rather than about the call site.
    // Undefined on every account that predates the field; see syncProfile for
    // why that does not make them all look like new signups.
    signupReportedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_clerkUserId', ['clerkUserId'])
    .index('by_clerkSubject', ['clerkSubject'])
    .index('by_username', ['username'])
    .index('by_email', ['email'])
    .index('by_unsubscribeToken', ['unsubscribeToken'])
    .index('by_managedBy', ['managedBy']),

  drivers: defineTable({
    code: v.string(), // "VER"
    givenName: v.optional(v.string()),
    familyName: v.optional(v.string()),
    displayName: v.string(), // "Max Verstappen"
    number: v.optional(v.number()), // 1, 44, etc.
    // The driver's CURRENT team, for display only (badge colour, roster
    // grouping). Never use it to attribute a past result: a mid-season move
    // rewrites this field, so pooling season points by it would move a
    // driver's whole haul to their new team. `driverTeamStints` is the
    // round-accurate answer and what the championship tables read.
    team: v.optional(v.string()), // "Red Bull Racing", "Ferrari", etc.
    nationality: v.optional(v.string()), // ISO 3166-1 alpha-2: "NL", "GB", etc.
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_code', ['code'])
    .index('by_displayName', ['displayName'])
    .index('by_team', ['team']),

  // Which team a driver drove for, over a range of rounds. The source of truth
  // for every round-sensitive lineup question: who is in the pick pool for a
  // race, which team a result's points belong to, and which team-mate pairing
  // was on track.
  //
  // Every driver on the grid has at least one stint. A mid-season move closes
  // the old stint (`toRound` = their last round in that car) and opens a new
  // one, so the history stays intact and a driver can return to a seat later
  // as a third stint rather than an edit to the first two. A driver with no
  // stint covering a round simply was not racing that round, which is how an
  // injured driver leaves the pick pool without deleting the results that
  // already reference them.
  driverTeamStints: defineTable({
    driverId: v.id('drivers'),
    season: v.number(),
    team: v.string(),
    /** First round of this stint, inclusive. */
    fromRound: v.number(),
    /** Last round, inclusive. Unset means the stint is still running. */
    toRound: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_season', ['season'])
    .index('by_driver_season', ['driverId', 'season']),

  races: defineTable({
    season: v.number(), // 2026
    round: v.number(), // 1..N
    name: v.string(), // "Bahrain Grand Prix"
    hashtag: v.optional(v.string()), // Official event hashtag, e.g. "#BahrainGP"
    slug: v.string(), // "bahrain-2026"
    timeZone: v.optional(v.string()), // IANA timezone, e.g. "Europe/London"

    // Qualifying session (all races have this)
    fp1StartAt: v.optional(v.number()), // ms epoch; used for practice result polling
    fp2StartAt: v.optional(v.number()),
    fp3StartAt: v.optional(v.number()),
    qualiStartAt: v.optional(v.number()), // ms epoch
    qualiLockAt: v.optional(v.number()), // ms epoch

    // Sprint weekend sessions (optional - only ~6 races per season)
    hasSprint: v.optional(v.boolean()),
    sprintQualiStartAt: v.optional(v.number()),
    sprintQualiLockAt: v.optional(v.number()),
    sprintStartAt: v.optional(v.number()),
    sprintLockAt: v.optional(v.number()),

    // Main race session
    raceStartAt: v.number(), // ms epoch
    predictionLockAt: v.number(), // ms epoch (locks race predictions)

    status: raceStatus,
    reminderScheduledId: v.optional(v.string()),
    reminderJobIds: v.optional(v.array(v.id('_scheduled_functions'))),
    reminderVersion: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_season_round', ['season', 'round'])
    .index('by_slug', ['slug'])
    .index('by_status_and_predictionLockAt', ['status', 'predictionLockAt'])
    .index('by_predictionLockAt', ['predictionLockAt'])
    .index('by_raceStartAt', ['raceStartAt'])
    .index('by_fp1StartAt', ['fp1StartAt'])
    .index('by_fp2StartAt', ['fp2StartAt'])
    .index('by_fp3StartAt', ['fp3StartAt'])
    .index('by_qualiStartAt', ['qualiStartAt'])
    .index('by_sprintQualiStartAt', ['sprintQualiStartAt']),

  // A provider response is normalized into one bounded document per race.
  // Keeping full event days (rather than only session instants) lets readers
  // show approaching/clearing weather in the morning and evening as well.
  weatherForecasts: defineTable({
    raceId: v.id('races'),
    raceSlug: v.string(),
    timeZone: v.string(),
    latitude: v.number(),
    longitude: v.number(),
    elevation: v.optional(v.number()),
    provider: v.literal('met_no'),
    providerUpdatedAt: v.number(),
    eventDates: v.array(v.string()),
    hours: v.array(weatherHourValidator),
    days: v.array(weatherDayValidator),
    fetchedAt: v.number(),
    checkedAt: v.number(),
    expiresAt: v.number(),
    lastModified: v.optional(v.string()),
    lastRefreshError: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_raceId', ['raceId'])
    .index('by_raceSlug', ['raceSlug']),

  // Top 5 predictions (quali, sprint, race)
  predictions: defineTable({
    userId: v.id('users'),
    raceId: v.id('races'),
    sessionType: sessionType,
    picks: v.array(v.id('drivers')), // length 5
    // Set once when we queue a "Top 5 complete but H2H incomplete" nudge.
    h2hNudgeQueuedAt: v.optional(v.number()),
    // 'default' when the row was written at the session's lock from the
    // player's default picks rather than saved by them. Absent on every pick a
    // player made. See docs/season-picks.md for who reads it.
    source: v.optional(pickSource),
    submittedAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user_race_session', ['userId', 'raceId', 'sessionType'])
    .index('by_race_session', ['raceId', 'sessionType'])
    .index('by_user', ['userId']),

  // Classification results per session
  // Shared ordering data for driver and H2H queries. Source writes invalidate
  // the row transactionally; readers fall back to live results while rebuilding.
  constructorPointsCache: defineTable({
    season: v.number(),
    points: v.array(v.object({ team: v.string(), points: v.number() })),
    version: v.number(),
  }).index('by_season', ['season']),

  results: defineTable({
    raceId: v.id('races'),
    sessionType: sessionType,
    classification: v.array(v.id('drivers')), // ordered full grid for session
    // Optional list of drivers who did not classify (DNF/DSQ, etc.)
    // Superseded by driverStatuses; still written so older readers keep working.
    dnfDriverIds: v.optional(v.array(v.id('drivers'))),
    // Why each non-finisher is not a ranked finisher. Drivers absent from this
    // list are ranked finishers. Optional so results published before the
    // distinction existed stay valid.
    driverStatuses: v.optional(
      v.array(
        v.object({
          driverId: v.id('drivers'),
          status: v.union(
            v.literal('dnf'),
            v.literal('dns'),
            v.literal('dsq'),
            v.literal('nc'),
          ),
        }),
      ),
    ),
    // Official timing from OpenF1 `session_result`, for display: finishing
    // gaps for race and sprint, lap times for qualifying. Keyed by driver, so a later reorder (a penalty) keeps
    // each gap with its driver. Written by `openF1Results.recordResultTiming`,
    // never by publishing, and never read by scoring.
    timing: v.optional(
      v.array(
        v.object({
          driverId: v.id('drivers'),
          /** Seconds behind the winner; 0 for the winner. */
          gapToLeaderSeconds: v.optional(v.number()),
          /** Laps behind the winner, for a lapped finisher ("+1 LAP"). */
          lapsDown: v.optional(v.number()),
          /** Laps completed. */
          laps: v.optional(v.number()),
          /** Race time in seconds, for a driver who finished. */
          durationSeconds: v.optional(v.number()),
          /**
           * Qualifying only: the driver's best lap in Q1, Q2 and Q3, null
           * for a part they did not reach or set no time in.
           */
          qualifyingSeconds: v.optional(v.array(v.union(v.number(), v.null()))),
        }),
      ),
    ),
    // Tracks async scoring progress after result publication
    scoringStatus: v.optional(
      v.union(
        v.literal('pending'),
        v.literal('scoring'),
        v.literal('complete'),
      ),
    ),
    // Set to true after result notifications are sent; prevents re-sending on result corrections
    notificationsSent: v.optional(v.boolean()),
    // Official amendment (e.g. stewards' decision changed the classification
    // after results went out). Set when an admin republishes with a note;
    // silent corrections (data-entry fixes) leave these untouched.
    amendedAt: v.optional(v.number()),
    amendmentNote: v.optional(v.string()), // user-facing, shown on race page + notification
    // The FIA decision document behind the amendment, linked beside the note
    // on the race page. Only on `results`: the feed and bell link to that page.
    amendmentSourceUrl: v.optional(v.string()),
    // Set on amendment publish; cleared by checkScoringComplete once rescoring
    // finishes and the results_amended notifications have been scheduled.
    amendmentNotificationPending: v.optional(v.boolean()),
    // Scheduled reconciliation against the official FIA classification. We
    // publish the provisional classification promptly, then re-check a few
    // times (see RECHECK_OFFSETS) to catch post-session stewards' decisions.
    // Unset nextRecheckAt = no further re-checks due.
    nextRecheckAt: v.optional(v.number()),
    recheckStage: v.optional(v.number()), // index into RECHECK_OFFSETS
    lastRecheckedAt: v.optional(v.number()),
    lastRecheckError: v.optional(v.string()),
    publishedAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_race_session', ['raceId', 'sessionType'])
    .index('by_nextRecheckAt', ['nextRecheckAt'])
    .index('by_publishedAt', ['publishedAt']),

  // Informational FP1 classification. Kept separate from scored `results` so
  // practice never enters prediction, scoring, or notification workflows.
  practiceResults: defineTable({
    raceId: v.id('races'),
    sessionType: v.union(v.literal('fp1'), v.literal('fp2'), v.literal('fp3')),
    openF1SessionKey: v.number(),
    entries: v.array(
      v.object({
        driverNumber: v.number(),
        code: v.string(),
        displayName: v.string(),
        team: v.optional(v.string()),
        position: v.number(),
        bestLapSeconds: v.optional(v.number()),
        gapToLeaderSeconds: v.optional(v.number()),
        lapCount: v.optional(v.number()),
      }),
    ),
    publishedAt: v.number(),
    updatedAt: v.number(),
    // Practice classifications can change after the first OpenF1 response
    // (deleted laps and late timing corrections). Reconcile twice, then stop.
    nextRecheckAt: v.optional(v.number()),
    recheckStage: v.optional(v.number()),
    lastRecheckedAt: v.optional(v.number()),
    lastRecheckError: v.optional(v.string()),
  })
    .index('by_raceId_and_sessionType', ['raceId', 'sessionType'])
    .index('by_nextRecheckAt', ['nextRecheckAt']),

  // One row per day of pre-season testing, as OpenF1 lists it. Testing is no
  // race weekend, so the rows hang off the season rather than a race; the
  // season opener's page reads them (`preSeasonTesting.ts`). A day OpenF1 has
  // scheduled but not yet run is stored with no entries, so the page knows how
  // many days the test has.
  preSeasonTestDays: defineTable({
    season: v.number(),
    openF1MeetingKey: v.number(),
    openF1SessionKey: v.number(),
    /** 1 for the first test of the season, 2 for a second one. */
    testNumber: v.number(),
    /** Day within its test, from OpenF1's "Day 2". */
    dayNumber: v.number(),
    startsAt: v.number(),
    endsAt: v.number(),
    entries: v.array(
      v.object({
        driverNumber: v.number(),
        code: v.string(),
        displayName: v.string(),
        team: v.optional(v.string()),
        bestLapSeconds: v.optional(v.number()),
        lapCount: v.optional(v.number()),
      }),
    ),
    updatedAt: v.number(),
  })
    .index('by_season_and_startsAt', ['season', 'startsAt'])
    .index('by_openF1SessionKey', ['openF1SessionKey']),

  // Bounded operational state for practice ingestion. Keeping failures out of
  // the result document means an unavailable old session cannot monopolise
  // every polling batch, and gives admins a concise audit trail.
  practiceResultPolls: defineTable({
    raceId: v.id('races'),
    sessionType: v.union(v.literal('fp1'), v.literal('fp2'), v.literal('fp3')),
    status: v.union(
      v.literal('polling'),
      v.literal('retrying'),
      v.literal('published'),
      v.literal('reconciled'),
    ),
    attemptCount: v.number(),
    firstAttemptAt: v.number(),
    lastAttemptAt: v.number(),
    lastSuccessAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
    openF1SessionKey: v.optional(v.number()),
    updatedAt: v.number(),
  }).index('by_raceId_and_sessionType', ['raceId', 'sessionType']),

  // Audit trail for the delayed, free-tier OpenF1 results fallback.
  openF1ResultPolls: defineTable({
    raceId: v.id('races'),
    sessionType: sessionType,
    status: v.union(
      v.literal('polling'),
      v.literal('retrying'),
      v.literal('published'),
      v.literal('already_published'),
      v.literal('timed_out'),
    ),
    attemptCount: v.number(),
    firstAttemptAt: v.number(),
    deadlineAt: v.number(),
    lastAttemptAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
    openF1SessionKey: v.optional(v.number()),
    publishedAt: v.optional(v.number()),
    updatedAt: v.number(),
  }).index('by_raceId_and_sessionType', ['raceId', 'sessionType']),

  // One high-churn document per live race session. It doubles as the
  // idempotency marker for the self-rescheduling worker: creating the empty
  // document at lock time ensures duplicate lock jobs cannot start duplicate
  // 15-second polling loops.
  liveSnapshots: defineTable({
    raceId: v.id('races'),
    sessionType: v.union(v.literal('sprint'), v.literal('race')),
    order: v.array(
      v.object({
        driverId: v.id('drivers'),
        position: v.number(),
        status: v.optional(
          v.union(
            v.literal('dnf'),
            v.literal('dns'),
            v.literal('dsq'),
            v.literal('nc'),
          ),
        ),
        // From OpenF1 intervals; absent until the feed has a gap for the car.
        gapToLeaderSeconds: v.optional(v.number()),
        lapsBehind: v.optional(v.number()),
      }),
    ),
    standings: v.array(
      v.object({
        userId: v.id('users'),
        rank: v.number(),
        topFive: v.number(),
        h2h: v.number(),
        weekend: v.number(),
      }),
    ),
    source: v.literal('openf1-position'),
    updatedAt: v.number(),
  }).index('by_raceId_and_sessionType', ['raceId', 'sessionType']),

  liveClassifications: defineTable({
    raceId: v.id('races'),
    raceName: v.string(),
    raceSlug: v.string(),
    sessionType: v.union(
      v.literal('fp1'),
      v.literal('fp2'),
      v.literal('fp3'),
      v.literal('quali'),
      v.literal('sprint_quali'),
    ),
    entries: v.array(
      v.object({
        position: v.number(),
        driverNumber: v.number(),
        code: v.string(),
        displayName: v.string(),
        team: v.union(v.string(), v.null()),
        // Null in qualifying for a driver still to set a lap in this segment.
        bestLapSeconds: v.union(v.number(), v.null()),
        knockedOutIn: v.optional(v.union(v.literal(1), v.literal(2))),
      }),
    ),
    // Qualifying only: the segment on screen (Q1/Q2/Q3, SQ1/SQ2/SQ3).
    phase: v.optional(v.union(v.literal(1), v.literal(2), v.literal(3))),
    updatedAt: v.number(),
  })
    .index('by_raceId_and_sessionType', ['raceId', 'sessionType'])
    .index('by_updatedAt', ['updatedAt']),

  // Admin opt-in for warning players that a session's results will rely on
  // the delayed OpenF1 fallback instead of immediate manual publication.
  unattendedResultSessions: defineTable({
    raceId: v.id('races'),
    sessionType: sessionType,
    enabled: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_raceId_and_sessionType', ['raceId', 'sessionType'])
    .index('by_enabled', ['enabled']),

  // Top 5 scores per session
  scores: defineTable({
    userId: v.id('users'),
    // Copied from `users.managedBy`: family players stay off public boards.
    familyPlayer: v.optional(v.boolean()),
    raceId: v.id('races'),
    sessionType: sessionType,
    points: v.number(),
    breakdown: v.optional(
      v.array(
        v.object({
          driverId: v.id('drivers'),
          predictedPosition: v.number(), // 1..5
          actualPosition: v.optional(v.number()),
          points: v.number(),
        }),
      ),
    ),
    // Denormalized user fields (avoids N+1 user lookups in race leaderboard)
    username: v.optional(v.string()),
    displayName: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user_race_session', ['userId', 'raceId', 'sessionType'])
    .index('by_race_session', ['raceId', 'sessionType'])
    .index('by_user', ['userId'])
    .index('by_user_session', ['userId', 'sessionType']),

  // ============ HEAD TO HEAD ============

  // Teammate pairings per season
  // A team-mate pairing over a range of rounds. Round-scoped rather than
  // season-scoped because race pages resolve a past duel through its matchup
  // row: editing a row's drivers in place would relabel every already-scored
  // round that referenced it, and would merge two distinct team-mate battles
  // into one meaningless record. A lineup change closes the old row and opens
  // a new one, so `h2hPredictions` and `h2hResults` keep pointing at the
  // pairing that was actually on track.
  h2hMatchups: defineTable({
    season: v.number(),
    team: v.string(), // "McLaren", "Ferrari", etc.
    driver1Id: v.id('drivers'),
    driver2Id: v.id('drivers'),
    // Optional only to admit the season-scoped rows written before pairings
    // were round-scoped; readers treat an absent `fromRound` as round 1. Go
    // through `coversRound` in lib/lineups rather than reading these directly.
    fromRound: v.optional(v.number()),
    /** Last round, inclusive. Unset means the pairing is still current. */
    toRound: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_season', ['season'])
    .index('by_season_team', ['season', 'team']),

  // H2H predictions
  h2hPredictions: defineTable({
    userId: v.id('users'),
    raceId: v.id('races'),
    sessionType: sessionType,
    matchupId: v.id('h2hMatchups'),
    predictedWinnerId: v.id('drivers'), // must be driver1 or driver2 from matchup
    // As on `predictions`: 'default' only when written from default picks.
    source: v.optional(pickSource),
    submittedAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user_race_session', ['userId', 'raceId', 'sessionType'])
    .index('by_user_race_session_matchup', [
      'userId',
      'raceId',
      'sessionType',
      'matchupId',
    ])
    .index('by_race_session', ['raceId', 'sessionType']),

  // Season picks: one pre-season prediction per player per season, frozen
  // at the season's lock (`@grandprixpicks/shared/seasonPicks`). Scored on
  // read against the drivers' championship (`seasonPicks.ts`).
  seasonPicks: defineTable({
    userId: v.id('users'),
    season: v.number(),
    // Predicted top five of the drivers' championship, P1 first.
    topFive: v.array(v.id('drivers')),
    // At most one per team; a team left out is simply not predicted.
    teammatePicks: v.array(teammatePick),
    submittedAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user_season', ['userId', 'season'])
    .index('by_season', ['season']),

  // Default picks: one standing Top 5 and set of duel picks per player per
  // season, written into any session the player has not picked when it locks
  // (`defaultPicks.ts`). `source` says how it was made: copied from season
  // picks, taken from the first weekend picks saved, or edited by the player.
  defaultPicks: defineTable({
    userId: v.id('users'),
    season: v.number(),
    topFive: v.array(v.id('drivers')),
    duels: v.array(teammatePick),
    source: defaultPicksSourceValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user_season', ['userId', 'season'])
    .index('by_season', ['season']),

  // H2H results per session
  h2hResults: defineTable({
    raceId: v.id('races'),
    sessionType: sessionType,
    matchupId: v.id('h2hMatchups'),
    winnerId: v.id('drivers'), // whoever finished ahead in classification
    publishedAt: v.number(),
  })
    .index('by_race_session', ['raceId', 'sessionType'])
    .index('by_race_session_matchup', ['raceId', 'sessionType', 'matchupId']),

  // H2H scores
  h2hScores: defineTable({
    userId: v.id('users'),
    // Copied from `users.managedBy`: family players stay off public boards.
    familyPlayer: v.optional(v.boolean()),
    raceId: v.id('races'),
    sessionType: sessionType,
    points: v.number(), // 1 point per correct pick, or could weight differently
    correctPicks: v.number(), // count of correct H2H predictions
    totalPicks: v.number(), // count of total H2H predictions made
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user_race_session', ['userId', 'raceId', 'sessionType'])
    .index('by_race_session', ['raceId', 'sessionType'])
    .index('by_user', ['userId'])
    .index('by_user_session', ['userId', 'sessionType']),

  // ============ MATERIALIZED STANDINGS ============

  // Pre-aggregated season standings (upserted at result publish time)
  seasonStandings: defineTable({
    userId: v.id('users'),
    // Copied from `users.managedBy`: family players stay off public boards.
    familyPlayer: v.optional(v.boolean()),
    season: v.number(),
    totalPoints: v.number(),
    raceCount: v.number(),
    // Denormalized user fields (avoids N+1 user lookups in leaderboard queries)
    username: v.optional(v.string()),
    displayName: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index('by_season_points', ['season', 'totalPoints'])
    .index('by_user_season', ['userId', 'season']),

  h2hSeasonStandings: defineTable({
    userId: v.id('users'),
    // Copied from `users.managedBy`: family players stay off public boards.
    familyPlayer: v.optional(v.boolean()),
    season: v.number(),
    totalPoints: v.number(),
    raceCount: v.number(),
    correctPicks: v.number(),
    totalPicks: v.number(),
    // Denormalized user fields (avoids N+1 user lookups in leaderboard queries)
    username: v.optional(v.string()),
    displayName: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index('by_season_points', ['season', 'totalPoints'])
    .index('by_user_season', ['userId', 'season']),

  // ============ FOLLOWS ============

  follows: defineTable({
    followerId: v.id('users'),
    followeeId: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_follower', ['followerId'])
    .index('by_followee', ['followeeId'])
    .index('by_follower_followee', ['followerId', 'followeeId']),

  /**
   * One row per "blocker no longer wants to see blocked". Blocking also drops
   * the follow edges both ways and stops either following the other again, so
   * neither shows up in the other's feed. Leaderboards ignore it: standings
   * stay complete. See `moderation.ts`.
   */
  userBlocks: defineTable({
    blockerId: v.id('users'),
    blockedId: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_blocker_and_blocked', ['blockerId', 'blockedId'])
    .index('by_blocked', ['blockedId']),

  // ============ SUPPORT ============

  supportRequests: defineTable({
    userId: v.id('users'),
    subject: v.string(),
    message: v.string(),
    category: v.optional(v.string()),
    /** Set on a "Report player" request: who was reported. */
    reportedUserId: v.optional(v.id('users')),
    status: v.union(v.literal('open'), v.literal('closed')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_status', ['status']),

  // ============ CREATOR POLLS ============

  /**
   * A creator's weekly six-question audience poll (see
   * `docs/creator-poll-poc.md`). One row per creator, re-pointed at a new race
   * each weekend rather than recreated, so the poll's URL never changes.
   *
   * Deliberately not a prediction: nothing here is ever scored against a
   * result. It is a vote the creator reads out on their show.
   */
  creatorPolls: defineTable({
    /** URL segment, e.g. `chinwag`. */
    slug: v.string(),
    creatorName: v.string(),
    showName: v.string(),
    /** Which race the poll is currently asking about. */
    raceId: v.id('races'),
    /**
     * Which half of his weekend the poll is on. He streams two shows every
     * round, a Predictions one before and a Race Report after, and runs the
     * Bangers & Clangers segment in both. `pre` asks who will; `post` asks who
     * did, and drops pole and race winner because those are facts by then.
     *
     * Optional so the rows this POC already wrote stay valid. Every write sets
     * it, and readers go through `pollPhase()`, which reads undefined as `pre`.
     */
    phase: v.optional(creatorPollPhase),
    status: v.union(v.literal('open'), v.literal('closed')),
    /**
     * Advance and open/close this poll from the race calendar instead of by
     * hand. Off until someone turns it on, so a manual poll is never moved
     * under its owner.
     */
    autoAdvance: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_slug', ['slug']),

  /**
   * One vote. `voterKey` is a random id the browser generates and keeps in
   * `localStorage`; a returning voter patches their row instead of adding a
   * second. That is the whole de-duplication story, and it is weaker than
   * Google's per-account limit on purpose: the alternative stores a derived
   * identifier for someone else's audience in our database.
   *
   * Scoped by `raceId` as well as `pollId` so re-pointing the poll at the next
   * race is a single field write, and last weekend's votes stay readable.
   */
  creatorPollVotes: defineTable({
    pollId: v.id('creatorPolls'),
    raceId: v.id('races'),
    /** See `creatorPolls.phase`. Optional for the same reason. */
    phase: v.optional(creatorPollPhase),
    voterKey: v.string(),
    /**
     * Driver codes for the driver questions, team names for the team ones.
     *
     * Pole and race winner are asked before the race and not after, so they are
     * absent on a `post` vote rather than empty.
     */
    poleDriverCode: v.optional(v.string()),
    winnerDriverCode: v.optional(v.string()),
    bangerDriverCode: v.string(),
    clangerDriverCode: v.string(),
    bangerTeam: v.string(),
    clangerTeam: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_poll_race_phase', ['pollId', 'raceId', 'phase'])
    .index('by_poll_race_phase_voter', [
      'pollId',
      'raceId',
      'phase',
      'voterKey',
    ]),

  // ============ LEAGUES ============

  userSeasonPasses: defineTable({
    userId: v.id('users'),
    season: v.number(), // 2026, 2027, ...
    paddleCheckoutId: v.optional(v.string()),
    paddleProductId: v.optional(v.string()),
    createdAt: v.number(),
  }).index('by_user_season', ['userId', 'season']),

  notificationEmails: defineTable({
    key: v.string(),
    userId: v.id('users'),
    raceId: v.id('races'),
    kind: v.union(
      v.literal('reminder'),
      v.literal('summary'),
      v.literal('signup'),
      // The season-end recap mail; raceId is the season's final race.
      v.literal('season_recap'),
      // "Season picks are open" (`seasonPicksOpen.ts`); raceId is the
      // previous season's final race, because the new one is not seeded yet.
      v.literal('season_open'),
      // "Season picks lock in 24 hours" (`seasonPicksLock.ts`), to a player
      // who has not made theirs; raceId as for `season_open`.
      v.literal('season_lock'),
    ),
    status: v.union(
      v.literal('queued'),
      v.literal('accepted'),
      v.literal('cancelled'),
      v.literal('failed'),
    ),
    expectedLockAt: v.optional(v.number()),
    // Which session's deadline a reminder is about. Absent on summary and
    // signup rows, and on reminders queued before per-session mail existed.
    sessionType: v.optional(sessionType),
    // Bounded retry. `send` and the render action both fail in ways a retry
    // cannot fix (a missing env var, a template that throws), and the dispatch
    // cron re-runs every queued row every minute, so without a ceiling one bad
    // job retries forever and crowds the 100-row window.
    attempts: v.optional(v.number()),
    error: v.optional(v.string()),
    // The Resend component's own id for the accepted send, used to match this
    // job to the `email.opened` / `email.clicked` events its webhook reports.
    emailId: v.optional(v.string()),
    openedAt: v.optional(v.number()),
    clickedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_key', ['key'])
    .index('by_user', ['userId'])
    .index('by_status', ['status'])
    .index('by_emailId', ['emailId'])
    .index('by_race_and_kind', ['raceId', 'kind']),
  notificationDeliveries: defineTable({
    key: v.string(),
    eventKey: v.string(),
    userId: v.id('users'),
    channel: v.union(v.literal('expo'), v.literal('web')),
    target: v.string(),
    title: v.string(),
    body: v.string(),
    url: v.string(),
    category: v.union(
      v.literal('reminder'),
      v.literal('lock_reminder'),
      v.literal('results'),
      v.literal('session_locked'),
      v.literal('news'),
      // Season announcements (`seasonPicksLock.ts`), gated by
      // `wantsPushSeasonUpdates`.
      v.literal('season_update'),
    ),
    newsCategory: v.optional(
      v.union(v.literal('pick_related'), v.literal('general')),
    ),
    status: v.union(
      v.literal('queued'),
      v.literal('sending'),
      v.literal('accepted'),
      v.literal('handed_off'),
      v.literal('failed'),
      v.literal('cancelled'),
    ),
    attempts: v.number(),
    dueAt: v.number(),
    expiresAt: v.number(),
    ticketId: v.optional(v.string()),
    error: v.optional(v.string()),
    openedAt: v.optional(v.number()),
    raceId: v.optional(v.id('races')),
    sessionType: v.optional(sessionType),
    expectedLockAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_key', ['key'])
    .index('by_status_due', ['status', 'dueAt'])
    .index('by_event', ['eventKey'])
    .index('by_user', ['userId']),
  notificationCampaigns: defineTable({
    key: v.string(),
    cancelled: v.boolean(),
    createdAt: v.number(),
  }).index('by_key', ['key']),

  pushSubscriptions: defineTable({
    userId: v.id('users'),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_endpoint', ['endpoint']),

  expoPushTokens: defineTable({
    userId: v.id('users'),
    token: v.string(),
    refreshedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_token', ['token']),

  /**
   * The `lastmod` this site last told IndexNow about, per URL.
   *
   * Only the sweep writes here, and only for pages no publish already pings.
   * A row means "Bing has been told about this stamp", so a missing row is a
   * page the sweep has not learned yet rather than a page that never changed.
   */
  indexNowSubmissions: defineTable({
    url: v.string(),
    lastmod: v.string(),
    submittedAt: v.number(),
  }).index('by_url', ['url']),

  processedPaddleWebhookEvents: defineTable({
    eventId: v.string(),
    eventType: v.optional(v.string()),
    notificationId: v.optional(v.string()),
    checkoutId: v.optional(v.string()),
    clerkUserId: v.optional(v.string()),
    season: v.optional(v.number()),
    status: v.union(
      v.literal('processed'),
      v.literal('ignored_user_not_found'),
    ),
    createdAt: v.number(),
  })
    .index('by_eventId', ['eventId'])
    .index('by_clerkUserId', ['clerkUserId']),

  leagues: defineTable({
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    password: v.optional(v.string()),
    visibility: v.union(v.literal('private'), v.literal('public')),
    createdBy: v.id('users'),
    season: v.number(),
    memberCount: v.optional(v.number()),
    adminCount: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_slug', ['slug'])
    .index('by_season', ['season'])
    .index('by_season_and_visibility', ['season', 'visibility'])
    .index('by_createdBy', ['createdBy'])
    .index('by_createdBy_and_season', ['createdBy', 'season'])
    .index('by_visibility', ['visibility']),

  leagueMembers: defineTable({
    leagueId: v.id('leagues'),
    userId: v.id('users'),
    role: v.union(v.literal('admin'), v.literal('member')),
    joinedAt: v.number(),
  })
    .index('by_league', ['leagueId'])
    .index('by_user', ['userId'])
    .index('by_league_user', ['leagueId', 'userId']),

  // Tracks failed password-protected join attempts per (user, league) to
  // throttle automated password guessing against private leagues.
  leagueJoinAttempts: defineTable({
    userId: v.id('users'),
    leagueId: v.id('leagues'),
    failedCount: v.number(),
    windowStartedAt: v.number(),
    lockedUntil: v.optional(v.number()),
  }).index('by_user_league', ['userId', 'leagueId']),

  // ============ ACTIVITY FEED ============

  feedEvents: defineTable({
    type: v.union(
      v.literal('score_published'),
      v.literal('results_amended'),
      v.literal('session_locked'),
      v.literal('joined_league'),
      v.literal('streak_milestone'),
      v.literal('lineup_change'),
      v.literal('race_news'),
      v.literal('practice_published'),
    ),
    // Site-authored lineup changes, news and practice results have no user.
    // The feed shows authorless events in every player's scope.
    userId: v.optional(v.id('users')),
    // Denormalized user fields for display (avoids N+1 lookups)
    username: v.optional(v.string()),
    displayName: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    // score_published fields
    raceId: v.optional(v.id('races')),
    practiceSessionType: v.optional(
      v.union(v.literal('fp1'), v.literal('fp2'), v.literal('fp3')),
    ),
    sessionType: v.optional(sessionType),
    points: v.optional(v.number()),
    raceName: v.optional(v.string()),
    raceSlug: v.optional(v.string()),
    season: v.optional(v.number()),
    // results_amended — a score_published event is converted in place when a
    // stewards' decision changes the classification and the user's points move.
    previousPoints: v.optional(v.number()),
    amendmentNote: v.optional(v.string()),
    // Legacy joined_league fields. Retained until stored rows are migrated.
    leagueId: v.optional(v.id('leagues')),
    leagueName: v.optional(v.string()),
    leagueSlug: v.optional(v.string()),
    // streak_milestone fields
    streakCount: v.optional(v.number()),
    // lineup_change fields. `round` is the round the change takes effect, and
    // the moves are seats rather than drivers because that is what a duel pick
    // backs: when the person in the seat changes, the pick moves with it.
    round: v.optional(v.number()),
    seatMoves: v.optional(
      v.array(
        v.object({
          team: v.string(),
          outDriverCode: v.optional(v.string()),
          outDriverName: v.optional(v.string()),
          inDriverCode: v.string(),
          inDriverName: v.string(),
        }),
      ),
    ),
    // The human reason, which no amount of diffing the grid can derive.
    lineupNote: v.optional(v.string()),
    // race_news fields, denormalised from `raceNews` so the feed renders
    // without a second read per event. `newsKey` is what lets a correction
    // find its own event and edit it in place rather than posting again.
    newsKey: v.optional(v.string()),
    newsCategory: v.optional(
      v.union(v.literal('pick_related'), v.literal('general')),
    ),
    newsHeadline: v.optional(v.string()),
    newsBody: v.optional(v.string()),
    newsAffectsSessions: v.optional(v.array(sessionType)),
    newsSourceName: v.optional(v.string()),
    newsSourceUrl: v.optional(v.string()),
    // Explicit team for stories with no driver, such as a team appointment.
    newsTeam: v.optional(v.string()),
    /**
     * The drivers the item is about, resolved at publish time, so the feed can
     * draw a badge without a roster read per event. Denormalised exactly like
     * `seatMoves` above and for the same reason.
     *
     * Frozen rather than live on purpose. Who drives for whom is round-scoped,
     * and a news item belongs to one weekend, so the seat as it was when the
     * item was published is the historically correct one to show against it.
     */
    newsDrivers: v.optional(
      v.array(
        v.object({
          code: v.string(),
          displayName: v.string(),
          team: v.union(v.string(), v.null()),
          number: v.union(v.number(), v.null()),
          nationality: v.union(v.string(), v.null()),
        }),
      ),
    ),
    /**
     * The starting grid this item announced, resolved at publish time and
     * frozen here for the same reason `newsDrivers` is: the feed renders a
     * whole page of events without a roster read per event, and the seat as it
     * was that weekend is the historically correct one to show.
     */
    newsStartingGrid: v.optional(resolvedStartingGridValidator),
    createdAt: v.number(),
    // What the feed is ordered by: race weekend, then `createdAt`. Written by
    // `insertFeedEvent` in `lib/feedSort.ts`; see there for why.
    feedSort: v.optional(v.string()),
  })
    .index('by_created', ['createdAt'])
    .index('by_feed_sort', ['feedSort'])
    // Lets the seeder ask "has this round's lineup change already been
    // announced?" without scanning the feed, which is what makes re-running
    // applyLineup safe.
    .index('by_type_season_round', ['type', 'season', 'round'])
    .index('by_user_created', ['userId', 'createdAt'])
    .index('by_user_race_session', ['userId', 'raceId', 'sessionType'])
    .index('by_race_session', ['raceId', 'sessionType'])
    .index('by_league_created', ['leagueId', 'createdAt'])
    // Lets a republish find the event it already wrote for this item, which is
    // what makes a correction an edit instead of a second post.
    .index('by_race_news_key', ['raceId', 'newsKey'])
    .index('by_user_streak', ['userId', 'streakCount']),

  // ============ SITE ANNOUNCEMENTS ============

  // Admin-managed site-wide banner (e.g. "results will be published late").
  // Single-document table: adminSetAnnouncement patches the existing doc.
  // The show window (startsAt/expiresAt) is enforced client-side: Convex
  // queries don't re-run as time passes, so server-side filtering would
  // leave connected clients with a stale banner at the boundaries.
  /**
   * Sourced news for a race weekend. See `docs/race-news.md`.
   *
   * Written by an agent through `raceNews:publish` rather than through a form:
   * the workflow is "research the weekend, publish what matters", and
   * the mutation is the surface a person actually touches.
   */
  raceNews: defineTable({
    raceId: v.id('races'),
    feedSelected: v.optional(v.boolean()),
    writeUpSelected: v.optional(v.boolean()),
    category: v.optional(
      v.union(v.literal('pick_related'), v.literal('general')),
    ),
    /**
     * Stable slug for the item, e.g. `antonelli-grid-penalty`, unique per race.
     *
     * The idempotency key. Agents retry and the same weekend gets prompted
     * about more than once, so publishing is an upsert; without this the feed
     * collects three copies of the same story.
     */
    key: v.string(),
    headline: v.string(),
    body: v.string(),
    /**
     * Which sessions this changes a pick for. Empty for general news.
     * For pick-related news it is the hook the weekend card uses to flag the Race tab and
     * leave Qualifying alone.
     */
    affectsSessions: v.array(sessionType),
    sourceName: v.string(),
    sourceUrl: v.string(),
    /**
     * Driver codes this item is about, e.g. `["ANT"]`, so a card can carry the
     * driver's badge and team colour.
     *
     * Stated by the publisher rather than parsed out of the text. The Antonelli
     * item names Russell in its body while being a Mercedes story about
     * Antonelli, so anything scanning the prose would badge the wrong driver
     * with a straight face. Optional: plenty of news is about a team or a
     * circuit and belongs to no driver.
     */
    driverCodes: v.optional(v.array(v.string())),
    /**
     * The team a story is about, when it is about one team and the drivers it
     * names do not say so: "McLaren will bring more new parts" names nobody.
     * Overrides the team inferred from `driverCodes`. One of the team names in
     * `packages/shared/src/tokens.ts` (`teams`).
     */
    team: v.optional(v.string()),
    /**
     * What the story is about (`packages/shared/src/newsTopics.ts`). Served
     * by the news API and filtered on there. Optional because stories
     * published before it existed have none; every new story sets one.
     */
    topic: v.optional(newsTopicValidator),
    /**
     * Optional photo for race write-up pages only. The feed card deliberately
     * does not render this field.
     */
    writeUpImage: v.optional(raceNewsWriteUpImageValidator),
    /**
     * The confirmed starting grid, on the item that announces it.
     *
     * Positions and codes only. The names and teams are resolved at read time
     * for the write-up and frozen into the feed event, the same split
     * `driverCodes` and `newsDrivers` already make, and for the same reason:
     * who drives for whom is round-scoped, so storing a team here would be a
     * second copy of a fact that moves.
     */
    startingGrid: v.optional(raceNewsStartingGridValidator),
    /** Retraction without deletion, so a mistake leaves a trail. */
    active: v.boolean(),
    /**
     * Hold the feed card until this moment (ms epoch), while the write-up page
     * shows the item straight away.
     *
     * News for a later round is worth publishing the day it breaks: the write-up
     * pages are indexed long before anyone is picking that weekend. Putting it
     * in the feed on the same day is a different matter, because the feed is
     * read by someone whose picks are for *this* weekend, and a Madrid story
     * above an unlocked Monza session is noise dressed as news.
     *
     * Unset means what it has always meant: the card goes to the feed with the
     * item. A time in the past behaves the same way, so a release that was
     * missed is never stuck.
     */
    feedVisibleAt: v.optional(v.number()),
    /** The scheduled release job, so an edit can move it and a retraction can cancel it. */
    feedReleaseScheduledId: v.optional(v.string()),
    /**
     * When the *source* published the story (ms epoch), as opposed to when we
     * found it.
     *
     * `publishedAt` is when an agent ran, which is a fact about us. A reader
     * arriving at a write-up page days later wants to know when the penalty was
     * handed down, and a batch of five items published two seconds apart cannot
     * tell them: the write-up page is a record of a weekend, and a record needs
     * the dates the events actually carry.
     *
     * Deliberately not used for feed ordering or the feed's visible stamp. The
     * feed answers "what is new to me since I last looked", which is arrival
     * time; backdating a Thursday story found on Saturday would file it under
     * cards the reader has already scrolled past.
     *
     * Optional because it is not always knowable. Items published before this
     * field existed do not have one, and a source that carries no date is
     * better left blank than guessed at.
     */
    sourcePublishedAt: v.optional(v.number()),
    publishedAt: v.number(),
    /**
     * When a republish last changed the headline. A new headline is a story
     * that moved on ("takes a five-place penalty" to "drops 15 places"), so
     * it counts as fresh news on TRMNL. A body correction leaves this alone;
     * `updatedAt` moves on every republish, typo fixes included.
     */
    headlineUpdatedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index('by_race', ['raceId'])
    .index('by_race_key', ['raceId', 'key'])
    // The news API pages across this table and `globalNews` in one order:
    // newest published first, or oldest change first for its change feed.
    .index('by_published', ['publishedAt'])
    .index('by_updated', ['updatedAt']),

  newsSources: defineTable({
    name: v.string(),
    feedUrl: v.string(),
    approvedBy: v.optional(v.id('users')),
    approvedAt: v.optional(v.number()),
    enabled: v.boolean(),
    pollIntervalMs: v.number(),
    nextPollAt: v.number(),
    lastError: v.optional(v.string()),
  })
    .index('by_next_poll', ['enabled', 'nextPollAt'])
    .index('by_feed_url', ['feedUrl']),

  newsCandidates: defineTable({
    sourceId: v.id('newsSources'),
    externalId: v.string(),
    contentHash: v.optional(v.string()),
    canonicalUrl: v.string(),
    title: v.string(),
    excerpt: v.string(),
    suggestedRaceSlug: v.optional(v.string()),
    suggestedDriverCodes: v.optional(v.array(v.string())),
    suggestedTeams: v.optional(v.array(v.string())),
    sourcePublishedAt: v.optional(v.number()),
    foundAt: v.number(),
    status: v.union(
      v.literal('queued'),
      v.literal('claimed'),
      v.literal('review'),
      v.literal('rejected'),
      v.literal('published'),
      v.literal('dead'),
    ),
    batchId: v.optional(v.id('newsBatches')),
    attempts: v.number(),
  })
    .index('by_source_external', ['sourceId', 'externalId'])
    .index('by_source_hash', ['sourceId', 'contentHash'])
    .index('by_url', ['canonicalUrl'])
    .index('by_status', ['status', 'foundAt'])
    .index('by_batch', ['batchId']),

  newsBatches: defineTable({
    key: v.string(),
    status: v.union(
      v.literal('queued'),
      v.literal('claimed'),
      v.literal('submitted'),
      v.literal('dead'),
    ),
    attempts: v.number(),
    leaseUntil: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_status', ['status', 'createdAt'])
    .index('by_key', ['key']),

  newsProposals: defineTable({
    candidateId: v.id('newsCandidates'),
    batchId: v.id('newsBatches'),
    headline: v.string(),
    body: v.string(),
    category: v.union(v.literal('pick_related'), v.literal('general')),
    raceSlug: v.optional(v.string()),
    affectsSessions: v.array(sessionType),
    confidence: v.union(
      v.literal('low'),
      v.literal('medium'),
      v.literal('high'),
    ),
    contradictions: v.optional(v.array(v.string())),
    reviewReason: v.string(),
    topic: v.optional(newsTopicValidator),
    status: v.union(
      v.literal('review'),
      v.literal('rejected'),
      v.literal('published'),
      v.literal('merged'),
      v.literal('handoff'),
    ),
    mergedIntoId: v.optional(v.id('newsProposals')),
    corroboratingCandidateIds: v.optional(v.array(v.id('newsCandidates'))),
    handoffNote: v.optional(v.string()),
    reviewerId: v.optional(v.id('users')),
    reviewedAt: v.optional(v.number()),
    publishedNewsId: v.optional(v.id('raceNews')),
    publishedGlobalId: v.optional(v.id('globalNews')),
  })
    .index('by_candidate', ['candidateId'])
    .index('by_status', ['status']),

  globalNews: defineTable({
    key: v.string(),
    headline: v.string(),
    body: v.string(),
    team: v.optional(v.string()),
    /** As on `raceNews`. */
    topic: v.optional(newsTopicValidator),
    sourceName: v.string(),
    sourceUrl: v.string(),
    sourcePublishedAt: v.optional(v.number()),
    feedEventId: v.id('feedEvents'),
    active: v.boolean(),
    publishedAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_key', ['key'])
    .index('by_published', ['publishedAt'])
    .index('by_updated', ['updatedAt']),

  // ============ NEWS API ============

  /**
   * Keys for the news API (`newsApi.ts`, `docs/news-api.md`). Only the
   * SHA-256 of a key is stored: the key itself is shown once, by
   * `newsApi:createKey`, and cannot be read back.
   */
  newsApiKeys: defineTable({
    /**
     * Who holds it, e.g. `trmnl`. For the operator and, on a self-serve
     * key, its owner. Never returned by the API itself.
     */
    label: v.string(),
    keyHash: v.string(),
    /** The first characters of the key, so a list can tell two keys apart. */
    prefix: v.string(),
    /**
     * What the key pays for, which sets its request limit and how late it
     * sees news (`NEWS_API_PLANS` in `newsApi.ts`). Unset on keys issued
     * before plans existed, which count as `commercial`.
     */
    plan: v.optional(newsApiPlanValidator),
    /**
     * The account that created it on `/f1-news-api/keys`
     * (`newsApiAccount.ts`). Unset on a key the operator issued.
     */
    userId: v.optional(v.id('users')),
    createdAt: v.number(),
    revokedAt: v.optional(v.number()),
  })
    .index('by_keyHash', ['keyHash'])
    .index('by_userId', ['userId']),

  /** Requests served per key per UTC day (`newsApi:recordRequest`). */
  newsApiUsage: defineTable({
    keyId: v.id('newsApiKeys'),
    /** `YYYY-MM-DD`, UTC. */
    day: v.string(),
    requests: v.number(),
  }).index('by_key_day', ['keyId', 'day']),

  /**
   * Where a news API key's change feed is POSTed (`newsApiWebhooks.ts`,
   * `docs/news-api.md`). Only a `commercial` key may have one.
   */
  newsApiWebhooks: defineTable({
    keyId: v.id('newsApiKeys'),
    /** https, a hostname, the default port. Checked by `webhookUrlProblem`. */
    url: v.string(),
    /**
     * The signing secret, in the clear: an HMAC has to be computed with the
     * secret itself, so a hash of it would sign nothing. Shown once, by
     * `createWebhook` or `rotateWebhookSecret`, and never returned by a list.
     */
    secret: v.string(),
    /** The secret a rotation replaced, still signed with until it expires. */
    previousSecret: v.optional(v.string()),
    previousSecretExpiresAt: v.optional(v.number()),
    /** The first characters of `secret`, so a list can tell two apart. */
    secretPrefix: v.string(),
    active: v.boolean(),
    disabledReason: v.optional(
      v.union(v.literal('operator'), v.literal('failures')),
    ),
    disabledAt: v.optional(v.number()),
    /**
     * A change-feed cursor (`newsApi.ts` `encodeCursor`): everything before
     * it has been delivered. It moves only when a batch is accepted.
     */
    cursor: v.string(),
    consecutiveFailures: v.number(),
    /** The next retry after a failure. Unset when nothing is owed. */
    nextAttemptAt: v.optional(v.number()),
    /** Held by the one delivery in flight, so two never overlap. */
    leaseId: v.optional(v.string()),
    leaseUntil: v.optional(v.number()),
    lastAttemptAt: v.optional(v.number()),
    /** HTTP status of the last attempt. Unset when it got no response. */
    lastStatus: v.optional(v.number()),
    lastError: v.optional(v.string()),
    lastSuccessAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_key', ['keyId'])
    .index('by_active', ['active']),

  /**
   * A story's headline and body in another language, for the news API's
   * `lang` (`newsApiTranslations.ts`, `docs/news-api.md`). One row per story
   * per language. Served only while `sourceHash` matches the story's current
   * English, so a correction is never read through a stale translation.
   */
  newsApiTranslations: defineTable({
    /** The `raceNews` or `globalNews` id. */
    newsId: v.string(),
    language: newsTranslationLanguageValidator,
    headline: v.string(),
    body: v.string(),
    /** `translationSourceHash` of the English headline and body it was made from. */
    sourceHash: v.string(),
    translatedAt: v.number(),
  }).index('by_news_language', ['newsId', 'language']),

  /**
   * Visitors who asked, between seasons, for one email when picks open for
   * the next one (`seasonReminders.ts`, the landing page's `OffSeasonHero`).
   */
  seasonReminders: defineTable({
    /** Lower-cased, so one address joins once per season. */
    email: v.string(),
    /** The season they are waiting for. */
    season: v.number(),
    createdAt: v.number(),
    /** When the one email was handed to the mail provider. */
    sentAt: v.optional(v.number()),
  })
    .index('by_season_and_email', ['season', 'email'])
    .index('by_season_and_sentAt', ['season', 'sentAt']),

  /** People who asked to hear when the news API opens to subscribers. */
  newsApiWaitlist: defineTable({
    /** Lower-cased, so one address joins once. */
    email: v.string(),
    useCase: v.optional(v.string()),
    /** Whether they would build something personal or commercial. */
    use: v.optional(v.union(v.literal('personal'), v.literal('commercial'))),
    createdAt: v.number(),
  }).index('by_email', ['email']),

  announcements: defineTable({
    message: v.string(),
    active: v.boolean(),
    // Optional call to action, e.g. point at /results-policy when explaining
    // why scores moved.
    linkPath: v.optional(v.string()),
    linkLabel: v.optional(v.string()),
    // Optional show window (ms epoch). Unset = no bound on that side.
    startsAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_active', ['active']),

  // ============ IN-APP NOTIFICATIONS ============

  inAppNotifications: defineTable({
    userId: v.id('users'), // recipient
    type: v.union(
      v.literal('results_published'),
      v.literal('results_amended'),
      v.literal('session_locked'),
      v.literal('announcement'),
      v.literal('new_follower'),
      // season_recap — once per season, links to /p/:username/season. Uses
      // the announcement fields (title, body, linkPath).
      v.literal('season_recap'),
    ),
    readAt: v.optional(v.number()),
    createdAt: v.number(),
    // new_follower — who followed; the row links to their profile. One row
    // per follower, so a follow/unfollow loop cannot fill the bell.
    actorUserId: v.optional(v.id('users')),
    actorUsername: v.optional(v.string()),
    actorDisplayName: v.optional(v.string()),
    // race context (results_published + results_amended + session_locked)
    raceId: v.optional(v.id('races')),
    sessionType: v.optional(sessionType),
    raceName: v.optional(v.string()),
    raceSlug: v.optional(v.string()),
    // results_published + results_amended
    points: v.optional(v.number()),
    // results_amended — admin's user-facing explanation of the change
    amendmentNote: v.optional(v.string()),
    // announcement — one-off broadcast to every player
    title: v.optional(v.string()),
    body: v.optional(v.string()),
    linkPath: v.optional(v.string()),
  })
    .index('by_user_created', ['userId', 'createdAt'])
    .index('by_user_unread', ['userId', 'readAt'])
    // Unread-only paging, newest first. `by_user_unread` can serve the same
    // range, but it orders the matches by `_creationTime`, and a re-surfaced
    // `results_amended` row rewrites `createdAt` without moving that — so it
    // would sort by when the result was first published rather than when it
    // was amended, which is the one thing that view is about.
    .index('by_user_unread_created', ['userId', 'readAt', 'createdAt'])
    .index('by_user_type_raceId_and_sessionType', [
      'userId',
      'type',
      'raceId',
      'sessionType',
    ])
    .index('by_raceId_and_sessionType', ['raceId', 'sessionType']),

  // F1 Store products for an affiliate store page (`storeProducts.ts`), one
  // row per item per Impact catalog. Replaced whole on every sync, so a sold
  // out or delisted item disappears rather than lingering.
  storeProducts: defineTable({
    page: v.string(),
    catalogId: v.string(),
    catalogItemId: v.string(),
    name: v.string(),
    imageUrl: v.string(),
    /** Impact tracking link to the product, as the catalog supplies it. */
    url: v.string(),
    currentPrice: v.number(),
    originalPrice: v.optional(v.number()),
    currency: v.string(),
    inStock: v.boolean(),
    syncedAt: v.number(),
  }).index('by_page_and_catalogId', ['page', 'catalogId']),
});
