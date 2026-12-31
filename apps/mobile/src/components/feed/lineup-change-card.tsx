import { shortRaceName } from '../../lib/raceNames';
import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';
import { CodePlate } from '../night/CodePlate';
import { Ionicons } from '../ui/Ionicons';
import { feedPanel } from './FeedPanel';
import { formatRelativeTime } from './helpers';
import type { FeedEvent } from './types';

/** A driver-seat change, with its own panel only outside a news run. */
export function LineupChangeCard({
  event,
  grouped = false,
}: {
  event: FeedEvent;
  grouped?: boolean;
}) {
  return (
    <View className={`gap-2.5 px-3 py-3 ${grouped ? '' : feedPanel}`}>
      <View className="flex-row items-start gap-2">
        <Text className="text-foreground flex-1 text-[17px] leading-[21px] font-black">
          {event.raceName
            ? `New line-up from the ${shortRaceName(event.raceName)}`
            : 'The line-up has changed'}
        </Text>
        <Text className="text-muted text-[14px]">
          {formatRelativeTime(event.createdAt)}
        </Text>
      </View>
      {(event.seatMoves ?? []).map((move) => (
        <View
          accessibilityLabel={
            move.outDriverName
              ? `${move.team}: ${move.inDriverName} in for ${move.outDriverName}`
              : `${move.team}: ${move.inDriverName}`
          }
          accessible
          className="flex-row items-center gap-2"
          key={`${move.team}-${move.inDriverCode}`}
        >
          {move.outDriverCode ? (
            <>
              <CodePlate
                code={move.outDriverCode}
                style={{ opacity: 0.45 }}
                team={move.team}
              />
              <Ionicons
                color={colors.textMuted}
                name="arrow-forward"
                size={18}
              />
            </>
          ) : null}
          <CodePlate code={move.inDriverCode} team={move.team} />
          <Text
            className="text-foreground min-w-0 flex-1 text-[16px] font-bold"
            numberOfLines={2}
          >
            {move.inDriverName}
          </Text>
        </View>
      ))}
      {event.lineupNote ? (
        <Text className="text-foreground text-[16px] leading-[23px]">
          {event.lineupNote}
        </Text>
      ) : null}
    </View>
  );
}
