import type { CSSProperties } from 'react';
import { useId, useState } from 'react';

import { CodePlate } from '@/components/night/CodePlate';
import { Helmet } from '@/components/night/Helmet';
import type { NightPlayer } from '@/components/night/player';
import { PlayerHelmet } from '@/components/night/PlayerHelmet';
import { TabSwitch } from '@/components/TabSwitch';
import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS, SESSION_LABELS_SHORT } from '@/lib/sessions';

export type SessionConsensusData = {
  entrants: number;
  lockAt: number;
  sampled: boolean;
  drivers: {
    driverId: string;
    code: string;
    displayName: string;
    team: string | null;
    number: number | null;
    nationality: string | null;
    slots: number[];
    picks: number;
    pickRate: number;
    consensusPosition: number;
  }[];
};

type ConsensusSession = {
  session: SessionType;
  consensus: SessionConsensusData;
  /** Published finishing order, when there is one. */
  classification?: {
    driverId: string;
    code: string;
    displayName: string;
    team: string | null;
  }[];
};

/** The viewer's own picks, so their helmet can stand on the drivers they chose. */
export type ConsensusViewer = {
  player: NightPlayer;
  picksBySession: Partial<Record<SessionType, readonly string[]>>;
};

/** Stacks drawn. Past the most picked eight a stack is one or two helmets. */
const STACKS = 8;
/** One helmet per player up to here; after it a helmet is a share of them. */
const MAX_HELMETS = 20;
/** Taller than this and the helmets sit closer together instead. */
const TALL_STACK = 11;

type PickedDriver = {
  code: string;
  displayName: string;
  team: string | null;
  picks: number;
  /** How many put them first. */
  firsts: number;
  position: number | null;
};

/**
 * Everyone who was picked, plus the winner even when nobody saw them coming:
 * at Monza the pole-sitter was in no entry at all.
 */
function pickedDrivers({
  consensus,
  classification,
}: Pick<ConsensusSession, 'consensus' | 'classification'>): PickedDriver[] {
  const positions = new Map(
    classification?.map((driver, index) => [driver.driverId, index + 1]),
  );
  const drivers = consensus.drivers.map((driver) => ({
    code: driver.code,
    displayName: driver.displayName,
    team: driver.team,
    picks: driver.picks,
    firsts: driver.slots[0] ?? 0,
    position: positions.get(driver.driverId) ?? null,
  }));
  const winner = classification?.[0];
  if (winner && !drivers.some((driver) => driver.position === 1)) {
    drivers.push({ ...winner, picks: 0, firsts: 0, position: 1 });
  }
  return drivers.sort((a, b) => b.picks - a.picks || b.firsts - a.firsts);
}

