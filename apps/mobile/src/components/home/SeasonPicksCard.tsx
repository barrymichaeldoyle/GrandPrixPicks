import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import {
  SEASON_PICKS_TOP5_TITLE,
  seasonPicksCardPlacement,
} from '@grandprixpicks/shared/seasonPicksSurfaces';
import { selectionsByTeam } from '@grandprixpicks/shared/seasonPicksGrid';
import { useMutation } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useUserDateFormat } from '../../lib/dates';
import { seasonPicksLocked } from '../../lib/seasonPicks';
import {
  clearSeasonPicksDraft,
  loadSeasonPicksDraft,
  type SeasonPicksDraft,
} from '../../lib/seasonPicksDraft';
import { useNowAtBoundaries } from '../../lib/useNow';
import { useSeasonPicksStatus } from '../../lib/useSeasonPicksStatus';
import type { RootTabParamList } from '../../navigation/types';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';
import { BroadcastField, BroadcastTitle } from '../ui/Broadcast';
import type { SeasonGrid } from '../seasonPicks/SeasonPicksEditor';
import { SeasonPicksEditorModal } from '../seasonPicks/SeasonPicksEditorModal';
import { SeasonPicksSummary } from '../seasonPicks/SeasonPicksSummary';
import { Ionicons } from '../ui/Ionicons';
import { PrimaryButton } from '../ui/PrimaryButton';

/**
 * Season picks on Home (`docs/season-picks.md`): make them, edit them until
 * the lock, and read them back after it. Web's `DashboardSeasonPicksCard`,
 * with its copy.
 *
 * Renders only once the backend says season picks are announced
 * (`useSeasonPicksStatus`), and then only in the slot
 * `seasonPicksCardPlacement` picks: `lead` above the weekend or finished
 * season while picks are open, `follow` under it after the lock. Home mounts
 * one of each; the queries are shared, so the second costs nothing.
 */
export function SeasonPicksCard({
  slot,
  weekendRace,
}: {
  slot: 'lead' | 'follow';
  weekendRace: { season: number; round: number } | null;
}) {
  const { announced } = useSeasonPicksStatus();
  const mine = useQuery(
    api.seasonPicks.getMySeasonPicks,
    announced ? {} : 'skip',
  );
  const grid = useQuery(
    api.seasonPicks.getSeasonPicksGrid,
    announced && mine ? { season: mine.season, scope: 'season_picks' } : 'skip',
  );
  // Wakes once, at the lock, so a card left open turns read-only.
  const now = useNowAtBoundaries([mine?.lockAt]);

  if (!announced || !mine || grid === undefined) {
    return null;
  }
  const locked = seasonPicksLocked(mine, now);
  const placement = seasonPicksCardPlacement({ mine, locked, weekendRace });
  if (placement !== slot) {
    return null;
  }
  return <SeasonPicksCardBody grid={grid} mine={mine} open={!locked} />;
}

type MySeasonPicks = NonNullable<
  FunctionReturnType<typeof api.seasonPicks.getMySeasonPicks>
>;

function SeasonPicksCardBody({
  mine,
  grid,
  open,
}: {
  mine: MySeasonPicks;
  grid: SeasonGrid;
  open: boolean;
}) {
  const save = useMutation(api.seasonPicks.saveMySeasonPicks);
  const navigation = useNavigation<NavigationProp<RootTabParamList>>();
  const { formatDateTime } = useUserDateFormat();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<SeasonPicksDraft | null>(null);
  const { season, lockAt, picks } = mine;
  const lockLabel = formatDateTime(new Date(lockAt).toISOString());

  /** A player with nothing saved gets back what they picked before signing in. */
  async function makePicks() {
    setDraft(await loadSeasonPicksDraft(season));
    setEditing(true);
  }

  return (
    <View className="border-b border-broadcast-base bg-broadcast-row">
      <View className="flex-row items-start justify-between gap-3 px-4 py-4">
        <BroadcastField />
        <View className="min-w-0 flex-1">
          <BroadcastTitle compact>
            {picks ? `Your ${season} season picks` : `${season} season picks`}
          </BroadcastTitle>
          <Text className="mt-1 text-sm text-white">
            {open ? `Locks ${lockLabel}` : `Locked ${lockLabel}`}
          </Text>
        </View>
        {open && picks ? (
          <Pressable
            accessibilityLabel="Edit season picks"
            accessibilityRole="button"
            className="min-h-11 flex-row items-center gap-1"
            hitSlop={8}
            onPress={() => setEditing(true)}
          >
            <Ionicons color={colors.accent} name="pencil" size={12} />
            <Text className="text-xs font-bold text-accent">Edit</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="px-4 py-4">
        {picks ? (
          <SeasonPicksSummary
            grid={grid}
            selections={selectionsByTeam(picks.teammatePicks)}
            top5Title={SEASON_PICKS_TOP5_TITLE}
            topFive={picks.topFive}
          />
        ) : (
          <View className="gap-4">
            <Text className="text-muted text-sm">
              Pick the championship Top 5 and who finishes ahead at each team.
            </Text>
            <PrimaryButton
              label="Make your season picks"
              onPress={() => {
                void makePicks();
              }}
            />
          </View>
        )}
      </View>

      {!open ? (
        <Pressable
          accessibilityRole="link"
          className="min-h-11 flex-row items-center gap-1 border-t border-border px-4 py-3 active:bg-broadcast-hover"
          onPress={() =>
            navigation.navigate('LeaderboardTab', {
              screen: 'LeaderboardMain',
              params: { time: 'season_picks' },
            })
          }
        >
          <Text className="text-xs font-semibold text-accent">
            Season picks board
          </Text>
          <Ionicons color={colors.accent} name="arrow-forward" size={12} />
        </Pressable>
      ) : null}

      {editing && open ? (
        <SeasonPicksEditorModal
          onClose={() => setEditing(false)}
          subtitle={`Locks ${lockLabel}`}
          title={`${season} season picks`}
          errorMessage="Your season picks weren’t saved. Try again."
          grid={grid}
          initialSelections={selectionsByTeam(
            (picks ?? draft)?.teammatePicks ?? [],
          )}
          initialTopFive={(picks ?? draft)?.topFive ?? []}
          onSave={async (topFive, teammatePicks) => {
            await save({ season, topFive, teammatePicks });
            await clearSeasonPicksDraft(season);
            setEditing(false);
          }}
          saveLabel="Save season picks"
          top5Title={SEASON_PICKS_TOP5_TITLE}
        />
      ) : null}
    </View>
  );
}
