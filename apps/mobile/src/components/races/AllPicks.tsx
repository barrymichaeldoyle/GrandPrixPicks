import { helmetShapes, playerStripe } from '@grandprixpicks/shared/gridArt';
import { playerPaint } from '@grandprixpicks/shared/playerPaint';
import type { SessionType } from '@grandprixpicks/shared/sessions';
// Manual memo on purpose: mobile has no React Compiler.
// oxlint-disable-next-line no-restricted-imports
import { memo, useState } from 'react';
import type { FunctionReturnType } from 'convex/server';
import { View } from 'react-native';
import Svg, { G } from 'react-native-svg';

import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useArtScale } from '../../lib/useLayoutClass';
import { Text } from '../../tw';
import { CodePlate } from '../night/CodePlate';
import type { NightPlayer } from '../night/Helmet';
import { ShapeNode } from '../night/SvgShapes';
import { SectionHead } from './YourPicks';

type Consensus = NonNullable<
  FunctionReturnType<typeof api.consensus.getSessionConsensus>
>;

/** Stacks drawn. Past the most picked eight a stack is one or two helmets. */
const STACKS = 8;
/** One helmet per player up to here; after it a helmet is a share of them. */
const MAX_HELMETS = 20;
/** Taller than this and the helmets sit closer together instead. */
const TALL_STACK = 11;

const WIDTH = 37;
const HEIGHT = 34;
const STEP = 20;

const CROWD = [
  helmetShapes({ fill: '#a59b78' }),
  helmetShapes({ fill: '#8a815f' }),
];

const WEEKEND_ORDER = ['sprint_quali', 'sprint', 'quali', 'race'] as const;

/**
 * What everyone picked once a session has locked: a helmet for each player on
 * every driver they chose, the viewer's own at the front. Matches web's
 * `SessionConsensus`. The backend answers nothing before the lock or with too
 * few players to hide among, so this cannot become an answer sheet.
 */
export function AllPicks({
  raceId,
  raceSlug,
  viewer,
}: {
  raceId: ConvexId<'races'>;
  raceSlug: string;
  viewer: NightPlayer | null;
}) {
  const weekend = useQuery(api.consensus.getWeekendConsensusForRaceSlug, {
    raceSlug,
  });
  const sessions = WEEKEND_ORDER.filter((type) => weekend?.[type]);
  const [chosen, setChosen] = useState<SessionType | null>(null);
  const session = chosen ?? sessions.at(-1);
  const result = useQuery(
    api.results.getResultForRace,
    session ? { raceId, sessionType: session } : 'skip',
  );
  const myCodes = useQuery(
    api.predictions.myWeekendPickCodes,
    viewer && session ? { raceId } : 'skip',
  );
  const consensus = session ? weekend?.[session] : undefined;
  if (!session || !consensus) {
    return null;
  }
  const positions = new Map(
    result?.enrichedClassification.map((entry) => [entry.code, entry.position]),
  );
  return (
    <View style={{ gap: 14 }}>
      <SectionHead
        onSession={setChosen}
        session={session}
        sessions={sessions}
        title="All picks"
      />
      <Stacks
        consensus={consensus}
        mine={myCodes?.[session] ?? []}
        positions={positions}
        viewer={viewer}
      />
    </View>
  );
}

const Stacks = memo(function Stacks({
  consensus,
  positions,
  mine,
  viewer,
}: {
  consensus: Consensus;
  positions: ReadonlyMap<string, number>;
  mine: readonly (string | null)[];
  viewer: NightPlayer | null;
}) {
  const scale = useArtScale();
  // Finishing order once there is one; until then the order they were picked.
  const shown = [...consensus.drivers]
    .sort((a, b) => b.picks - a.picks)
    .slice(0, STACKS)
    .sort(
      (a, b) =>
        (positions.get(a.code) ?? 99) - (positions.get(b.code) ?? 99) ||
        b.picks - a.picks,
    );
  const share = Math.min(1, MAX_HELMETS / Math.max(1, consensus.entrants));
  const counts = shown.map((driver) =>
    Math.max(driver.picks > 0 ? 1 : 0, Math.round(driver.picks * share)),
  );
  const step = STEP * Math.min(1, TALL_STACK / Math.max(1, ...counts));
  const paint = viewer ? playerPaint(viewer.userId, viewer) : null;
  const myHelmet = paint
    ? helmetShapes({
        accessory: viewer?.accessory,
        fill: paint.helmet,
        mood: 'happy',
        stripe: playerStripe(paint.car, paint.helmet),
      })
    : null;

  return (
    <View
      style={{
        alignItems: 'flex-end',
        flexDirection: 'row',
        gap: 4,
        justifyContent: 'center',
      }}
    >
      {shown.map((driver, column) => {
        const count = counts[column]!;
        const position = positions.get(driver.code);
        const isMine = myHelmet !== null && mine.includes(driver.code);
        const height = HEIGHT + Math.max(0, count - 1) * step;
        return (
          <View
            accessibilityLabel={`${driver.displayName}, picked by ${driver.picks} of ${consensus.entrants}${position ? `, finished P${position}` : ''}${isMine ? ', you picked them' : ''}`}
            accessible
            key={driver.code}
            style={{
              alignItems: 'center',
              flex: 1,
              maxWidth: 62 * scale,
              minWidth: 0,
            }}
          >
            <Text
              className="text-foreground text-[19px] font-black"
              maxFontSizeMultiplier={1.15}
            >
              {driver.picks}
            </Text>
            {/* One drawing per stack: eight pictures, not eighty. */}
            <Svg
              height={height * scale}
              viewBox={`0 0 ${WIDTH} ${height}`}
              width={WIDTH * scale}
            >
              {Array.from({ length: count }, (_, index) => {
                const front = index === count - 1;
                const shapes =
                  front && isMine
                    ? myHelmet
                    : CROWD[(count - 1 - index) % CROWD.length]!;
                return (
                  <G
                    key={index}
                    transform={`translate(0 ${index * step}) scale(${WIDTH / 100})`}
                  >
                    {shapes.map((shape, at) => (
                      <ShapeNode key={at} shape={shape} shut={false} />
                    ))}
                  </G>
                );
              })}
            </Svg>
            <CodePlate
              code={driver.code}
              size={scale > 1.2 ? 'md' : 'sm'}
              style={{
                alignSelf: 'stretch',
                marginTop: -5,
                minWidth: 0,
                paddingHorizontal: 0,
              }}
              team={driver.team}
            />
            <Text
              className="text-foreground pt-1 text-[15px] font-black"
              maxFontSizeMultiplier={1.15}
            >
              {position ? `P${position}` : ' '}
            </Text>
          </View>
        );
      })}
    </View>
  );
});
