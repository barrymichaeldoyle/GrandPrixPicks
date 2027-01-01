import { Ionicons } from '../ui/Ionicons';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import { Dimensions } from 'react-native';

import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { loadingRowsFor } from '../../lib/h2hLoadingRows';
import { displayTeamName } from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { nightPanel } from '../night/classes';
import { CodePlate } from '../night/CodePlate';
import { Modal, Pressable, ScrollView, Text, View } from '../../tw';

type DriverChipProps = {
  code: string;
  team?: string | null;
  picked: boolean;
};

function DriverChip({ code, team, picked }: DriverChipProps) {
  return (
    <CodePlate
      code={code}
      size="sm"
      style={picked ? undefined : { opacity: 0.3 }}
      team={team}
    />
  );
}

function TeamCell({ team }: { team: string }) {
  return (
    <Text
      className="text-foreground min-w-0 flex-1 text-[15px] font-bold"
      numberOfLines={1}
    >
      {displayTeamName(team)}
    </Text>
  );
}

export function H2HPicksDialog({
  userId,
  raceId,
  sessionType,
  displayName,
  teamOrder,
  onClose,
}: {
  userId: ConvexId<'users'>;
  raceId: ConvexId<'races'>;
  sessionType: SessionType;
  displayName: string;
  teamOrder?: readonly string[];
  onClose: () => void;
}) {
  const picks = useQuery(api.h2h.getH2HPicksForFeedItem, {
    userId,
    raceId,
    sessionType,
  });
  const maxHeight = Dimensions.get('window').height * 0.7;

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible>
      {/* The scrim closes on tap but is not itself accessible: Pressables are
          by default, and as one button it swallowed the whole dialog, so
          VoiceOver could reach neither Close nor a single duel. The panel is
          the modal view instead, and the escape gesture closes it. */}
      <Pressable
        accessible={false}
        className="flex-1 items-center justify-center bg-black/70 px-4"
        onPress={onClose}
      >
        <Pressable
          accessible={false}
          accessibilityViewIsModal
          className={`w-full max-w-sm ${nightPanel}`}
          onAccessibilityEscape={onClose}
          onPress={(event) => event.stopPropagation()}
        >
          <View className="flex-row items-start justify-between px-4 pt-4 pb-2">
            <View className="min-w-0 flex-1 pr-3">
              <Text
                accessibilityRole="header"
                className="text-foreground text-[24px] leading-[28px] font-black"
              >
                Team-mate picks
              </Text>
              <Text className="text-muted text-[15px] font-bold">
                {displayName}
              </Text>
            </View>
            <Pressable
              accessibilityLabel="Close"
              accessibilityRole="button"
              className="p-1"
              hitSlop={10}
              onPress={onClose}
            >
              <Ionicons color={colors.text} name="close" size={24} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight }}>
            {picks === undefined ? (
              loadingRowsFor(teamOrder).map((duel) => (
                <View
                  className="min-h-[42px] flex-row items-center gap-2 px-4 py-1"
                  key={`${duel.team}-${duel.driver1Code}-${duel.driver2Code}`}
                >
                  <TeamCell team={duel.team} />
                  <View className="opacity-30">
                    <DriverChip
                      code={duel.driver1Code}
                      picked
                      team={duel.team}
                    />
                  </View>
                  <View className="opacity-30">
                    <DriverChip
                      code={duel.driver2Code}
                      picked
                      team={duel.team}
                    />
                  </View>
                  <View className="w-5 shrink-0 items-center">
                    <View className="h-5 w-5 rounded-full bg-row-hover" />
                  </View>
                </View>
              ))
            ) : !picks || picks.length === 0 ? (
              <Text className="text-muted px-4 pb-4 text-[16px]">
                No team-mate picks for this session.
              </Text>
            ) : (
              picks.map((pick) => {
                const d1Picked = pick.predictedWinnerId === pick.driver1._id;
                return (
                  <View
                    className="min-h-[42px] flex-row items-center gap-2 px-4 py-1"
                    key={pick.matchupId}
                  >
                    <TeamCell team={pick.team} />
                    <DriverChip
                      code={pick.driver1.code}
                      picked={d1Picked}
                      team={pick.driver1.team}
                    />
                    <DriverChip
                      code={pick.driver2.code}
                      picked={!d1Picked}
                      team={pick.driver2.team}
                    />
                    <View className="w-5 shrink-0 items-center">
                      {pick.hasResult ? (
                        <Ionicons
                          color={pick.correct ? colors.success : colors.error}
                          name={pick.correct ? 'checkmark' : 'close'}
                          size={20}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
