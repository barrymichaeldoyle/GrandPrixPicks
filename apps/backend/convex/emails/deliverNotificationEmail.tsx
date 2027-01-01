'use node';

import { type Infer, v } from 'convex/values';

import { seasonPicksLockTitle } from '../seasonPicksLock';
import type { ReactElement } from 'react';
import { render } from 'react-email';

import { internal } from '../_generated/api';
import { internalAction } from '../_generated/server';
import { sendEmail } from '../lib/email';
import { PredictionReminderEmail } from './PredictionReminderEmail';
import { ResultsEmailShell } from './ResultsEmail.shared';
import { SeasonPicksOpenEmail } from './SeasonPicksOpenEmail';
import { SeasonRecapEmail } from './SeasonRecapEmail';
import { SignupNudgeEmail } from './SignupNudgeEmail';
import { buildCalendarLinks } from './urls';

/**
 * Renders and sends one notification email.
 *
 * This is a Node action because React Email's `render` needs `react-dom/server`,
 * which the default Convex runtime does not provide. Everything that decides
 * *whether* to send lives in `notificationEmails.send`, which is a mutation and
 * therefore transactional: it flips the job to `accepted` and schedules this
 * action in the same commit, so a job is handed to Resend exactly once. The
 * `idempotencyKey` covers the remaining case, where the action itself is
 * retried after an ambiguous failure.
 */

const sessionRow = v.object({
  label: v.string(),
  startAt: v.number(),
  isSprint: v.boolean(),
});

/**
 * What a reminder leads with for someone who sat out the last round.
 *
 * Four weeks of "your picks lock in 3 days" reached every lapsed newcomer on
 * prod and brought none of them back, so for them the deadline goes second and
 * the weekend's news goes first. `lastPlayed` is the hook that this is a game
 * they are already in, not a sign-up pitch.
 */
const lapsedLead = v.object({
  headline: v.union(v.string(), v.null()),
  sourceName: v.union(v.string(), v.null()),
  writeupUrl: v.union(v.string(), v.null()),
  lastPlayed: v.union(
    v.object({
      raceName: v.string(),
      points: v.number(),
      position: v.union(v.number(), v.null()),
      totalPlayers: v.union(v.number(), v.null()),
    }),
    v.null(),
  ),
});

const nextRace = v.union(
  v.object({ name: v.string(), raceUrl: v.string(), lockAt: v.number() }),
  v.null(),
);

