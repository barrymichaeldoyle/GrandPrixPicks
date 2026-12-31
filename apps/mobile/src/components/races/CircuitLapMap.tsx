import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';
import { getNamedCornersForRace } from '@grandprixpicks/shared/raceContent';
import { Linking } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import { useArtScale } from '../../lib/useLayoutClass';
import { colors } from '../../theme/tokens';
import { useTypography } from '../../theme/typography';
import { Text, View } from '../../tw';

/** In the lap's own units: the lap is 1000 wide. Matches web. */
const PAD_X = 70;
const PAD_Y = 80;
const START = '1';

/**
 * The circuit in the night grid's own line: ink, yellow, road, with the start
 * line, the first corner, and the corners the circuit piece names. Null for a
 * circuit with no lap in `circuitLaps.ts`. Matches web's `CircuitDrawing`.
 */
export function CircuitLapMap({ raceSlug }: { raceSlug: string }) {
  const { headlineFontFamily } = useTypography();
  const scale = useArtScale();
  const circuit = getCircuitForRace(raceSlug);
  const lap = getCircuitLap(circuit?.slug);
  if (!circuit || !lap) {
    return null;
  }
  const named = getNamedCornersForRace(raceSlug);
  const marked = new Set([START, ...named.map(([turn]) => turn)]);
  const { start } = lap;

  return (
    <View className="items-center gap-2">
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${circuit.name} lap map`}
        className="w-full"
        style={{
          maxWidth: 330 * scale,
          aspectRatio: (lap.width + 2 * PAD_X) / (lap.height + 2 * PAD_Y),
        }}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`${-PAD_X} ${-PAD_Y} ${lap.width + 2 * PAD_X} ${lap.height + 2 * PAD_Y}`}
        >
          {(
            [
              [colors.ink, 62],
              [colors.accent, 44],
              [colors.rowHover, 28],
            ] as const
          ).map(([stroke, width]) => (
            <Path
              d={lap.d}
              fill="none"
              key={width}
              stroke={stroke}
              strokeLinejoin="round"
              strokeWidth={width}
            />
          ))}
          <Path
            d="M0 -26V26"
            stroke={colors.text}
            strokeWidth={12}
            transform={`translate(${start.x} ${start.y}) rotate(${start.angle})`}
          />
          {lap.corners
            .filter((corner) => marked.has(corner.n))
            .map((corner) => (
              <G key={corner.n}>
                <Circle
                  cx={corner.x}
                  cy={corner.y}
                  fill={colors.text}
                  r={42}
                  stroke={colors.ink}
                  strokeWidth={10}
                />
                <SvgText
                  fill={colors.ink}
                  fontFamily={headlineFontFamily}
                  fontSize={corner.n.length > 1 ? 40 : 48}
                  fontWeight={headlineFontFamily ? undefined : '900'}
                  textAnchor="middle"
                  x={corner.x}
                  y={corner.y + 16}
                >
                  {corner.n}
                </SvgText>
              </G>
            ))}
        </Svg>
      </View>
      {named.length > 0 ? (
        <View className="flex-row flex-wrap justify-center gap-x-4 gap-y-1">
          {named.map(([turn, name]) => (
            <Text className="text-foreground text-[15px] font-bold" key={name}>
              <Text className="font-black text-accent">{turn}</Text> {name}
            </Text>
          ))}
        </View>
      ) : null}
      <Text
        accessibilityRole="link"
        className="text-foreground text-[12px]"
        onPress={() =>
          void Linking.openURL('https://www.openstreetmap.org/copyright')
        }
      >
        © OpenStreetMap contributors
      </Text>
    </View>
  );
}
