import { emailColors } from '@grandprixpicks/shared/tokens';
import { render } from 'react-email';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PICKS_LINK_LABEL,
  defaultPicksUsedLine,
  formatSessionSchedule,
  formatTimeUntil,
  lastPlayedLine,
  lockingSessionLabel,
  nextRaceLine,
  ordinal,
  recapEmailCopy,
  REMINDER_DEFAULT_PICKS_LINE,
  seasonRecapEmailCopy,
  summaryEmailCopy,
} from './deliverNotificationEmail';
import { PredictionReminderEmail } from './PredictionReminderEmail';
import { ResultsEmailShell } from './ResultsEmail.shared';
import { SignupNudgeEmail } from './SignupNudgeEmail';

const shared = {
  settingsUrl: 'https://grandprixpicks.com/settings',
  unsubscribeUrl: 'https://convex.site/notifications/unsubscribe?token=abc',
  logoUrl: 'https://grandprixpicks.com/logo-email.png',
};

function readableHtml(html: string) {
  return html.replaceAll('&#x27;', "'");
}

// The inline HTML this replaced was dark. `emailColors` is the light shell, and
// nothing else in the product uses it, so a regression here is invisible
// without an assertion.
describe('notification email templates', () => {
  it('renders the reminder on the light shell, with every open deadline', async () => {
    const html = await render(
      <PredictionReminderEmail
        {...shared}
        raceName="Azerbaijan Grand Prix"
        raceUrl="https://grandprixpicks.com/races/azerbaijan-2026?utm_medium=email"
        timeUntilLock="24 hours"
        round={17}
        countryCode="az"
        sessions={[
          {
            label: 'Qualifying',
            date: 'Sat, 26 Sep',
            time: '12:00 UTC',
            isSprint: false,
          },
          {
            label: 'Race',
            date: 'Sun, 27 Sep',
            time: '11:00 UTC',
            isSprint: false,
          },
        ]}
      />,
    );
    expect(html).toContain(`background-color:${emailColors.page}`);
    expect(html).toContain('Qualifying');
    expect(html).toContain('Sat, 26 Sep');
    expect(html).toContain('Sun, 27 Sep');
    expect(html).toContain('utm_medium=email');
    expect(html).toContain(shared.unsubscribeUrl);
    expect(html).not.toMatch(/default picks/i);
  });

  it('renders the summary without scores, rank or a finishing position', async () => {
    const html = await render(
      <ResultsEmailShell
        {...shared}
        previewText="No spoilers in this email."
        headline="Your Azerbaijan Grand Prix results are ready"
        intro="No spoilers here. Open your results when you've watched the race."
        raceName="Azerbaijan Grand Prix"
        raceUrl="https://grandprixpicks.com/leaderboard?time=weekend&raceId=x"
        round={17}
        countryCode="az"
        primaryCtaLabel="View my results"
        footerText="You're receiving this because you have result notifications enabled."
      />,
    );
    const text = readableHtml(html);
    expect(html).toContain(`background-color:${emailColors.page}`);
    expect(html.indexOf('Round')).toBeGreaterThan(-1);
    expect(html.indexOf('Round')).toBeLessThan(
      html.indexOf('Your Azerbaijan Grand Prix results are ready'),
    );
    expect(text).toContain('Your Azerbaijan Grand Prix results are ready');
    expect(text).toContain(
      "No spoilers here. Open your results when you've watched the race.",
    );
    expect(text).toContain('View my results');
    expect(text).toContain('No spoilers in this email.');
    expect(text).not.toMatch(/\b\d+\s+points?\b/i);
    expect(text).not.toMatch(/\bP\d+\b/);
    expect(text).not.toContain('Best pick');
    expect(text).not.toMatch(/default picks/i);
    expect(html).toContain(shared.unsubscribeUrl);
  });

  it('puts the lapsed lead above the deadline, with the story link', async () => {
    const html = await render(
      <PredictionReminderEmail
        {...shared}
        raceName="Azerbaijan Grand Prix"
        raceUrl="https://grandprixpicks.com/races/azerbaijan-2026?utm_medium=email"
        timeUntilLock="24 hours"
        round={17}
        countryCode="az"
        sessions={[]}
        lead={{
          headline: 'Baku forecast: 40 km/h gusts for qualifying',
          sourceName: 'FIA',
          writeupUrl:
            'https://grandprixpicks.com/races/azerbaijan-2027?utm_medium=email#news-baku-wind',
        }}
        lastPlayed="Last time out: Italian Grand Prix, 12 points, 2nd of 2."
      />,
    );
    const headlineAt = html.indexOf('Baku forecast');
    const deadlineAt = html.indexOf('lock in');
    expect(headlineAt).toBeGreaterThan(-1);
    expect(headlineAt).toBeLessThan(deadlineAt);
    expect(html).toContain('Read the story');
    expect(html).toContain('Last time out: Italian Grand Prix');
  });

  it('renders the summary next-race button without a weekend rank or best pick', async () => {
    const html = await render(
      <ResultsEmailShell
        {...shared}
        previewText="No spoilers in this email."
        headline="Your Azerbaijan Grand Prix results are ready"
        intro="No spoilers here. Open your results when you've watched the race."
        raceName="Azerbaijan Grand Prix"
        raceUrl="https://grandprixpicks.com/leaderboard?time=weekend&raceId=x"
        round={17}
        countryCode="az"
        primaryCtaLabel="View my results"
        secondaryCtaLabel="Make Singapore Grand Prix picks"
        secondaryCtaUrl="https://grandprixpicks.com/races/singapore-2026?utm_medium=email"
        helperText="Next: Singapore Grand Prix. Picks lock Fri, 9 Oct, 12:30 UTC."
        footerText="You're receiving this because you have result notifications enabled."
      />,
    );
    expect(html).toContain('Make Singapore Grand Prix picks');
    expect(html).toContain('Picks lock Fri, 9 Oct, 12:30 UTC.');
    expect(html).not.toContain('of 14 players');
    expect(html).not.toContain('Best pick');
    expect(html).not.toContain('Lando Norris');
  });

  it('renders the recap without a winner, podium or weekend leader', async () => {
    const html = await render(
      <ResultsEmailShell
        {...shared}
        previewText="See who scored the most points this weekend."
        headline="Madrid Grand Prix results are in"
        intro="See who scored the most points this weekend."
        raceName="Madrid Grand Prix"
        raceUrl="https://grandprixpicks.com/leaderboard?time=weekend&raceId=x"
        round={14}
        countryCode="es"
        primaryCtaLabel="See weekend standings"
        footerText="You're receiving this because you have result notifications enabled."
      />,
    );
    expect(html).toContain('Madrid Grand Prix results are in');
    expect(html).toContain('See who scored the most points this weekend.');
    expect(html).toContain('See weekend standings');
    expect(html).not.toContain('wins');
    expect(html).not.toContain('Verstappen');
    expect(html).not.toMatch(/\b\d+\s+points?\b/i);
  });

  it('says default picks were used, with the link to change them, still spoiler-free', async () => {
    const settingsUrl =
      'https://grandprixpicks.com/settings?utm_campaign=weekend_summary#default-picks';
    const html = await render(
      <ResultsEmailShell
        {...shared}
        previewText="No spoilers in this email."
        headline="Your Azerbaijan Grand Prix results are ready"
        intro="No spoilers here. Open your results when you've watched the race."
        raceName="Azerbaijan Grand Prix"
        raceUrl="https://grandprixpicks.com/leaderboard?time=weekend&raceId=x"
        round={17}
        countryCode="az"
        primaryCtaLabel="View my results"
        notice={{
          text: defaultPicksUsedLine({
            sessions: ['Qualifying'],
            wholeWeekend: false,
          }),
          linkLabel: DEFAULT_PICKS_LINK_LABEL,
          url: settingsUrl,
        }}
        footerText="You're receiving this because you have result notifications enabled."
      />,
    );
    const text = readableHtml(html);
    expect(text).toContain('Your default picks were used for Qualifying.');
    expect(text).toContain('Change your default picks');
    expect(html).toContain(settingsUrl.replaceAll('&', '&amp;'));
    // Beside the score's stand-in, ahead of the button that opens it.
    expect(text.indexOf('Your default picks were used')).toBeLessThan(
      text.indexOf('View my results'),
    );
    expect(text).not.toMatch(/\b\d+\s+points?\b/i);
  });

  it('tells a reminder reader their default picks will be used', async () => {
    const html = await render(
      <PredictionReminderEmail
        {...shared}
        raceName="Azerbaijan Grand Prix"
        raceUrl="https://grandprixpicks.com/races/azerbaijan-2026?utm_medium=email"
        timeUntilLock="24 hours"
        round={17}
        countryCode="az"
        sessions={[]}
        defaultPicksLine={REMINDER_DEFAULT_PICKS_LINE}
        lockSession="Qualifying"
      />,
    );
    const text = readableHtml(html);
    expect(text).toContain(
      "Your default picks will be used for any session you don't pick.",
    );
    expect(text).toContain('Make my picks');
    expect(text).toContain('Qualifying picks for the');
  });

  it('renders the signup nudge with an unsubscribe link', async () => {
    const html = await render(
      <SignupNudgeEmail
        {...shared}
        raceName="Azerbaijan Grand Prix"
        raceUrl="https://grandprixpicks.com/races/azerbaijan-2026"
      />,
    );
    expect(html).toContain(`background-color:${emailColors.page}`);
    expect(html).toContain(shared.unsubscribeUrl);
  });
});