const payload = v.union(
  /**
   * The season-end mail. `raceUrl` is the player's recap page: the field keeps
   * its name because the plain-text footer prints it for every kind.
   */
  v.object({
    kind: v.literal('season_recap'),
    season: v.number(),
    raceUrl: v.string(),
    points: v.number(),
    rank: v.union(v.number(), v.null()),
    players: v.number(),
    weekends: v.number(),
    /**
     * The next season's season picks, when they are still to open and the
     * reader will get the email that says so (`seasonPicksOpen.ts`).
     */
    nextSeasonPicks: v.optional(
      v.object({ season: v.number(), openAt: v.number(), lockAt: v.number() }),
    ),
    /**
     * Set instead once they are open, for a reader who has not made theirs.
     * `picksUrl` is the dashboard.
     */
    seasonPicksOpen: v.optional(
      v.object({
        season: v.number(),
        lockAt: v.number(),
        picksUrl: v.string(),
      }),
    ),
  }),
  /**
   * "Season picks are open" (`seasonPicksOpen.ts`). `raceUrl` is the
   * dashboard, where season picks are made.
   */
  v.object({
    kind: v.literal('season_open'),
    season: v.number(),
    raceUrl: v.string(),
    lockAt: v.number(),
  }),
  /**
   * "Season picks lock in 24 hours" (`seasonPicksLock.ts`), to a player with
   * no season picks. `raceUrl` is the dashboard.
   */
  v.object({
    kind: v.literal('season_lock'),
    season: v.number(),
    raceUrl: v.string(),
    lockAt: v.number(),
  }),
  /**
   * The results mail for a player who has scored this season but sat this
   * weekend out. Without it a lapsed player never saw a result again, only
   * deadlines. The body is spoiler-free and names the race.
   */
  v.object({
    kind: v.literal('recap'),
    raceName: v.string(),
    raceUrl: v.string(),
    round: v.number(),
    countryCode: v.union(v.string(), v.null()),
    // Optional because jobs already scheduled before spoiler-free emails
    // still carry them. New jobs omit them; do not put them in the body.
    podium: v.optional(v.array(v.string())),
    weekendWinner: v.optional(
      v.union(v.object({ name: v.string(), points: v.number() }), v.null()),
    ),
    nextRace,
  }),
  v.object({
    kind: v.literal('reminder'),
    raceName: v.string(),
    raceUrl: v.string(),
    round: v.number(),
    countryCode: v.union(v.string(), v.null()),
    lockAt: v.number(),
    sessions: v.array(sessionRow),
    lapsed: v.optional(lapsedLead),
    // True when the reader has default picks that this weekend's locks would
    // write for any session they leave unpicked (`defaultPicks.ts`). Absent
    // otherwise, and the mail is unchanged.
    hasDefaultPicks: v.optional(v.literal(true)),
  }),
  v.object({
    kind: v.literal('signup'),
    raceName: v.union(v.string(), v.null()),
    raceUrl: v.string(),
  }),
  v.object({
    kind: v.literal('summary'),
    raceName: v.string(),
    raceUrl: v.string(),
    round: v.number(),
    countryCode: v.union(v.string(), v.null()),
    // Optional because jobs already scheduled before spoiler-free emails
    // still carry scores, rank and best pick. New jobs omit them; do not
    // put them in the body.
    top5Points: v.optional(v.number()),
    h2hPoints: v.optional(v.number()),
    weekendRank: v.optional(
      v.union(
        v.object({ position: v.number(), totalPlayers: v.number() }),
        v.null(),
      ),
    ),
    bestPick: v.optional(
      v.union(
        v.object({
          driverName: v.string(),
          predictedPosition: v.number(),
          actualPosition: v.union(v.number(), v.null()),
          points: v.number(),
          sessionLabel: v.string(),
        }),
        v.null(),
      ),
    ),
    nextRace: v.optional(nextRace),
    // Present when any of this weekend's scored picks were written from the
    // reader's default picks (`defaultPicks.ts`); absent otherwise, and the
    // mail is unchanged. `sessions` are the full labels of the sessions that
    // used them for the Top 5, in weekend order; `wholeWeekend` is every
    // session of it. `teammateSessions` had the reader's own Top 5 and only
    // their duels filled.
    defaultPicks: v.optional(
      v.object({
        sessions: v.array(v.string()),
        wholeWeekend: v.boolean(),
        teammateSessions: v.optional(v.array(v.string())),
        settingsUrl: v.string(),
      }),
    ),
  }),
);

/**
 * A stored timezone is whatever the browser reported at sign-up, so it can be
 * absent or stale enough that `Intl` rejects it. A reminder that fails to
 * render is a reminder nobody gets, so an unusable zone falls back to UTC
 * rather than throwing.
 */
function safeTimeZone(timezone: string | undefined): string {
  if (!timezone) {
    return 'UTC';
  }
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: timezone }).format(0);
    return timezone;
  } catch {
    return 'UTC';
  }
}

export function formatSessionSchedule(
  sessions: Array<{ label: string; startAt: number; isSprint: boolean }>,
  timezone: string | undefined,
) {
  const timeZone = safeTimeZone(timezone);
  // Assembled from parts rather than taken whole: a locale's own shape for
  // this combination is not stable across ICU versions (en-GB currently gives
  // "Sun 27 Sept"), and these strings sit in a fixed-width schedule column.
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  return sessions.map((session) => {
    const parts = new Map(
      day
        .formatToParts(session.startAt)
        .map((part) => [part.type, part.value] as const),
    );
    return {
      label: session.label,
      date: `${parts.get('weekday')}, ${parts.get('day')} ${parts.get('month')}`,
      time: clock.format(session.startAt),
      isSprint: session.isSprint,
    };
  });
}

