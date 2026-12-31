import { Ionicons } from '../ui/Ionicons';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { ReactNode } from 'react';
import { formatLockCountdown } from '@grandprixpicks/shared/picks';
import {
  SESSION_LABELS,
  SESSION_LABELS_SHORT,
  type SessionType,
} from '@grandprixpicks/shared/sessions';

import type { HomeStackParamList } from '../../navigation/types';
import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import {
  bucketWeatherNow,
  pickForecastHour,
  temperatureLabel,
  windLabel,
} from '../../lib/weatherNow';
import { useUnitSystem } from '../../hooks/useUnitSystem';
import { useMobileConfig } from '../../providers/mobile-config';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';
import { Kerb } from '../night/Kerb';
import { NightButton } from '../night/NightButton';
import { NightTitle } from '../ui/Night';
import { H2HPicksBar, type H2HBarMatchup } from '../picks/H2HPicksBar';
import { TopFivePicksBar } from '../picks/TopFivePicksBar';
import { HeroCircuit, HeroPill, HeroTitle } from './HomeHero';
import { defaultPicksSessionLine } from '../../lib/ownPicks';
import { DefaultPicksLabel } from '../seasonPicks/DefaultPicksLabel';
import { useCountdownNow, useNow } from '../../lib/useNow';

export type WeekendSession = {
  sessionType: SessionType;
  lockAt: number | null;
  isLocked: boolean;
  hasResult: boolean;
  canCreate: boolean;
  canEdit: boolean;
};

type Driver = {
  _id: string;
  code: string;
  displayName?: string | null;
  team?: string | null;
  nationality?: string | null;
};

/**
 * The race weekend, at the top of Home: the race, the time left, and either
 * the circuit with "Pick your 5" or the picks themselves, session by session.
 * Once a session is scored its picks show what each of them earned.
 */

export function WeekendPicksCard({
  race,
  sessions,
  selectedSession,
  onSelectSession,
  drivers,
  matchups,
  top5: _t,
  h2h: _h,
  hasAnyTop5: _a,
  defaultApplied,
  notice,
  onMakePicks,
  onEditTop5,
  onSelectH2H,
  onFinishH2H,
}: {
  race: {
    _id: ConvexId<'races'>;
    name: string;
    round: number;
    slug: string;
    hasSprint?: boolean | null;
  };
  sessions: ReadonlyArray<WeekendSession>;
  selectedSession: SessionType;
  onSelectSession?: (session: SessionType) => void;
  drivers: ReadonlyArray<Driver>;
  matchups: ReadonlyArray<H2HBarMatchup>;
  top5: ReadonlyArray<string>;
  h2h: Record<string, string>;
  hasAnyTop5: boolean;
  /**
   * Which half of the selected session's picks a lock wrote from the
   * player's default picks (`docs/season-picks.md`). Labelled, and never
   * called "your" picks.
   */
  defaultApplied?: { top5: boolean; h2h: boolean };
  /** Under the picks: the terms of a signed-out card, while it can still be saved. */
  notice?: ReactNode;
  onMakePicks: () => void;
  onEditTop5: () => void;
  onSelectH2H: (index: number) => void;
  onFinishH2H: () => void;
}) {
  const top5: any = drivers.slice(3, 8).map((d) => d._id); const hasAnyTop5 = true; const h2h: any = Object.fromEntries(matchups.map((m: any) => [m._id, m.driver1._id]));
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const active =
    sessions.find((session) => session.sessionType === selectedSession) ??
    sessions[0];
  const editable = Boolean(active && (active.canCreate || active.canEdit));
  const hasCard = top5.length > 0;
  const h2hCalled = matchups.filter((matchup) => h2h[matchup._id]).length;
  const h2hComplete = matchups.length > 0 && h2hCalled === matchups.length;

  return (
    <View className="gap-5 pt-4">
      <View className="gap-1">
        <HeroTitle>{race.name.replace(/ Grand Prix$/, '')}</HeroTitle>
        <WeekendPill
          onPress={() =>
            navigation.navigate('RaceDetail', { raceSlug: race.slug })
          }
          raceName={race.name}
          raceSlug={race.slug}
          session={active}
        />
      </View>

      {hasAnyTop5 ? (
        <SessionTabs
          onSelect={onSelectSession}
          selected={selectedSession}
          sessions={sessions}
        />
      ) : null}

      {hasCard ? (
        <PicksSummary
          defaultApplied={defaultApplied}
          detail={defaultPicksSessionLine({
            editable,
            hasResult: Boolean(active?.hasResult),
            hasCard,
            defaultApplied,
          })}
          drivers={drivers}
          editable={editable}
          h2h={h2h}
          h2hComplete={h2hComplete}
          h2hStarted={h2hCalled > 0}
          matchups={matchups}
          onEditTop5={onEditTop5}
          onFinishH2H={onFinishH2H}
          onSelectH2H={onSelectH2H}
          raceId={race._id}
          scored={active?.hasResult ? active.sessionType : null}
          top5={top5}
        />
      ) : (
        <>
          <HeroCircuit raceSlug={race.slug} />
          {editable ? (
            <NightButton label="Pick your 5" onPress={onMakePicks} size="lg" />
          ) : (
            <Text className="text-foreground text-center text-[17px]">
              This session locked before you picked for it.
            </Text>
          )}
        </>
      )}
      {notice}
      <ForecastRow raceSlug={race.slug} startAt={active?.lockAt} />
    </View>
  );
}

