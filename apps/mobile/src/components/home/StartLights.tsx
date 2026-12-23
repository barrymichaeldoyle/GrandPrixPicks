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
import { PrimaryButton } from '../ui/PrimaryButton';
import { GuestSeasonPicks } from './GuestSeasonPicks';
import { useTypography } from '../../theme/typography';
import { Pressable, Text, View } from '../../tw';
import { BroadcastField, BroadcastTitle } from '../ui/Broadcast';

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
 * Home between seasons: web's off-season landing hero
 * (`apps/web/src/routes/-home/OffSeasonHero.tsx`) for the app. Five lights,
 * one per milestone on the way to round 1 (`startLights` in
 * `@grandprixpicks/shared/startLights`), red once passed and switched on one
 * per second when Home opens; then the count to round 1 and where season
 * picks stand. The finished season's card sits under it.
 */
export function StartLights({ signedIn }: { signedIn: boolean }) {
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
  const announcement =
    signedIn && phase?.phase === 'open'
      ? null
      : seasonPicksSentence(phase, opener.season);
  const raceDay = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
    .format(raceDayAt(opener.raceDate))
    .replace(',', '');
  let litOrder = 0;

  return (
    <View className="border-b border-border bg-page px-4 py-5">
      <BroadcastField />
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
        className="mx-auto w-full max-w-[360px] flex-row justify-center gap-1"
      >
        {lights.map((light) => (
          <Pod
            key={light.key}
            light={light}
            order={light.lit ? litOrder++ : 0}
          />
        ))}
      </View>

      <View className="mt-5">
        <BroadcastTitle compact={!!announcement}>
          {announcement?.lead ??
            `Lights out in ${days} ${days === 1 ? 'day' : 'days'}`}
        </BroadcastTitle>
        {announcement && phase ? (
          <Text className="mt-2 text-sm leading-5 text-white">
            Predict the {opener.season} championship top five and who’ll beat
            their team-mate. Picks lock on {phase.locks}.
          </Text>
        ) : null}
        {!signedIn && phase?.phase === 'open' ? (
          <View className="mt-4">
            <GuestSeasonPicks locks={phase.locks} season={opener.season} />
          </View>
        ) : null}
        {!inlineSignIn ? null : phase?.phase === 'open' ? (
          <Pressable
            accessibilityRole="button"
            className="mt-1 min-h-11 items-center justify-center"
            onPress={openSignIn}
          >
            <Text className="text-sm font-semibold text-accent">Sign in</Text>
          </Pressable>
        ) : (
          <View className="mt-4">
            <PrimaryButton
              label="Sign in or create an account"
              onPress={openSignIn}
            />
          </View>
        )}
        <Text className="mt-3 text-sm font-semibold text-white">
          {opener.name} Grand Prix · {raceDay}
        </Text>
      </View>
    </View>
  );
}

function Pod({ light, order }: { light: StartLight; order: number }) {
  const { numeralFontFamily } = useTypography();
  return (
    <View className="min-w-0 flex-1 items-center">
      <View className="gap-1.5 rounded-lg border border-border bg-surface-sunken p-1.5">
        <Bulb lit={light.lit} order={order} />
        <Bulb lit={light.lit} order={order} />
      </View>
      <Text
        className={`mt-2 text-center text-[10px] leading-tight ${
          light.lit ? 'text-white' : 'text-broadcast-muted'
        }`}
        maxFontSizeMultiplier={1.3}
        style={numeralFontFamily ? { fontFamily: numeralFontFamily } : null}
      >
        {light.label}
        {light.date ? `\n${light.date}` : ''}
      </Text>
    </View>
  );
}

const BULB = 30;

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
        backgroundColor: colors.surfaceHover,
      }}
    >
      {lit ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              inset: 0,
              borderRadius: BULB / 2,
              backgroundColor: colors.startLight,
              boxShadow: `0 0 14px 2px ${colors.startLight}99`,
            },
            glow,
          ]}
        >
          {/* The lens catching the light, up and to the left. */}
          <View
            style={{
              position: 'absolute',
              top: BULB * 0.18,
              left: BULB * 0.22,
              width: BULB * 0.3,
              height: BULB * 0.3,
              borderRadius: BULB * 0.15,
              backgroundColor: 'rgba(255,255,255,0.35)',
            }}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
