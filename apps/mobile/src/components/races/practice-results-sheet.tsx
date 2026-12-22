import {
  formatPracticeLap,
  PRACTICE_SESSION_LABELS,
  practiceGapOrLap,
  resultsTabOnOpen,
  type RememberedResultsTab,
} from '@grandprixpicks/shared/practice';
import {
  SESSION_LABELS,
  SESSION_LABELS_SHORT,
} from '@grandprixpicks/shared/sessions';
import {
  fastestPerPart,
  formatGap,
  lastQualifyingPart,
} from '@grandprixpicks/shared/sessionTiming';
import { useEffect, useState } from 'react';
import type { TextStyle } from 'react-native';

import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { displayTeamName } from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { useTypography } from '../../theme/typography';
import { Modal, Pressable, ScrollView, Text, View } from '../../tw';
import { DriverBadge } from '../ui/DriverBadge';
import { FlagImage } from '../ui/FlagImage';
import { Ionicons } from '../ui/Ionicons';
import { SegmentedTabs } from '../ui/SegmentedTabs';
import { SheetSafeArea } from '../ui/SheetSafeArea';

type PracticeSession = 'fp1' | 'fp2' | 'fp3';
type CompetitiveSession = 'sprint_quali' | 'sprint' | 'quali' | 'race';
export type ResultTab = PracticeSession | CompetitiveSession;

/** Weekend order on both shapes: a sprint weekend has FP1 only. */
const PRACTICE_TABS = ['fp1', 'fp2', 'fp3'] as const;
const COMPETITIVE_TABS = ['sprint_quali', 'sprint', 'quali', 'race'] as const;

const TAB_LABELS: Record<ResultTab, string> = {
  fp1: 'FP1',
  fp2: 'FP2',
  fp3: 'FP3',
  sprint_quali: 'Sprint Quali',
  sprint: 'Sprint',
  quali: 'Quali',
  race: 'Race',
};

/** Uppercase, as a status reads next to a lap time: DNF, not dnf. */
const STATUS_LABELS: Record<string, string> = {
  dnf: 'DNF',
  dns: 'DNS',
  dsq: 'DSQ',
  nc: 'NC',
};

function isPractice(tab: ResultTab): tab is PracticeSession {
  return tab === 'fp1' || tab === 'fp2' || tab === 'fp3';
}

/** One driver's line, whichever kind of session it came from. */
type Row = {
  key: string;
  position: number;
  code: string;
  displayName: string;
  team: string | null;
  number?: number | null;
  isReserve: boolean;
  /** The slot the viewer picked this driver in, 1 to 5. */
  pickedSlot?: number;
  /** Under the name: the team, then what the session adds to it. */
  detail: string;
  /** The figure a reader compares down the column: the gap, or a status. */
  figure: string;
  /** The driver's own lap, under a gap. */
  lap?: string;
};

function joinDetail(parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(' · ');
}

/**
 * The weekend's timing sheets: every published practice session, then sprint
 * qualifying, the sprint, qualifying and the race, one tab each.
 *
 * A driver the viewer picked wears the team fill, as a pick does everywhere
 * else. A session's own tab marks the picks made for it; a practice tab marks
 * the picks for the first session of the weekend, the one practice is the form
 * guide for.
 *
 * It fetches for itself, as web's `PracticeResultsModal` does. It used to take
 * its rows as props, and when the picks screen that passed the sprint and
 * qualifying rows was removed, the one caller left passed none: those tabs
 * stayed in the code and could never appear.
 */