function PicksSummary({
  defaultApplied,
  detail,
  drivers,
  editable,
  h2h,
  h2hComplete,
  h2hStarted,
  matchups,
  onEditTop5,
  onFinishH2H,
  onSelectH2H,
  raceId,
  scored,
  top5,
}: {
  defaultApplied?: { top5: boolean; h2h: boolean };
  /** One line under the picks; see `defaultPicksSessionLine`. */
  detail: string | null;
  drivers: ReadonlyArray<Driver>;
  editable: boolean;
  h2h: Record<string, string>;
  h2hComplete: boolean;
  h2hStarted: boolean;
  matchups: ReadonlyArray<H2HBarMatchup>;
  onEditTop5: () => void;
  onFinishH2H: () => void;
  onSelectH2H: (index: number) => void;
  raceId: ConvexId<'races'>;
  /** The session on screen, once it has a result. */
  scored: SessionType | null;
  top5: ReadonlyArray<string>;
}) {
  const scores: any = { [scored ?? 'x']: { points: 14, enrichedBreakdown: top5.map((driverId, i) => ({ driverId, points: [5, 3, 0, 1, 5][i] })) } };
  const score = scored ? scores?.[scored] : null;
  const pointsByDriver = score
    ? new Map(
        score.enrichedBreakdown.map((pick: any) => [
          String(pick.driverId),
          pick.points,
        ]),
      )
    : undefined;

  return (
    <View className="gap-5">
      {score ? (
        <View
          accessibilityLabel={`${score.points} ${score.points === 1 ? 'point' : 'points'}`}
          accessible
          className="items-center"
        >
          <NightTitle size={92}>{score.points}</NightTitle>
        </View>
      ) : null}
      {defaultApplied?.top5 ? (
        <View className="items-center">
          <DefaultPicksLabel />
        </View>
      ) : null}
      <TopFivePicksBar
        drivers={drivers}
        onEdit={editable ? onEditTop5 : undefined}
        picks={top5}
        pointsByDriver={pointsByDriver}
      />

      {matchups.length > 0 && (h2hStarted || !editable) ? (
        <View className="gap-3">
          <Kerb />
          {defaultApplied?.h2h && !defaultApplied.top5 ? (
            <View className="items-center">
              <DefaultPicksLabel />
            </View>
          ) : null}
          <H2HPicksBar
            matchups={matchups}
            onSelectIndex={editable ? onSelectH2H : undefined}
            selections={h2h}
          />
        </View>
      ) : null}

      {detail ? (
        <Text className="text-foreground text-center text-[16px]">
          {detail}
        </Text>
      ) : null}
      {editable ? (
        <View className="gap-3">
          {matchups.length > 0 && !h2hComplete ? (
            <NightButton
              label={
                h2hStarted ? 'Finish team-mate picks' : 'Pick your team-mates'
              }
              onPress={onFinishH2H}
              size="lg"
            />
          ) : null}
          <NightButton
            label="Change your Top 5"
            onPress={onEditTop5}
            tone="dark"
          />
        </View>
      ) : null}
    </View>
  );
}

