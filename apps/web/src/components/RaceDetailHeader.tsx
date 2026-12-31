import type { Doc } from '@convex-generated/dataModel';
import type { ReactNode } from 'react';

import { Podium } from '@/components/night/Podium';
import { PodiumSlot } from '@/components/night/PodiumSlot';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { weekendDates } from '@/lib/weekendDates';

import { RaceFlag } from './RaceFlag';

export type PodiumDriver = {
  code: string;
  displayName: string;
  team: string | null;
  nationality?: string | null;
};

interface RaceDetailHeaderProps {
  race: Doc<'races'>;
  trackTimeZone: string;
  /** Public scoring progress, once any session has a result. */
  scored?: { count: number; total: number };
  /** One line on where the weekend is: "Qualifying in 2d 4h". */
  statusLine?: string | null;
  /** The page's one yellow button, while picks are open. */
  entry?: ReactNode;
  /** The circuit, until there is a podium to show instead. */
  picture?: ReactNode;
  /** The race's first three, once it has a result. */
  podium?: readonly PodiumDriver[];
}

/** Rubik Black's widest letters, as a share of the font size. */
const LETTER_WIDTH = 0.64;

export function RaceDetailHeader({
  race,
  trackTimeZone,
  scored,
  statusLine,
  entry,
  picture,
  podium,
}: RaceDetailHeaderProps) {
  const countryCode = getCountryCodeForRace(race);
  const [, place, suffix] = /^(.*?)( Grand Prix)?$/.exec(race.name) ?? [];
  const name = place || race.name;
  // The longest word has to fit its column: the title is as big as it can be
  // without breaking "Azerbaijan" in half.
  const longestWord = Math.max(
    ...name.split(/[\s-]+/).map((word) => word.length),
  );
  const hasPodium = podium !== undefined && podium.length === 3;

  return (
    <header
      className={`grid items-center gap-x-10 gap-y-6 ${
        hasPodium || picture
          ? 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]'
          : ''
      }`}
    >
      <div className="@container min-w-0">
        <h1
          className="night-title"
          style={{
            fontSize: `clamp(2rem, ${100 / (Math.max(longestWord, 6) * LETTER_WIDTH)}cqw, clamp(3.625rem, 9vw, 6.5rem))`,
          }}
        >
          {name}
          {suffix ? (
            <span className="block pt-1 text-[0.42em] [word-spacing:0.12em]">
              {suffix}
            </span>
          ) : null}
        </h1>
        <p className="mt-3 flex items-center gap-2.5 text-xl font-bold md:mt-4 md:text-[1.625rem]">
          {countryCode ? (
            <RaceFlag
              countryCode={countryCode}
              size="sm"
              className="h-auto! w-9! border-[3px]"
            />
          ) : null}
          {weekendDates(race, trackTimeZone, { year: true })}
        </p>
        {statusLine ? (
          // The countdown is computed from the render time, so the server's
          // minute and the browser's can differ by one.
          <p
            className="mt-2 text-lg font-bold text-text-soft"
            suppressHydrationWarning
          >
            {statusLine}
          </p>
        ) : null}
        {scored ? (
          // On the session rows for everyone else.
          <p data-testid="race-results-summary" className="sr-only">
            {scored.count < scored.total
              ? `${scored.count} of ${scored.total} sessions scored`
              : 'All sessions scored'}
          </p>
        ) : null}
        {entry ? <div className="mt-5">{entry}</div> : null}
      </div>
      {hasPodium ? (
        <div className="pt-6 md:pt-4">
          <Podium layout="podium">
            {podium.map((driver, index) => (
              <div key={driver.code}>
                <PodiumSlot
                  position={index + 1}
                  driver={driver}
                  mood={index === 0 ? 'happy' : 'ok'}
                  motion={index === 0 ? 'hit' : undefined}
                />
                <span className="sr-only">{driver.displayName}</span>
              </div>
            ))}
          </Podium>
        </div>
      ) : picture ? (
        <div className="mx-auto w-full max-w-[22rem] md:max-w-none">
          {picture}
        </div>
      ) : null}
    </header>
  );
}
