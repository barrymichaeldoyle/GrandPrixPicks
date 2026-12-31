import {
  daysUntilRaceDay,
  NEXT_SEASON_OPENER,
  raceDayAt,
  seasonPicksPhase,
  seasonPicksSentence,
  startLights,
  type StartLight,
} from '@grandprixpicks/shared/startLights';
import { colors } from '@grandprixpicks/shared/tokens';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { announcedAtFromStatus } from '../../lib/seasonPicks';
import { useMobileConfig } from '../../providers/mobile-config';
import { useLayoutClass } from '../../lib/useLayoutClass';
import { useSignInSheet } from '../../lib/useSignInSheet';
import { Text, View } from '../../tw';
import { NightButton } from '../night/NightButton';
import { GuestSeasonPicks } from './GuestSeasonPicks';
import { HeroCircuit, HeroPill, HeroTitle } from './HomeHero';

/** A beat of darkness, then one pod per second, as a real start runs. */
const FIRST_LIGHT_MS = 1000;
const LIGHT_GAP_MS = 1000;
/** The lamp's own bloom: quick, but not a hard cut. */
const BLOOM_MS = 120;

/**
 * Whether Home shows the start gantry: no race to pick and the next season's
 * round 1 still ahead. Once the new season's rounds are seeded there is a
 * race, and Home is the weekend again.
 */
export function startLightsDue(now: number): boolean {
  return now < raceDayAt(NEXT_SEASON_OPENER.raceDate);
}

/**
 * Home between seasons, set like a race weekend: round 1's name, the days
 * left, its circuit and one thing to do. Over it hang the start lights, one
 * per milestone on the way to round 1 (`startLights` in
 * `@grandprixpicks/shared/startLights`), red once passed and switched on one
 * per second when Home opens.
 */
export function StartLights({
  signedIn,
  seasonPicks,
}: {
  signedIn: boolean;
  /** A signed-in player's season picks: the button, or what they picked. */
  seasonPicks?: ReactNode;
}) {
  // Read once per mount: the lights and the day count move at most daily.
  const [now] = useState(() => Date.now());

  const opener = NEXT_SEASON_OPENER;
  const openSignIn = useSignInSheet();
  const layout = useLayoutClass();
  const inlineSignIn = !signedIn && layout !== 'expanded';

  // The announcement is the backend's (the bundle's switch only moves with a
  // store release), so guests ask too: the gantry is theirs as well.
  const { convexEnabled } = useMobileConfig();
  const announcedAt = announcedAtFromStatus(
    useQuery(api.seasonPicks.getSeasonPicksStatus, convexEnabled ? {} : 'skip'),
  );
  const lights = startLights(now, opener.season, opener, announcedAt);
  const days = daysUntilRaceDay(opener.raceDate, now);
  const phase = seasonPicksPhase(now, opener.season, announcedAt);
  const soon =
    phase?.phase === 'soon' ? seasonPicksSentence(phase, opener.season) : null;
  let litOrder = 0;

  return (
    <View className="gap-4 pt-4">
      <View
        accessible
        accessibilityLabel={`On the way to ${opener.season}: ${lights
          .map(
            (light) =>
              `${light.label}${light.date ? `, ${light.date}` : ''}, ${
                light.lit ? 'done' : 'to come'
              }`,
          )
          .join('. ')}`}
        className="flex-row justify-center gap-1.5"
      >
        {lights.map((light) => (
          <Pod
            key={light.key}
            light={light}
            order={light.lit ? litOrder++ : 0}
          />
        ))}
      </View>

      <View className="gap-1">
        <HeroTitle>{opener.name}</HeroTitle>
        <HeroPill raceSlug={opener.slug}>
          {`${days} ${days === 1 ? 'day' : 'days'}`}
        </HeroPill>
      </View>

      <HeroCircuit maxHeight={260} raceSlug={opener.slug} />

      {seasonPicks}
      {soon ? (
        <Text className="text-foreground text-center text-[17px] font-bold">
          {soon.lead}
        </Text>
      ) : null}
      {!signedIn && phase?.phase === 'open' ? (
        <GuestSeasonPicks locks={phase.locks} season={opener.season} />
      ) : null}
      {inlineSignIn ? (
        <NightButton
          label={
            phase?.phase === 'open' ? 'Sign in' : 'Sign in or create an account'
          }
          onPress={openSignIn}
          size={phase?.phase === 'open' ? 'md' : 'lg'}
          tone={phase?.phase === 'open' ? 'dark' : 'yellow'}
        />
      ) : null}
    </View>
  );
}

function Pod({ light, order }: { light: StartLight; order: number }) {
  return (
    <View className="gap-1.5 rounded-[14px] border-4 border-ink bg-panel-deep p-1.5">
      <Bulb lit={light.lit} order={order} />
      <Bulb lit={light.lit} order={order} />
    </View>
  );
}

const BULB = 26;

function Bulb({ lit, order }: { lit: boolean; order: number }) {
  const reduceMotion = useReducedMotion();
  const on = useSharedValue(lit && reduceMotion ? 1 : 0);

  useEffect(() => {
    if (!lit) {
      return;
    }
    on.value = reduceMotion
      ? 1
      : withDelay(
          FIRST_LIGHT_MS + order * LIGHT_GAP_MS,
          withTiming(1, { duration: BLOOM_MS }),
        );
  }, [lit, on, order, reduceMotion]);

  const glow = useAnimatedStyle(() => ({ opacity: on.value }));

  return (
    <View
      style={{
        width: BULB,
        height: BULB,
        borderRadius: BULB / 2,
        backgroundColor: colors.panel,
        borderColor: colors.ink,
        borderWidth: 3,
        overflow: 'hidden',
      }}
    >
      {lit ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              inset: 0,
              backgroundColor: colors.startLight,
            },
            glow,
          ]}
        />
      ) : null}
    </View>
  );
}
