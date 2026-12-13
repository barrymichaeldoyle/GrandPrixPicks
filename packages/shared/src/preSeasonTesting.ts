import { formatPracticeLap } from './practice';

/**
 * The words over the season opener's testing table, shared so web and mobile
 * say the same thing. The input is `preSeasonTesting.getForRaceSlug`.
 */
export type PreSeasonTestingSummary = {
  daysRun: number;
  daysScheduled: number;
  drivers: ReadonlyArray<{
    displayName: string;
    bestLapSeconds: number | null;
    bestLapOn: number | null;
  }>;
  teams: ReadonlyArray<{ team: string; laps: number }>;
};

function formatDay(at: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(at);
}

function formatLaps(laps: number): string {
  return laps.toLocaleString('en-GB');
}

/**
 * Who set the fastest lap and which teams ran the most and fewest laps, then
 * why the times are a rough guide. Present tense while days remain.
 */
export function preSeasonTestingSentences(
  summary: PreSeasonTestingSummary,
): string[] {
  const ongoing = summary.daysRun < summary.daysScheduled;
  const sentences: string[] = [];

  const fastest = summary.drivers[0];
  if (fastest?.bestLapSeconds != null && fastest.bestLapOn != null) {
    const lap = `${formatPracticeLap(fastest.bestLapSeconds)} on ${formatDay(fastest.bestLapOn)}`;
    sentences.push(
      ongoing
        ? `After ${summary.daysRun} of ${summary.daysScheduled} days, ${fastest.displayName} has the fastest lap, ${lap}.`
        : `${fastest.displayName} set the fastest lap of testing, ${lap}.`,
    );
  }

  const most = summary.teams[0];
  const fewest = summary.teams.at(-1);
  if (most && fewest && most.team !== fewest.team) {
    sentences.push(
      `${most.team} ${ongoing ? 'has run' : 'ran'} the most laps, ${formatLaps(most.laps)}, and ${fewest.team} the fewest, ${formatLaps(fewest.laps)}.`,
    );
  }

  sentences.push(
    "Teams choose their own fuel loads and tyres in testing and don't publish them, so lap times are only a rough guide to pace.",
  );
  return sentences;
}