describe('default picks line', () => {
  it('names the sessions unless it was the whole weekend', () => {
    expect(
      defaultPicksUsedLine({ sessions: ['Qualifying'], wholeWeekend: false }),
    ).toBe('Your default picks were used for Qualifying.');
    expect(
      defaultPicksUsedLine({
        sessions: ['Sprint Qualifying', 'Sprint', 'Race'],
        wholeWeekend: false,
      }),
    ).toBe(
      'Your default picks were used for Sprint Qualifying, Sprint and Race.',
    );
    expect(
      defaultPicksUsedLine({
        sessions: ['Qualifying', 'Race'],
        wholeWeekend: true,
      }),
    ).toBe('Your default picks were used this weekend.');
  });

  it('says only the team-mates were filled when the Top 5 was the reader’s own', () => {
    expect(
      defaultPicksUsedLine({
        sessions: [],
        wholeWeekend: false,
        teammateSessions: ['Qualifying', 'Race'],
      }),
    ).toBe('We filled in your team-mate picks for Qualifying and Race.');
    expect(
      defaultPicksUsedLine({
        sessions: ['Qualifying'],
        wholeWeekend: false,
        teammateSessions: ['Race'],
      }),
    ).toBe(
      'Your default picks were used for Qualifying. We filled in your team-mate picks for Race.',
    );
  });
});