/** Whole units only: an email read hours after it was sent should not look precise. */
export function formatTimeUntil(ms: number): string {
  const hours = Math.round(ms / 3600000);
  if (hours >= 48) {
    const days = Math.round(hours / 24);
    return `${days} days`;
  }
  if (hours >= 2) {
    return `${hours} hours`;
  }
  const minutes = Math.max(1, Math.round(ms / 60000));
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

export type ResultsMailCopy = {
  subject: string;
  previewText: string;
  headline: string;
  intro: string;
  primaryCtaLabel: string;
};

/** Subject, preview and body for a player who scored this weekend. */
export function summaryEmailCopy(raceName: string): ResultsMailCopy {
  const headline = `Your ${raceName} results are ready`;
  return {
    subject: headline,
    previewText: 'No spoilers in this email.',
    headline,
    intro: "No spoilers here. Open your results when you've watched the race.",
    primaryCtaLabel: 'View my results',
  };
}

/** Subject, preview and body for a player who sat this weekend out. */
export function recapEmailCopy(raceName: string): ResultsMailCopy {
  const headline = `${raceName} results are in`;
  const intro = 'See who scored the most points this weekend.';
  return {
    subject: headline,
    previewText: intro,
    headline,
    intro,
    primaryCtaLabel: 'See weekend standings',
  };
}

/**
 * Subject and body for the season-end mail. The rank is the hook, so it leads
 * when there is one; a player on the board alone just gets their points.
 */
export function seasonRecapEmailCopy(recap: {
  season: number;
  points: number;
  rank: number | null;
  players: number;
  weekends: number;
}): { subject: string; headline: string; intro: string } {
  const weekends =
    recap.weekends === 1 ? '1 weekend' : `${recap.weekends} weekends`;
  const standing =
    recap.rank !== null && recap.players > 1
      ? `You finished ${ordinal(recap.rank)} of ${recap.players} with ${pointsText(recap.points)} from ${weekends}.`
      : `You scored ${pointsText(recap.points)} from ${weekends}.`;
  return {
    subject: `Your ${recap.season} season recap`,
    headline: `That's the ${recap.season} season`,
    intro: `${standing} See your best weekend, the driver you picked most and every round you played.`,
  };
}

/** "1 January", in the reader's own time zone. */
function dayAndMonth(at: number, timezone: string | undefined): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTimeZone(timezone),
    day: 'numeric',
    month: 'long',
  }).format(at);
}

/**
 * The recap's line about next season, for a reader who will get the
 * "season picks are open" email. Dates in their own zone: the 2027 lock is
 * 24 February in UTC and still the 23rd across the Americas.
 */
export function seasonRecapNextSeasonLine(
  next: { season: number; openAt: number; lockAt: number },
  timezone: string | undefined,
): string {
  // The month, not the day: they open when they are announced
  // (`SEASON_PICKS_ANNOUNCED_AT`), which is thrown by hand on or after it.
  const month = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    month: 'long',
  }).format(next.openAt);
  return `${next.season} season picks open in ${month}. Pick the championship Top 5 and the winner of every team-mate battle before testing starts on ${dayAndMonth(next.lockAt, timezone)}. We'll email you when they open.`;
}

/** The recap's lines above the button to next season's picks. */
export function seasonRecapPicksOpenCopy(
  open: { season: number; lockAt: number },
  timezone: string | undefined,
): { headline: string; body: string } {
  return {
    headline: `${open.season} season picks are open`,
    body: `Predict the championship Top 5 and every team-mate battle before picks lock on ${dayAndMonth(open.lockAt, timezone)}.`,
  };
}

/** Subject and body for "season picks are open". */
export function seasonPicksOpenEmailCopy(
  open: { season: number; lockAt: number },
  timezone: string | undefined,
): { subject: string; headline: string; intro: string; detail: string } {
  const [lock] = formatSessionSchedule(
    [{ label: 'Lock', startAt: open.lockAt, isSprint: false }],
    timezone,
  );
  return {
    subject: `${open.season} season picks are open`,
    headline: `${open.season} season picks are open`,
    intro: `Predict the ${open.season} drivers' championship Top 5 and who finishes ahead at every team. Picks lock when pre-season testing starts: ${lock.date}, ${lock.time}.`,
    detail:
      "Your season picks also become your default picks, used for any weekend session you don't pick yourself.",
  };
}

/**
 * The last call before season picks lock. The hours are counted at render,
 * so a send that runs late still says how long is left.
 */
