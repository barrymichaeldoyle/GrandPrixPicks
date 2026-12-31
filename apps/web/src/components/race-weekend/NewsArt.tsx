import {
  newsSubject,
  teamShortName,
  type NewsSubject,
} from '@grandprixpicks/shared/newsSubject';

import { DriverHelmet } from '@/components/night/DriverHelmet';
import { plateStyle } from '@/components/night/plateStyle';
import { TeamCar } from '@/components/night/TeamCar';
import { TEAM_COLORS } from '@/lib/teamColors';

export type NewsDriver = {
  code: string;
  displayName: string;
  team?: string | null;
};

const TEAMS = Object.keys(TEAM_COLORS);

/** The name a headline uses: "Carlos Sainz Jr." is Sainz. */
function lastName(displayName: string): string {
  return (
    displayName
      .replace(/[\s,]+(?:Jr|Sr)\.?$/i, '')
      .trim()
      .split(/\s+/)
      .at(-1) ?? displayName
  );
}

export function subjectOf(
  headline: string,
  drivers: readonly NewsDriver[],
): NewsSubject {
  return newsSubject(
    headline,
    drivers.map(({ code, displayName }) => ({
      code,
      lastName: lastName(displayName),
    })),
    TEAMS,
  );
}

const TILE =
  'relative block size-[5.375rem] shrink-0 overflow-hidden rounded-[1.25rem] border-4 border-ink md:size-26 md:rounded-3xl';
const STRIP =
  'absolute inset-x-0 bottom-0 bg-ink text-center leading-none font-black tracking-tight text-[rgb(var(--text-rgb))]';

/**
 * The picture beside a headline, drawn from who the headline is about: helmets
 * for drivers, an empty car for a team, a tyre or a sun for anything else. The
 * headline already says it, so none of it is announced.
 */
export function NewsArt({
  headline,
  drivers,
}: {
  headline: string;
  drivers: readonly NewsDriver[];
}) {
  const subject = subjectOf(headline, drivers);
  if (subject.kind === 'drivers') {
    const shown = subject.codes.flatMap(
      (code) => drivers.find((driver) => driver.code === code) ?? [],
    );
    const pair = shown.length > 1;
    const oneTeam = new Set(shown.map((driver) => driver.team)).size === 1;
    return (
      <span
        aria-hidden
        className={`${TILE} ${oneTeam ? 'bg-(--plate-fill)' : 'bg-row-hover'}`}
        style={oneTeam ? plateStyle(shown[0]?.team) : undefined}
      >
        <span
          className={`flex h-full justify-center gap-0.5 ${pair ? 'pt-3 md:pt-4' : 'pt-1 md:pt-1.5'}`}
        >
          {shown.map((driver) => (
            <span
              key={driver.code}
              className={pair ? 'w-9 md:w-11' : 'w-13 md:w-16'}
            >
              <DriverHelmet
                code={driver.code}
                team={driver.team}
                blink={false}
              />
            </span>
          ))}
        </span>
        <span
          className={`${STRIP} py-1 ${pair ? 'text-[0.9375rem]' : 'text-lg'}`}
        >
          {shown.map((driver) => driver.code).join(' ')}
        </span>
      </span>
    );
  }
  if (subject.kind === 'teams') {
    const pair = subject.teams.length > 1;
    return (
      <span aria-hidden className={`${TILE} bg-row-hover`}>
        <span
          className={`flex flex-col items-center ${pair ? 'h-full justify-center' : 'pt-3 md:pt-4'}`}
        >
          {subject.teams.map((team) => (
            <span key={team} className={pair ? 'w-15 md:w-18' : 'w-17 md:w-21'}>
              <TeamCar team={team} />
            </span>
          ))}
        </span>
        {pair ? null : (
          <span className={`${STRIP} pt-1 pb-1.5 text-sm md:text-base`}>
            {teamShortName(subject.teams[0])}
          </span>
        )}
      </span>
    );
  }
  const weather = /\b(?:forecast|rain|weather|storms?)\b/i.test(headline);
  return (
    <span
      aria-hidden
      className={`${TILE} grid place-items-center ${weather ? 'bg-[#e8763a]' : 'bg-[#6d6749]'}`}
    >
      <span className="w-15 md:w-18">{weather ? <Sun /> : <Tyre />}</span>
    </span>
  );
}

function Tyre() {
  return (
    <svg viewBox="0 0 100 100" className="block w-full">
      <circle
        cx="50"
        cy="50"
        r="43"
        fill="#211f17"
        stroke="var(--ink)"
        strokeWidth="6"
      />
      <circle
        cx="50"
        cy="50"
        r="33"
        fill="none"
        stroke="#ff4a4a"
        strokeWidth="6"
      />
      <circle cx="50" cy="50" r="23" fill="#fff6dc" />
      <Face y={47} />
    </svg>
  );
}

function Sun() {
  return (
    <svg viewBox="0 0 100 100" className="block w-full">
      <g stroke="var(--ink)" strokeWidth="6" strokeLinecap="round">
        <path d="M50 6v12M50 82v12M6 50h12M82 50h12M19 19l8 8M73 73l8 8M81 19l-8 8M27 73l-8 8" />
        <circle cx="50" cy="50" r="25" fill="#ffc53d" />
      </g>
      <Face y={47} />
    </svg>
  );
}

/** Calm on every story: a picture never says how to feel about the news. */
function Face({ y }: { y: number }) {
  return (
    <>
      <circle cx="42" cy={y} r="4.5" fill="var(--ink)" />
      <circle cx="58" cy={y} r="4.5" fill="var(--ink)" />
      <path
        d={`M43 ${y + 12}q7 6 14 0`}
        fill="none"
        stroke="var(--ink)"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  );
}
