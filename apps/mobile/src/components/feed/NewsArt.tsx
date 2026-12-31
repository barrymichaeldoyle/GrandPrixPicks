import { newsSubject, teamShortName } from '@grandprixpicks/shared/newsSubject';
import { outline, teams } from '@grandprixpicks/shared/tokens';
import type { ReactNode } from 'react';
// Manual memo on purpose: mobile has no React Compiler.
// oxlint-disable-next-line no-restricted-imports
import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { getTeamFill } from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { Text } from '../../tw';
import { TeamCar } from '../night/Car';
import { DriverHelmet } from '../night/Helmet';

type NewsDriver = {
  code: string;
  displayName: string;
  familyName?: string;
  team?: string | null;
};

const TEAMS = Object.keys(teams);
const SIZE = 78;

/** The name a headline uses: "Carlos Sainz Jr." is Sainz. */
function lastName(driver: NewsDriver): string {
  return (
    driver.familyName ??
    driver.displayName
      .replace(/[\s,]+(?:Jr|Sr)\.?$/i, '')
      .trim()
      .split(/\s+/)
      .at(-1) ??
    driver.displayName
  );
}

/**
 * The picture beside a headline, drawn from who the headline is about: helmets
 * for drivers, an empty car for a team, a tyre or a sun for anything else.
 * Decoration: the headline already says it. Matches web's `NewsArt`.
 */
export const NewsArt = memo(function NewsArt({
  headline,
}: {
  headline: string;
}) {
  const roster = useQuery(api.drivers.listDrivers, {
    includeNotRacing: true,
  }) as readonly NewsDriver[] | undefined;
  // An empty tile until the grid is here, not a tyre that turns into someone.
  if (!roster) {
    return <Tile fill={colors.rowHover} />;
  }
  const subject = newsSubject(
    headline,
    roster.map((driver) => ({
      code: driver.code,
      lastName: lastName(driver),
    })),
    TEAMS,
  );

  if (subject.kind === 'drivers') {
    const shown = subject.codes.flatMap(
      (code) => roster.find((driver) => driver.code === code) ?? [],
    );
    const pair = shown.length > 1;
    const oneTeam = new Set(shown.map((driver) => driver.team)).size === 1;
    return (
      <Tile
        fill={oneTeam ? getTeamFill(shown[0]?.team).fill : colors.rowHover}
        strip={shown.map((driver) => driver.code).join(' ')}
        stripSize={pair ? 13 : 16}
      >
        <View
          style={{ flexDirection: 'row', gap: 1, paddingTop: pair ? 12 : 3 }}
        >
          {shown.map((driver) => (
            <DriverHelmet
              code={driver.code}
              key={driver.code}
              size={pair ? 33 : 47}
              team={driver.team}
            />
          ))}
        </View>
      </Tile>
    );
  }

  if (subject.kind === 'teams') {
    const pair = subject.teams.length > 1;
    return (
      <Tile
        fill={colors.rowHover}
        strip={pair ? undefined : teamShortName(subject.teams[0]!)}
        stripSize={12}
      >
        <View style={{ paddingTop: pair ? 5 : 12 }}>
          {subject.teams.map((team) => (
            <TeamCar key={team} size={pair ? 56 : 62} team={team} />
          ))}
        </View>
      </Tile>
    );
  }

  const weather = /\b(?:forecast|rain|weather|storms?)\b/i.test(headline);
  return (
    <Tile centred fill={weather ? '#e8763a' : '#6d6749'}>
      <Svg height={54} viewBox="0 0 100 100" width={54}>
        {weather ? <Sun /> : <Tyre />}
      </Svg>
    </Tile>
  );
});

function Tile({
  fill,
  strip,
  stripSize,
  centred = false,
  children,
}: {
  fill: string;
  strip?: string;
  stripSize?: number;
  centred?: boolean;
  children?: ReactNode;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        alignItems: 'center',
        backgroundColor: fill,
        borderColor: colors.ink,
        borderRadius: 18,
        borderWidth: outline.base,
        height: SIZE,
        justifyContent: centred ? 'center' : 'flex-start',
        overflow: 'hidden',
        width: SIZE,
      }}
    >
      {children}
      {strip ? (
        <Text
          className="text-foreground absolute inset-x-0 bottom-0 bg-ink pb-px text-center font-black"
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={{ fontSize: stripSize, lineHeight: 21, letterSpacing: -0.3 }}
        >
          {strip}
        </Text>
      ) : null}
    </View>
  );
}

function Tyre() {
  return (
    <>
      <Circle
        cx="50"
        cy="50"
        fill="#211f17"
        r="43"
        stroke={colors.ink}
        strokeWidth="6"
      />
      <Circle
        cx="50"
        cy="50"
        fill="none"
        r="33"
        stroke="#ff4a4a"
        strokeWidth="6"
      />
      <Circle cx="50" cy="50" fill={colors.text} r="23" />
      <Face />
    </>
  );
}

function Sun() {
  return (
    <>
      <G stroke={colors.ink} strokeLinecap="round" strokeWidth="6">
        <Path d="M50 6v12M50 82v12M6 50h12M82 50h12M19 19l8 8M73 73l8 8M81 19l-8 8M27 73l-8 8" />
        <Circle cx="50" cy="50" fill="#ffc53d" r="25" />
      </G>
      <Face />
    </>
  );
}

/** Calm on every story: a picture never says how to feel about the news. */
function Face() {
  return (
    <>
      <Circle cx="42" cy="47" fill={colors.ink} r="4.5" />
      <Circle cx="58" cy="47" fill={colors.ink} r="4.5" />
      <Path
        d="M43 59q7 6 14 0"
        fill="none"
        stroke={colors.ink}
        strokeLinecap="round"
        strokeWidth="4"
      />
    </>
  );
}