function PickStacks({
  session,
  consensus,
  classification,
  viewer,
}: ConsensusSession & { viewer?: ConsensusViewer }) {
  const drivers = pickedDrivers({ consensus, classification });
  const winner = drivers.find((driver) => driver.position === 1);
  const shown = drivers.slice(0, STACKS);
  if (winner && !shown.includes(winner)) {
    shown[shown.length - 1] = winner;
  }
  // Finishing order once there is one; until then the order they were picked.
  shown.sort((a, b) => (a.position ?? 99) - (b.position ?? 99));

  const mine = new Set(viewer?.picksBySession[session]);
  const share = Math.min(1, MAX_HELMETS / Math.max(1, consensus.entrants));
  function helmets(driver: PickedDriver) {
    const count = Math.round(driver.picks * share);
    return Math.max(count, driver.picks > 0 ? 1 : 0);
  }
  const tallest = Math.max(1, ...shown.map(helmets));

  return (
    <>
      <p className="text-sm text-text-muted">
        {/* `sampled`: the query hit its read cap, so the count is a floor. */}
        {consensus.sampled ? 'First ' : ''}
        {consensus.entrants} players
      </p>
      <ol
        aria-hidden
        className="mx-auto mt-4 flex max-w-[62.5rem] items-end justify-center gap-1 [--hw:min(2.4375rem,10vw)] [--step-base:1.3125rem] md:gap-3.5 md:[--hw:3.875rem] md:[--step-base:2.0625rem]"
        style={
          {
            '--step': `calc(var(--step-base) * ${Math.min(1, TALL_STACK / tallest)})`,
          } as CSSProperties
        }
      >
        {shown.map((driver) => {
          const count = helmets(driver);
          const isMine = viewer !== undefined && mine.has(driver.code);
          return (
            <li
              key={driver.code}
              className="flex min-w-0 flex-1 flex-col items-center"
            >
              <span className="mb-1 text-xl leading-none font-black tabular-nums md:text-[2rem]">
                {driver.picks}
              </span>
              <span className="flex flex-col items-center pt-[calc(var(--hw)*0.92-var(--step))]">
                {Array.from({ length: count }, (_, index) => (
                  <span
                    // Identical helmets in a fixed stack.
                    // oxlint-disable-next-line react/no-array-index-key
                    key={index}
                    className="relative mt-[calc(var(--step)-var(--hw)*0.92)] block h-[calc(var(--hw)*0.92)] w-(--hw)"
                  >
                    {isMine && index === count - 1 ? (
                      <PlayerHelmet player={viewer.player} mood="happy" />
                    ) : (
                      <Helmet
                        fill={index % 2 === count % 2 ? '#a59b78' : '#8a815f'}
                        blink={false}
                      />
                    )}
                  </span>
                ))}
              </span>
              <CodePlate
                code={driver.code}
                team={driver.team}
                className="relative -mt-1.5 w-full min-w-0! px-0! text-base! tracking-tight max-[23.75rem]:text-sm! md:pt-2.5 md:pb-3 md:text-2xl!"
              />
              {driver.position === null ? null : (
                <span className="mt-2 text-base leading-none font-black md:text-xl">
                  P{driver.position}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {/* The same facts in words, for everyone picked. */}
      <ul className="sr-only">
        {drivers.map((driver) => (
          <li key={driver.code}>
            {driver.displayName}: picked by {driver.picks} of{' '}
            {consensus.entrants}, {driver.firsts} for P1.
            {driver.position === null ? '' : ` Finished P${driver.position}.`}
            {mine.has(driver.code) ? ' You picked them.' : ''}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * What everyone picked, once a session has locked: a helmet for each player on
 * every driver they chose. Only this site has it, so every session is in the
 * server HTML whichever one is showing.
 *
 * The backend returns nothing before the lock, or with too few players to hide
 * among (`consensus.ts`), so this cannot become an answer sheet.
 */
export function SessionConsensusSections({
  sessions,
  viewer,
}: {
  sessions: ConsensusSession[];
  viewer?: ConsensusViewer;
}) {
  const latest = sessions.at(-1)?.session;
  const [chosen, setChosen] = useState<SessionType | null>(null);
  const baseId = `all-picks-${useId().replaceAll(':', '')}`;
  if (!latest) {
    return null;
  }
  const selected = chosen ?? latest;
  const single = sessions.length === 1;

  return (
    <section aria-labelledby={`${baseId}-heading`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id={`${baseId}-heading`}
          className="night-title text-[2rem] whitespace-nowrap md:text-5xl"
        >
          All picks
        </h2>
        {single ? (
          <span className="text-lg font-black">{SESSION_LABELS[latest]}</span>
        ) : (
          <TabSwitch
            value={selected}
            onChange={setChosen}
            options={sessions.map(({ session }) => ({
              value: session,
              label:
                sessions.length > 2
                  ? SESSION_LABELS_SHORT[session]
                  : SESSION_LABELS[session],
            }))}
            ariaLabel="All picks by session"
            id={baseId}
            panelId={`${baseId}-panel`}
          />
        )}
      </div>
      <div
        id={`${baseId}-panel`}
        role={single ? undefined : 'tabpanel'}
        aria-labelledby={single ? undefined : `${baseId}-${selected}`}
      >
        {sessions.map((entry) => (
          <div key={entry.session} hidden={entry.session !== selected}>
            <h3 className="sr-only">{SESSION_LABELS[entry.session]}</h3>
            <PickStacks {...entry} viewer={viewer} />
          </div>
        ))}
      </div>
    </section>
  );
}