export function seasonPicksLockEmailCopy(
  lock: { season: number; lockAt: number },
  timezone: string | undefined,
  now: number,
): { subject: string; headline: string; intro: string; detail: string } {
  const [at] = formatSessionSchedule(
    [{ label: 'Lock', startAt: lock.lockAt, isSprint: false }],
    timezone,
  );
  const headline = seasonPicksLockTitle(lock.season, lock.lockAt, now);
  return {
    subject: headline,
    headline,
    intro: `You haven't made your ${lock.season} season picks. They lock when pre-season testing starts: ${at.date}, ${at.time}.`,
    detail:
      "Your season picks also become your default picks, used for any weekend session you don't pick yourself.",
  };
}

/** "Qualifying", "Sprint and Race", "Sprint Qualifying, Sprint and Race". */
function listLabels(labels: ReadonlyArray<string>): string {
  if (labels.length <= 1) {
    return labels.join('');
  }
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

/**
 * The results mail's line for a reader whose default picks were scored for
 * some or all of the weekend. Names the sessions unless it was all of them,
 * so it stays true when the reader picked some sessions themselves.
 */
export function defaultPicksUsedLine(used: {
  sessions: ReadonlyArray<string>;
  wholeWeekend: boolean;
  teammateSessions?: ReadonlyArray<string>;
}): string {
  const lines: string[] = [];
  if (used.wholeWeekend) {
    lines.push('Your default picks were used this weekend.');
  } else if (used.sessions.length > 0) {
    lines.push(
      `Your default picks were used for ${listLabels(used.sessions)}.`,
    );
  }
  if (used.teammateSessions?.length) {
    lines.push(
      `We filled in your team-mate picks for ${listLabels(used.teammateSessions)}.`,
    );
  }
  return lines.join(' ');
}

export const DEFAULT_PICKS_LINK_LABEL = 'Change your default picks';

/** The reminder's line for a reader who has default picks to fall back on. */
export const REMINDER_DEFAULT_PICKS_LINE =
  "Your default picks will be used for any session you don't pick.";

/** "Next: Mexican Grand Prix. Picks lock Sat, 31 Oct, 21:00 UTC." */
export function nextRaceLine(
  next: { name: string; lockAt: number } | null | undefined,
  timezone: string | undefined,
): string | undefined {
  if (!next) {
    return undefined;
  }
  const [lock] = formatSessionSchedule(
    [{ label: 'Lock', startAt: next.lockAt, isSprint: false }],
    timezone,
  );
  return `Next: ${next.name}. Picks lock ${lock.date}, ${lock.time}.`;
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${n}th`;
  }
  const suffix = { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

/**
 * The session a reminder's deadline belongs to. Matched by time, not taken
 * from the top of the list: on a sprint weekend an earlier session can still
 * be open when a later one's reminder goes out.
 */
export function lockingSessionLabel(reminder: {
  lockAt: number;
  sessions: ReadonlyArray<{ label: string; startAt: number }>;
}): string | undefined {
  return reminder.sessions.find(
    (session) => session.startAt === reminder.lockAt,
  )?.label;
}

/** "1 point", "31 points". */
function pointsText(points: number): string {
  return `${points} ${points === 1 ? 'point' : 'points'}`;
}

/** "Last time out: Italian Grand Prix, 31 points, 5th of 14." */
export function lastPlayedLine(last: {
  raceName: string;
  points: number;
  position: number | null;
  totalPlayers: number | null;
}): string {
  const rank =
    last.position !== null && last.totalPlayers !== null
      ? `, ${ordinal(last.position)} of ${last.totalPlayers}`
      : '';
  return `Last time out: ${last.raceName}, ${pointsText(last.points)}${rank}.`;
}

export type DeliverPayload = Infer<typeof payload>;
export type LapsedLead = Infer<typeof lapsedLead>;

export const deliver = internalAction({
  args: {
    jobId: v.optional(v.id('notificationEmails')),
    to: v.string(),
    idempotencyKey: v.string(),
    unsubscribeUrl: v.string(),
    settingsUrl: v.string(),
    logoUrl: v.string(),
    timezone: v.optional(v.string()),
    payload,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    try {
      const shared = {
        settingsUrl: args.settingsUrl,
        unsubscribeUrl: args.unsubscribeUrl,
        logoUrl: args.logoUrl,
      };
      let subject: string;
      let body: ReactElement;
      let lines: Array<string>;

      if (args.payload.kind === 'reminder') {
        const timeUntilLock = formatTimeUntil(args.payload.lockAt - Date.now());
        const sessions = formatSessionSchedule(
          args.payload.sessions,
          args.timezone,
        );
        const lockSession = lockingSessionLabel(args.payload);
        const lapsed = args.payload.lapsed;
        const lastPlayed = lapsed?.lastPlayed
          ? lastPlayedLine(lapsed.lastPlayed)
          : null;
        // A lapsed reader has already ignored the deadline subject for weeks,
        // so theirs carries the story instead when there is one.
        subject =
          lapsed?.headline && lapsed.headline.length <= 80
            ? `${args.payload.raceName}: ${lapsed.headline}`
            : `${args.payload.raceName}: ${lockSession ? `${lockSession} picks` : 'your picks'} lock in ${timeUntilLock}`;
        lines = [
          ...(lapsed?.headline ? [lapsed.headline, ''] : []),
          ...(lastPlayed ? [lastPlayed, ''] : []),
          `${lockSession ? `${lockSession} picks` : 'Picks'} for the ${args.payload.raceName} lock in ${timeUntilLock}.`,
          ...(args.payload.hasDefaultPicks
            ? [REMINDER_DEFAULT_PICKS_LINE]
            : []),
          '',
          ...sessions.map((s) => `${s.label}: ${s.date}, ${s.time}`),
          ...(lapsed?.writeupUrl ? ['', lapsed.writeupUrl] : []),
        ];
        body = (
          <PredictionReminderEmail
            {...shared}
            raceName={args.payload.raceName}
            raceUrl={args.payload.raceUrl}
            timeUntilLock={timeUntilLock}
            lockSession={lockSession}
            sessions={sessions}
            round={args.payload.round}
            countryCode={args.payload.countryCode}
            lead={
              lapsed?.headline
                ? {
                    headline: lapsed.headline,
                    sourceName: lapsed.sourceName,
                    writeupUrl: lapsed.writeupUrl,
                  }
                : undefined
            }
            lastPlayed={lastPlayed ?? undefined}
            defaultPicksLine={
              args.payload.hasDefaultPicks
                ? REMINDER_DEFAULT_PICKS_LINE
                : undefined
            }
          />
        );
      } else if (args.payload.kind === 'season_recap') {
        const copy = seasonRecapEmailCopy(args.payload);
        const nextSeasonLine = args.payload.nextSeasonPicks
          ? seasonRecapNextSeasonLine(
              args.payload.nextSeasonPicks,
              args.timezone,
            )
          : undefined;
        const open = args.payload.seasonPicksOpen;
        const openCopy = open
          ? seasonRecapPicksOpenCopy(open, args.timezone)
          : undefined;
        subject = copy.subject;
        lines = [
          copy.headline,
          copy.intro,
          ...(nextSeasonLine ? ['', nextSeasonLine] : []),
          ...(open && openCopy
            ? ['', openCopy.headline, openCopy.body, open.picksUrl]
            : []),
        ];
        body = (
          <SeasonRecapEmail
            {...shared}
            season={args.payload.season}
            recapUrl={args.payload.raceUrl}
            headline={copy.headline}
            intro={copy.intro}
            nextSeasonLine={nextSeasonLine}
            seasonPicks={
              open && openCopy
                ? {
                    ...openCopy,
                    season: open.season,
                    picksUrl: open.picksUrl,
                  }
                : undefined
            }
          />
        );
      } else if (args.payload.kind === 'season_lock') {
        const copy = seasonPicksLockEmailCopy(
          args.payload,
          args.timezone,
          Date.now(),
        );
        subject = copy.subject;
        lines = [copy.headline, copy.intro, copy.detail];
        body = (
          <SeasonPicksOpenEmail
            {...shared}
            season={args.payload.season}
            picksUrl={args.payload.raceUrl}
            headline={copy.headline}
            intro={copy.intro}
            detail={copy.detail}
          />
        );
      } else if (args.payload.kind === 'season_open') {
        const copy = seasonPicksOpenEmailCopy(args.payload, args.timezone);
        subject = copy.subject;
        lines = [copy.headline, copy.intro, copy.detail];
        body = (
          <SeasonPicksOpenEmail
            {...shared}
            season={args.payload.season}
            picksUrl={args.payload.raceUrl}
            headline={copy.headline}
            intro={copy.intro}
            detail={copy.detail}
          />
        );
      } else if (args.payload.kind === 'recap') {
        const { raceName } = args.payload;
        const next = args.payload.nextRace;
        const copy = recapEmailCopy(raceName);
        const helperText = nextRaceLine(next, args.timezone);
        subject = copy.subject;
        lines = [
          copy.headline,
          copy.intro,
          ...(helperText ? ['', helperText, next!.raceUrl] : []),
        ];
        body = (
          <ResultsEmailShell
            {...shared}
            previewText={copy.previewText}
            headline={copy.headline}
            intro={copy.intro}
            raceName={raceName}
            raceUrl={args.payload.raceUrl}
            round={args.payload.round}
            countryCode={args.payload.countryCode}
            primaryCtaLabel={copy.primaryCtaLabel}
            secondaryCtaLabel={next ? `Make ${next.name} picks` : undefined}
            secondaryCtaUrl={next?.raceUrl}
            helperText={helperText}
            calendarLinks={buildCalendarLinks('https://grandprixpicks.com')}
            footerText="You're receiving this because you have result notifications enabled."
          />
        );
      } else if (args.payload.kind === 'signup') {
        subject = args.payload.raceName
          ? `Make your ${args.payload.raceName} picks`
          : 'Make your first picks';
        lines = [
          args.payload.raceName
            ? `Pick your Top 5 for the ${args.payload.raceName}.`
            : 'Pick your Top 5 for the next race.',
        ];
        body = (
          <SignupNudgeEmail
            {...shared}
            raceName={args.payload.raceName}
            raceUrl={args.payload.raceUrl}
          />
        );
      } else {
        const { raceName, defaultPicks } = args.payload;
        const copy = summaryEmailCopy(raceName);
        const next = args.payload.nextRace;
        const helperText = nextRaceLine(next, args.timezone);
        const notice = defaultPicks
          ? {
              text: defaultPicksUsedLine(defaultPicks),
              linkLabel: DEFAULT_PICKS_LINK_LABEL,
              url: defaultPicks.settingsUrl,
            }
          : undefined;
        subject = copy.subject;
        lines = [
          copy.headline,
          copy.intro,
          ...(notice
            ? ['', notice.text, `${notice.linkLabel}: ${notice.url}`]
            : []),
          ...(helperText ? ['', helperText, next!.raceUrl] : []),
        ];
        body = (
          <ResultsEmailShell
            {...shared}
            previewText={copy.previewText}
            headline={copy.headline}
            intro={copy.intro}
            raceName={raceName}
            raceUrl={args.payload.raceUrl}
            round={args.payload.round}
            countryCode={args.payload.countryCode}
            primaryCtaLabel={copy.primaryCtaLabel}
            secondaryCtaLabel={next ? `Make ${next.name} picks` : undefined}
            secondaryCtaUrl={next?.raceUrl}
            helperText={helperText}
            notice={notice}
            calendarLinks={buildCalendarLinks('https://grandprixpicks.com')}
            footerText="You're receiving this because you have result notifications enabled."
          />
        );
      }

      const emailId = await sendEmail(ctx, {
        from:
          process.env.EMAIL_FROM ??
          'Grand Prix Picks <noreply@grandprixpicks.com>',
        to: args.to,
        subject,
        html: await render(body),
        text: [
          ...lines,
          '',
          args.payload.raceUrl,
          '',
          `Unsubscribe: ${args.unsubscribeUrl}`,
        ].join('\n'),
        headers: [
          { name: 'List-Unsubscribe', value: `<${args.unsubscribeUrl}>` },
          {
            name: 'List-Unsubscribe-Post',
            value: 'List-Unsubscribe=One-Click',
          },
        ],
        idempotencyKey: args.idempotencyKey,
      });
      if (args.jobId) {
        await ctx.runMutation(internal.notificationEmails.recordEmailId, {
          id: args.jobId,
          emailId,
        });
      }
    } catch (error) {
      // `send` already marked the job `accepted`, because scheduling this
      // action commits with that mutation. Only this side knows the render
      // or the handoff then failed, so report it back or the mail is lost
      // with the job still claiming success.
      if (args.jobId) {
        await ctx.runMutation(internal.notificationEmails.markDeliveryFailed, {
          id: args.jobId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      throw error;
    }
    return null;
  },
});