describe('formatTimeUntil', () => {
  it('rounds to whole units', () => {
    expect(formatTimeUntil(24 * 3600000)).toBe('24 hours');
    expect(formatTimeUntil(72 * 3600000)).toBe('3 days');
    expect(formatTimeUntil(90 * 60000)).toBe('2 hours');
    expect(formatTimeUntil(60000)).toBe('1 minute');
  });
});

describe('formatSessionSchedule', () => {
  const sessions = [
    { label: 'Race', startAt: Date.UTC(2026, 8, 27, 11, 0), isSprint: false },
  ];

  it('formats in the viewer timezone', () => {
    const [row] = formatSessionSchedule(sessions, 'Africa/Johannesburg');
    expect(row.date).toBe('Sun, 27 Sep');
    expect(row.time).toContain('13:00');
  });

  it('falls back to UTC rather than throwing on an unusable zone', () => {
    const [row] = formatSessionSchedule(sessions, 'Not/AZone');
    expect(row.time).toContain('11:00');
  });
});

describe('ordinal and last-played line', () => {
  it('handles the teens and the common suffixes', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 111].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '111th',
    ]);
  });
  it('drops the rank when the weekend was never ranked', () => {
    expect(
      lastPlayedLine({
        raceName: 'Italian Grand Prix',
        points: 0,
        position: null,
        totalPlayers: null,
      }),
    ).toBe('Last time out: Italian Grand Prix, 0 points.');
  });

  it('counts one point as one point', () => {
    expect(
      lastPlayedLine({
        raceName: 'Italian Grand Prix',
        points: 1,
        position: 9,
        totalPlayers: 9,
      }),
    ).toBe('Last time out: Italian Grand Prix, 1 point, 9th of 9.');
    expect(
      seasonRecapEmailCopy({
        season: 2026,
        points: 1,
        rank: null,
        players: 1,
        weekends: 1,
      }).intro,
    ).toMatch(/^You scored 1 point from 1 weekend\./);
  });

  it('names the session that locks, even when an earlier one is still open', () => {
    const sessions = [
      { label: 'Sprint', startAt: 100 },
      { label: 'Qualifying', startAt: 200 },
    ];
    expect(lockingSessionLabel({ lockAt: 200, sessions })).toBe('Qualifying');
    expect(lockingSessionLabel({ lockAt: 300, sessions })).toBeUndefined();
  });
});

describe('spoiler-free results copy', () => {
  it('keeps scores, rank and finishing positions out of the summary', () => {
    expect(summaryEmailCopy('Italian Grand Prix')).toEqual({
      subject: 'Your Italian Grand Prix results are ready',
      previewText: 'No spoilers in this email.',
      headline: 'Your Italian Grand Prix results are ready',
      intro:
        "No spoilers here. Open your results when you've watched the race.",
      primaryCtaLabel: 'View my results',
    });
  });

  it('keeps the winner, podium and weekend leader out of the recap', () => {
    expect(recapEmailCopy('Madrid Grand Prix')).toEqual({
      subject: 'Madrid Grand Prix results are in',
      previewText: 'See who scored the most points this weekend.',
      headline: 'Madrid Grand Prix results are in',
      intro: 'See who scored the most points this weekend.',
      primaryCtaLabel: 'See weekend standings',
    });
  });
});

describe('next-race line', () => {
  it('states the next lock in the reader timezone', () => {
    expect(
      nextRaceLine(
        { name: 'Azerbaijan Grand Prix', lockAt: Date.UTC(2026, 8, 25, 12) },
        'Asia/Tokyo',
      ),
    ).toBe('Next: Azerbaijan Grand Prix. Picks lock Fri, 25 Sep, 21:00 GMT+9.');
    expect(nextRaceLine(null, undefined)).toBeUndefined();
  });
});