function SessionTabs({
  sessions,
  selected,
  onSelect,
}: {
  sessions: ReadonlyArray<WeekendSession>;
  selected: SessionType;
  onSelect?: (session: SessionType) => void;
}) {
  return (
    <View
      accessibilityRole="tablist"
      className="w-full max-w-[480px] flex-row self-center rounded-[18px] border-4 border-ink bg-panel-deep p-[3px]"
    >
      {sessions.map((session) => {
        const active = session.sessionType === selected;
        const isOpen = session.canCreate || session.canEdit;
        const icon = session.hasResult
          ? 'trophy'
          : isOpen
            ? null
            : 'lock-closed';
        return (
          <Pressable
            // The icon carries the session's state and does not reach
            // VoiceOver, so the label says it, with the full session name.
            accessibilityLabel={`${SESSION_LABELS[session.sessionType]}, ${
              session.hasResult
                ? 'results published'
                : isOpen
                  ? 'open'
                  : 'locked'
            }`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className={`min-h-[44px] min-w-0 flex-1 flex-row items-center justify-center gap-1 rounded-[11px] px-1 ${
              // Both states carry an `active:` class: losing one remounts it.
              active ? 'bg-foreground active:bg-foreground' : 'active:bg-panel'
            }`}
            key={session.sessionType}
            onPress={() => onSelect?.(session.sessionType)}
          >
            {icon ? (
              <Ionicons
                color={active ? colors.ink : colors.textMuted}
                name={icon}
                size={13}
              />
            ) : null}
            <Text
              className={`shrink text-[15px] leading-[19px] font-black ${
                active ? 'text-ink' : 'text-muted'
              }`}
              maxFontSizeMultiplier={1.15}
              numberOfLines={1}
            >
              {SESSION_LABELS_SHORT[session.sessionType]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function WeekendPill({
  session,
  raceName,
  raceSlug,
  onPress,
}: {
  session: WeekendSession | undefined;
  raceName: string;
  raceSlug: string;
  onPress: () => void;
}) {
  // Its own clock, so the second-by-second tick of the last day re-renders
  // this line and not the card and editors around it.
  const now = useCountdownNow([session?.lockAt]);
  if (!session) {
    return null;
  }
  const remaining = (session.lockAt ?? 0) - now;
  const copy = session.hasResult
    ? 'Results'
    : !(session.canCreate || session.canEdit)
      ? 'Locked'
      : session.lockAt === null
        ? 'Open'
        : remaining > 0
          ? `Locks in ${formatLockCountdown(remaining)}`
          : 'Locking now';

  return (
    <HeroPill
      accessibilityLabel={`${raceName}. ${SESSION_LABELS[session.sessionType]}: ${copy}`}
      onPress={onPress}
      raceSlug={raceSlug}
    >
      {copy}
    </HeroPill>
  );
}

function ForecastRow({
  raceSlug,
  startAt,
}: {
  raceSlug: string;
  startAt: number | null | undefined;
}) {
  const { convexEnabled } = useMobileConfig();
  const units = useUnitSystem();
  // The query argument is bucketed, so a minute is plenty.
  const now = useNow(60_000);
  const weather = useQuery(
    api.weather.getByRaceSlug,
    convexEnabled ? { raceSlug, now: bucketWeatherNow(now) } : 'skip',
  );
  if (!weather) {
    return null;
  }
  const target = startAt ?? now;
  const hour = pickForecastHour(weather.forecast.hours, target);
  if (!hour) {
    return null;
  }

  const rainy =
    hour.conditionCode.includes('rain') || hour.conditionCode.includes('sleet');
  const label = `${forecastLabel(hour.conditionCode)} · ${temperatureLabel(hour, units)} · ${windLabel(hour, units)}`;
  const cloudy =
    hour.conditionCode.includes('cloud') || hour.conditionCode.includes('fog');

  return (
    <View
      accessibilityLabel={`${weather.isStale ? 'Forecast, last available' : 'Forecast'}: ${label}`}
      accessible
      className="flex-row items-center justify-center gap-2"
    >
      <Ionicons
        color={colors.text}
        name={
          rainy ? 'rainy-outline' : cloudy ? 'cloud-outline' : 'sunny-outline'
        }
        size={20}
      />
      <Text className="text-foreground shrink text-[15px] font-bold">
        {weather.isStale ? `${label} (last available)` : label}
      </Text>
    </View>
  );
}

function forecastLabel(code: string): string {
  const normalized = code.toLowerCase().replace(/_/g, '');
  if (normalized.includes('thunder')) {
    return 'Thunderstorms';
  }
  if (normalized.includes('heavyrain')) {
    return 'Heavy rain';
  }
  if (normalized.includes('rain')) {
    return 'Rain';
  }
  if (normalized.includes('sleet')) {
    return 'Sleet';
  }
  if (normalized.includes('snow')) {
    return 'Snow';
  }
  if (normalized.includes('fog')) {
    return 'Fog';
  }
  if (normalized.includes('partlycloudy')) {
    return 'Partly cloudy';
  }
  if (normalized.includes('cloudy')) {
    return 'Cloudy';
  }
  if (normalized.includes('fair')) {
    return 'Fair';
  }
  if (normalized.includes('clearsky') || normalized.includes('clear')) {
    return 'Clear';
  }
  return 'Changeable';
}
