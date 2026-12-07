import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';
import { getNamedCornersForRace } from '@grandprixpicks/shared/raceContent';
import { Linking } from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';

const SECTOR_COLOURS = [
  colors.trackSector1,
  colors.trackSector2,
  colors.trackSector3,
] as const;

/** In the lap's own units: the lap is 1000 wide. Matches web. */
const TRACK = 26;
const SECTOR = 9;
const BADGE = 21;
const PAD = 80;

/**
 * The circuit map under the race header, as web's `CircuitLapMap` draws it
 * beside the race name: the track with its sectors in colour, numbered
 * corners, the start/finish line and flag, and a legend of the corners the
 * circuit piece names. Held small so the rest of the weekend stays near the
 * top. Null for a circuit with no lap in `circuitLaps.ts`.
 */
export function CircuitLapMap({ raceSlug }: { raceSlug: string }) {
  const circuit = getCircuitForRace(raceSlug);
  const lap = getCircuitLap(circuit?.slug);
  if (!circuit || !lap) {
    return null;
  }
  const corners = getNamedCornersForRace(raceSlug);
  const { start, flag } = lap;

  return (
    <View className="items-center gap-2">
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${circuit.name} lap map${
          lap.corners.length > 0
            ? `. Turns are numbered 1 to ${lap.corners.length}`
            : ''
        }, with ${lap.sectors ? 'the three sectors and ' : ''}the start/finish line.`}
        className="w-full max-w-[240px]"
        style={{
          aspectRatio: (lap.width + 2 * PAD) / (lap.height + 2 * PAD),
        }}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`${-PAD} ${-PAD} ${lap.width + 2 * PAD} ${lap.height + 2 * PAD}`}
        >
          <Path
            d={lap.d}
            fill="none"
            stroke={colors.borderStrong}
            strokeWidth={TRACK}
            strokeLinejoin="round"
          />
          {(lap.sectors ?? [lap.d]).map((d, i) => (
            <Path
              key={SECTOR_COLOURS[i]}
              d={d}
              fill="none"
              stroke={lap.sectors ? SECTOR_COLOURS[i] : colors.textMuted}
              strokeWidth={SECTOR}
              strokeLinejoin="round"
            />
          ))}
          <G
            transform={`translate(${start.x} ${start.y}) rotate(${start.angle})`}
          >
            <Line
              x1={0}
              y1={-TRACK / 2 - 4}
              x2={0}
              y2={TRACK / 2 + 4}
              stroke={colors.text}
              strokeWidth={6}
            />
          </G>
          <G
            transform={`translate(${flag.x} ${flag.y}) rotate(${start.angle})`}
          >
            <Rect x={-16} y={-8} width={32} height={16} fill={colors.text} />
            {[
              [-8, -8],
              [8, -8],
              [-16, 0],
              [0, 0],
            ].map(([x, y]) => (
              <Rect
                key={`${x},${y}`}
                x={x}
                y={y}
                width={8}
                height={8}
                fill={colors.page}
              />
            ))}
            <Path
              d="M38 -8L46 0L38 8M50 -8L58 0L50 8M62 -8L70 0L62 8"
              fill="none"
              stroke={colors.text}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </G>
          {lap.corners.map((c) => (
            <G key={c.n}>
              <Circle cx={c.x} cy={c.y} r={BADGE} fill={colors.text} />
              <SvgText
                x={c.x}
                y={c.y + 8}
                textAnchor="middle"
                fontSize={22}
                fontWeight="800"
                fill={colors.page}
              >
                {c.n.padStart(2, '0')}
              </SvgText>
            </G>
          ))}
        </Svg>
      </View>
      {corners.length > 0 ? (
        <View className="flex-row flex-wrap justify-center gap-x-4 gap-y-1">
          {corners.map(([turn, name]) => (
            <Text key={name} className="text-muted text-xs">
              <Text className="text-foreground text-xs">{turn}</Text> {name}
            </Text>
          ))}
        </View>
      ) : null}
      <Text
        className="text-muted text-[11px]"
        onPress={() =>
          void Linking.openURL('https://www.openstreetmap.org/copyright')
        }
      >
        Outline © OpenStreetMap contributors
      </Text>
    </View>
  );
}
