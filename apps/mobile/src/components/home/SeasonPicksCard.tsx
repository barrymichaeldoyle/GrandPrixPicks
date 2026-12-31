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
import { Text, View } from '../../tw';
import { nightPanel } from '../night/classes';
import { NightButton } from '../night/NightButton';
import { NightTitle } from '../ui/Night';
import type { SeasonGrid } from '../seasonPicks/SeasonPicksEditor';
import { SeasonPicksEditorModal } from '../seasonPicks/SeasonPicksEditorModal';
import { SeasonPicksSummary } from '../seasonPicks/SeasonPicksSummary';

/**
 * Season picks on Home (`docs/season-picks.md`): make them, edit them until
 * the lock, and read them back after it. Web's `DashboardSeasonPicksCard`,
 * with its copy.
 *
 * Renders only once the backend says season picks are announced
 * (`useSeasonPicksStatus`), and then only in the slot
 * `seasonPicksCardPlacement` picks: `lead` while picks are open, `follow`
 * after the lock. Over a race weekend, picks that are made follow it too: the
 * weekend is what is left to do. Home mounts one of each; the queries are
 * shared, so the second costs nothing.
 */
export function SeasonPicksCard({
  slot,
  weekendRace,
  inHero = false,
}: {
  slot: 'lead' | 'follow';
  /** In the off-season hero, picks still to make are its one big button. */
  inHero?: boolean;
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
  const placed = seasonPicksCardPlacement({ mine, locked, weekendRace });
  const placement =
    placed === 'lead' && weekendRace && mine.picks ? 'follow' : placed;
  if (placement !== slot) {
    return null;
  }
  return (
    <SeasonPicksCardBody
      grid={grid}
      inHero={inHero}
      mine={mine}
      open={!locked}
    />
  );
}

type MySeasonPicks = NonNullable<
  FunctionReturnType<typeof api.seasonPicks.getMySeasonPicks>
>;

function SeasonPicksCardBody({
  mine,
  grid,
  open,
  inHero,
}: {
  mine: MySeasonPicks;
  grid: SeasonGrid;
  open: boolean;
  inHero: boolean;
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

  const lockLine = open ? `Locks ${lockLabel}` : `Locked ${lockLabel}`;

  return (
    <View>
      {picks ? (
        <View className={nightPanel}>
          <View className="gap-4 p-3 pt-4">
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1">
                <NightTitle compact>{`${season} season picks`}</NightTitle>
                <Text className="text-muted text-[14px]">{lockLine}</Text>
              </View>
              {open ? (
                <NightButton
                  accessibilityLabel="Edit season picks"
                  label="Edit"
                  onPress={() => setEditing(true)}
                  size="sm"
                  tone="cream"
                />
              ) : null}
            </View>
            <SeasonPicksSummary
              grid={grid}
              selections={selectionsByTeam(picks.teammatePicks)}
              top5Title={SEASON_PICKS_TOP5_TITLE}
              topFive={picks.topFive}
            />
            {!open ? (
              <NightButton
                label="Season picks board"
                onPress={() =>
                  navigation.navigate('LeaderboardTab', {
                    screen: 'LeaderboardMain',
                    params: { time: 'season_picks' },
                  })
                }
                tone="dark"
              />
            ) : null}
          </View>
        </View>
      ) : (
        <View className="gap-2">
          <NightButton
            label="Make your season picks"
            onPress={() => {
              void makePicks();
            }}
            size={inHero ? 'lg' : 'md'}
            tone={inHero ? 'yellow' : 'cream'}
          />
          <Text className="text-foreground text-center text-[15px] font-bold">
            {lockLine}
          </Text>
        </View>
      )}

      {editing && open ? (
        <SeasonPicksEditorModal
          onClose={() => setEditing(false)}
          celebrate={!picks}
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
          }}
          saveLabel="Save season picks"
          top5Title={SEASON_PICKS_TOP5_TITLE}
        />
      ) : null}
    </View>
  );
}
