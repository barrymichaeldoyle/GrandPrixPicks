import * as WebBrowser from 'expo-web-browser';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { siteUrl } from '../../lib/siteUrl';
import { useMobileConfig } from '../../providers/mobile-config';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';
import { DriverBadge } from '../ui/DriverBadge';
import { Ionicons } from '../ui/Ionicons';
import { ReadingTitle } from './ReadingTitle';

/** Shown only in the three weeks before a race, as on web. */
const CHAMPIONSHIP_WINDOW_MS = 21 * 24 * 60 * 60 * 1000;

/** "Russell", "Russell and Hamilton", "Russell, Hamilton and Norris". */
function formatList(names: readonly string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The drivers' championship before a race weekend: web's
 * `RaceWriteupChampionshipContext` as the race weekend page renders it (no
 * pending-rounds sentence there either). Read for the race's own season,
 * never the default, so a 2027 page before round 1 does not show 2026's
 * final table. Outside the three weeks before the race it is the text
 * consecutive rounds' pages share most, so it stays off
 * (`docs/race-weekend-page.md`).
 */
export function ChampionshipContext({
  season,
  raceStartAt,
  raceFinished,
  now,
}: {
  season: number;
  raceStartAt: number;
  raceFinished: boolean;
  now: number;
}) {
  const { convexEnabled } = useMobileConfig();
  const inWindow = !raceFinished && raceStartAt - now <= CHAMPIONSHIP_WINDOW_MS;
  const championship = useQuery(
    api.f1Standings.getF1Championship,
    convexEnabled && inWindow ? { season } : 'skip',
  );
  if (!inWindow || !championship) {
    return null;
  }

  const drivers = championship.drivers.slice(0, 6);
  const leader = drivers[0];
  const second = drivers[1];
  if (!leader || !second) {
    return null;
  }
  const gap = leader.points - second.points;
  // Everyone level with the driver in second, named together.
  const chasers = championship.drivers
    .filter((driver) => driver.points === second.points)
    .map((driver) => driver.displayName);
  const rounds = `${championship.roundsScored} ${
    championship.roundsScored === 1 ? 'round' : 'rounds'
  }`;
  return (
    <View className="gap-3">
      <ReadingTitle>Championship</ReadingTitle>
      <Text className="text-foreground text-[17px] leading-[26px]">
        {`After ${rounds}, ${leader.displayName} leads the drivers’ table by ${gap} ${
          gap === 1 ? 'point' : 'points'
        } from ${formatList(chasers)}${
          chasers.length > 1 ? `, level on ${second.points}` : ''
        }.`}
      </Text>
      <View className="gap-2">
        {drivers.map((driver) => (
          <View className="flex-row items-center gap-2.5" key={driver.driverId}>
            <Text
              className="text-foreground w-7 text-right text-[17px] font-black"
              maxFontSizeMultiplier={1.2}
            >
              {driver.position}
            </Text>
            <DriverBadge
              code={driver.code}
              displayName={driver.displayName}
              number={driver.number}
              team={driver.team}
            />
            <Text
              className="text-foreground min-w-0 flex-1 text-[16px]"
              numberOfLines={1}
            >
              {driver.displayName}
            </Text>
            <Text
              accessibilityLabel={`${driver.points} points`}
              className="text-foreground text-[19px] font-black"
            >
              {driver.points}
            </Text>
          </View>
        ))}
      </View>
      <Pressable
        accessibilityRole="link"
        className="min-h-[44px] flex-row items-center gap-1.5 self-start"
        onPress={() => {
          void WebBrowser.openBrowserAsync(siteUrl('/f1-standings'));
        }}
      >
        <Text className="text-[16px] font-black text-accent">
          {`${championship.season} standings`}
        </Text>
        <Ionicons color={colors.accent} name="arrow-forward" size={17} />
      </Pressable>
    </View>
  );
}
