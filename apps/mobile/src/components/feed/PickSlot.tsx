import type { DriverIdentity } from '../ui/DriverCard';
import { hasDriverDetail } from '../ui/DriverCard';
import { useDriverCard } from '../../providers/DriverCardProvider';
import { Pressable, View } from '../../tw';
import { CodePlate } from '../night/CodePlate';
import { PointsBall } from '../night/PointsBall';

/** Five share a phone's width, so a plate is as narrow as its slot. */
const PLATE = { minWidth: 0, paddingHorizontal: 0 } as const;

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
      : `P${predictedPosition}: ${label}, ${points} ${points === 1 ? 'point' : 'points'}`;

  return (
    <DriverPress
      accessibilityLabel={pointsLabel}
      className="min-h-11 min-w-0 flex-1 items-stretch"
      driver={{ code, team, displayName, number, nationality }}
    >
      <CodePlate code={code} style={PLATE} team={team} />
      {points !== undefined ? (
        <PointsBall
          points={points}
          size="sm"
          style={{ alignSelf: 'center', marginTop: -6, zIndex: 1 }}
        />
      ) : null}
    </DriverPress>
  );
}

/**
 * The published finishing position, above the players' picks.
 *
 * No points ball: one under this row would read as a score.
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
      className="min-w-0 flex-1 items-stretch"
      driver={{ code, team, displayName, number, nationality }}
    >
      <CodePlate code={code} size="md" style={PLATE} team={team} />
    </DriverPress>
  );
}

/** Empty slot, so a partial set of picks still lines up with the result row. */
export function EmptySlot() {
  return (
    <View
      accessibilityElementsHidden
      className="h-[35px] min-w-0 flex-1 rounded-[10px] border-[3px] border-ink bg-panel-deep"
      importantForAccessibility="no"
    />
  );
}