export function PracticeResultsSheet({
  visible,
  onClose,
  raceId,
  raceSlug,
  raceName,
  initialSession,
}: {
  visible: boolean;
  onClose: () => void;
  raceId: ConvexId<'races'>;
  raceSlug: string;
  raceName?: string;
  /**
   * The session the sheet was opened from. It opens there every time; the
   * other tabs are a tap away.
   */
  initialSession?: ResultTab;
}) {
  const practice = useQuery(
    api.practiceResults.getPracticeResultsForRace,
    visible ? { raceId } : 'skip',
  );
  // A session that never ran, or has no result yet, answers null: there is no
  // need to know the weekend's shape before asking.
  const sprintQuali = useQuery(
    api.results.getResultForRace,
    visible ? { raceId, sessionType: 'sprint_quali' } : 'skip',
  );
  const sprint = useQuery(
    api.results.getResultForRace,
    visible ? { raceId, sessionType: 'sprint' } : 'skip',
  );
  const quali = useQuery(
    api.results.getResultForRace,
    visible ? { raceId, sessionType: 'quali' } : 'skip',
  );
  const race = useQuery(
    api.results.getResultForRace,
    visible ? { raceId, sessionType: 'race' } : 'skip',
  );
  const competitive = { sprint_quali: sprintQuali, sprint, quali, race };
  // Null for a guest: nothing is marked.
  const myPicks = useQuery(
    api.predictions.myWeekendPickCodes,
    visible ? { raceId } : 'skip',
  );

  const tabs: ResultTab[] = [
    ...PRACTICE_TABS.filter((type) =>
      practice?.some((result) => result.sessionType === type),
    ),
    ...COMPETITIVE_TABS.filter((type) => competitive[type]),
  ];
  const [remembered, setRemembered] =
    useState<RememberedResultsTab<ResultTab> | null>(null);
  const [selected, setSelected] = useState<ResultTab | undefined>();
  // The tab is chosen as the sheet opens, not on mount: the sheet stays
  // mounted while hidden, and a session published in between should lead.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setSelected(initialSession ?? resultsTabOnOpen(tabs, remembered));
    }
  }
  // `selected` may name a tab whose rows are still on their way; it is kept,
  // so the sheet settles on it rather than on whichever query answered first.
  const active =
    selected && tabs.includes(selected) ? selected : (tabs.at(-1) ?? selected);

  useEffect(() => {
    if (visible) {
      captureAnalyticsEvent('session_results_modal_opened', {
        race_slug: raceSlug,
        platform: 'mobile',
      });
    }
  }, [raceSlug, visible]);

  const { numeralFontFamily } = useTypography();
  const mono: TextStyle = {
    fontVariant: ['tabular-nums'],
    ...(numeralFontFamily ? { fontFamily: numeralFontFamily } : null),
  };

  const picksForTab =
    (active && !isPractice(active)
      ? myPicks?.[active]
      : COMPETITIVE_TABS.map((type) => myPicks?.[type]).find(Boolean)) ?? [];
  function pickedSlot(code: string) {
    const index = picksForTab.indexOf(code);
    return index >= 0 ? index + 1 : undefined;
  }
  function yourPick(code: string) {
    const slot = pickedSlot(code);
    return slot ? `Your P${slot}` : null;
  }

  let rows: Row[] = [];
  if (active && isPractice(active)) {
    const result = practice?.find((item) => item.sessionType === active);
    rows = (result?.entries ?? []).map((entry) => ({
      key: `${active}-${entry.driverNumber}`,
      position: entry.position,
      code: entry.code,
      displayName: entry.displayName,
      team: entry.team,
      number: entry.driverNumber,
      isReserve: entry.isReserve,
      pickedSlot: pickedSlot(entry.code),
      detail: joinDetail([
        displayTeamName(entry.team),
        entry.lapCount === undefined ? null : `${entry.lapCount} laps`,
        yourPick(entry.code),
      ]),
      // The gap leads: it is the figure that says how far off the pace a
      // driver is. Their own lap sits under it; the leader has only the lap.
      figure: practiceGapOrLap(entry),
      lap:
        entry.position === 1
          ? undefined
          : formatPracticeLap(entry.bestLapSeconds),
    }));
  } else if (active) {
    const classification = competitive[active]?.enrichedClassification ?? [];
    const partBest = fastestPerPart(classification);
    rows = classification.map((entry) => {
      // Qualifying measures a driver against the fastest lap of the part they
      // went out in, so the part is named beside the team: `+0.214` in Q2 and
      // `+0.214` in Q3 are not the same distance from pole.
      const part = lastQualifyingPart(entry);
      const ownLap = part === null ? null : entry.qualifyingSeconds?.[part];
      return {
        key: `${active}-${entry.driverId}`,
        position: entry.position,
        code: entry.code,
        displayName: entry.displayName,
        team: entry.team,
        number: entry.number,
        isReserve: false,
        pickedSlot: pickedSlot(entry.code),
        detail: joinDetail([
          displayTeamName(entry.team),
          part === null ? null : `Q${part + 1}`,
          yourPick(entry.code),
        ]),
        figure: entry.status
          ? (STATUS_LABELS[entry.status] ?? entry.status.toUpperCase())
          : formatGap(entry, partBest),
        lap:
          entry.position === 1 || !ownLap || entry.status
            ? undefined
            : formatPracticeLap(ownLap),
      };
    });
  }

  const title = active
    ? `${
        isPractice(active)
          ? PRACTICE_SESSION_LABELS[active]
          : SESSION_LABELS[active]
      } results`
    : 'Session results';

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible={visible}
    >
      <SheetSafeArea>
        <View className="flex-1 bg-page">
          <View className="flex-row items-center justify-between border-b border-border px-4 py-4">
            <View className="flex-1 gap-1">
              {raceName ? (
                <View className="flex-row items-center gap-2">
                  <FlagImage raceSlug={raceSlug} />
                  <Text className="text-muted text-xs font-medium">
                    {raceName}
                  </Text>
                </View>
              ) : null}
              <Text className="text-foreground text-xl font-bold">{title}</Text>
            </View>
            <Pressable
              accessibilityLabel="Close session results"
              accessibilityRole="button"
              hitSlop={10}
              onPress={onClose}
            >
              <Ionicons color={colors.text} name="close" size={26} />
            </Pressable>
          </View>
          {/* One session has nothing to switch to, and the title names it. */}
          {active && tabs.length > 1 ? (
            <View className="border-b border-border px-4 py-3">
              <SegmentedTabs
                onChange={(tab) => {
                  setSelected(tab);
                  setRemembered({ tab, latest: tabs.at(-1) ?? tab });
                  captureAnalyticsEvent('session_results_tab_selected', {
                    session_type: tab,
                    platform: 'mobile',
                  });
                }}
                options={tabs.map((tab) => ({
                  value: tab,
                  // A sprint weekend with everything published is five tabs,
                  // and "Sprint Quali" wraps at a fifth of a phone's width.
                  label:
                    tab === 'sprint_quali' && tabs.length > 4
                      ? SESSION_LABELS_SHORT.sprint_quali
                      : TAB_LABELS[tab],
                }))}
                value={active}
              />
            </View>
          ) : null}
          <ScrollView
            className="flex-1"
            contentContainerClassName="px-4 pb-10"
            contentInsetAdjustmentBehavior="automatic"
          >
            {rows.map((row, index) => (
              <View key={row.key}>
                {index > 0 ? <View className="h-px bg-border" /> : null}
                <View className="flex-row items-center gap-3 py-3">
                  <Text
                    className="text-muted w-7 text-xs font-semibold"
                    style={mono}
                  >
                    P{row.position}
                  </Text>
                  {/* The same chip as the feed card and the race screen: the code
                    on a sunken fill with the team's 3px bar, or the team fill
                    for a driver the viewer picked. */}
                  <DriverBadge
                    code={row.code}
                    fill="sunken"
                    interactive={false}
                    number={row.number}
                    picked={row.pickedSlot !== undefined}
                    size="md"
                    team={row.team}
                  />
                  <View className="flex-1">
                    <View className="flex-row items-center gap-1.5">
                      <Text
                        className="text-foreground flex-shrink text-sm"
                        numberOfLines={1}
                      >
                        {row.displayName}
                      </Text>
                      {row.isReserve ? (
                        <Text className="text-xs font-semibold text-accent">
                          Reserve
                        </Text>
                      ) : null}
                    </View>
                    {row.detail ? (
                      <Text className="text-muted text-xs" numberOfLines={1}>
                        {row.detail}
                      </Text>
                    ) : null}
                  </View>
                  <View className="items-end">
                    <Text
                      className="text-foreground text-sm font-semibold"
                      style={mono}
                    >
                      {row.figure}
                    </Text>
                    {row.lap ? (
                      <Text className="text-muted text-xs" style={mono}>
                        {row.lap}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </SheetSafeArea>
    </Modal>
  );
}
