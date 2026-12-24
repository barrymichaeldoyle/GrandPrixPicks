import type { DriverIdentity } from '../ui/DriverCard';
import { hasDriverDetail } from '../ui/DriverCard';
import { pickScoreBandClass } from '../../lib/pickScoreBand';
import { getTeamColor } from '../../lib/teamColors';
import { useDriverCard } from '../../providers/DriverCardProvider';
import { useTypography } from '../../theme/typography';
import { Pressable, Text, View } from '../../tw';

function TeamDot({ team }: { team?: string | null }) {
  return (
    <View
      className="h-1.5 w-1.5 rounded-full"
      style={{ backgroundColor: getTeamColor(team) }}
    />
  );
}

function DriverCode({ code, size }: { code: string; size: 'pick' | 'result' }) {
  const { numeralFontFamily } = useTypography();
  return (
    <Text
      className={`uppercase ${
        size === 'result'
          ? 'text-foreground text-[13px] font-semibold'
          : 'text-foreground text-xs'
      }`}
      numberOfLines={1}
      style={numeralFontFamily ? { fontFamily: numeralFontFamily } : undefined}
    >
      {code}
    </Text>
  );
}

/**
 * Opens the driver card when the chip has something to say beyond its code.
 *
 * A plain `View` when it does not: a cell that lifts a finger and shows nothing
 * teaches people the taps do not work, which costs more than the one chip.
 */
function DriverPress({
  driver,
  accessibilityLabel,
  className,
  children,
}: {
  driver: DriverIdentity;
  accessibilityLabel: string;
  className: string;
  children: React.ReactNode;
}) {
  const { showDriver } = useDriverCard();

  if (!hasDriverDetail(driver)) {
    return (
      <View accessibilityLabel={accessibilityLabel} className={className}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityHint="Shows the driver's number, name and team"
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      className={className}
      onPress={() => showDriver(driver)}
    >
      {children}
    </Pressable>
  );
}

/** A player's pick in one of the five slots, with the points earned. */
export function PickSlot({
  code,
  team,
  displayName,
  number,
  nationality,
  points,
  predictedPosition,
}: {
  code: string;
  team?: string | null;
  displayName?: string | null;
  number?: number | null;
  nationality?: string | null;
  points?: number;
  predictedPosition: number;
}) {
  const label = displayName ?? code;
  const pointsLabel =
    points === undefined
      ? `P${predictedPosition}: ${label}`
      : `P${predictedPosition}: ${label} — ${points} ${points === 1 ? 'point' : 'points'}`;

  return (
    <DriverPress
      accessibilityLabel={pointsLabel}
      className="min-h-11 min-w-0 flex-1 items-center justify-center rounded-sm bg-broadcast-base py-1"
      driver={{ code, team, displayName, number, nationality }}
    >
      <View className="flex-row items-center gap-1">
        <TeamDot team={team} />
        <DriverCode code={code} size="pick" />
      </View>
      {points !== undefined ? (
        <Text className={`text-xs font-bold ${pickScoreBandClass(points)}`}>
          {points > 0 ? `+${points}` : 0}
        </Text>
      ) : null}
    </DriverPress>
  );
}

/**
 * The published finishing position, above the players' picks.
 *
 * Unbanded: a bar under this row would read as a score.
 */
export function ResultSlot({
  code,
  team,
  displayName,
  number,
  nationality,
  position,
}: {
  code: string;
  team?: string | null;
  displayName?: string | null;
  number?: number | null;
  nationality?: string | null;
  position: number;
}) {
  return (
    <DriverPress
      accessibilityLabel={`P${position}: ${displayName ?? code}`}
      className="min-h-11 min-w-0 flex-1 flex-row items-center justify-center gap-1 rounded-sm bg-broadcast-hover"
      driver={{ code, team, displayName, number, nationality }}
    >
      <TeamDot team={team} />
      <DriverCode code={code} size="result" />
    </DriverPress>
  );
}

/** Empty slot, so a partial set of picks still lines up with the result row. */
export function EmptySlot() {
  return (
    <View
      accessibilityElementsHidden
      className="min-h-11 min-w-0 flex-1 rounded-sm border border-dashed border-broadcast-edge"
      importantForAccessibility="no"
    />
  );
}
