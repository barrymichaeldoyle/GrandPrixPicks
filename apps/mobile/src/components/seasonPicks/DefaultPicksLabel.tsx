import { Text, View } from '../../tw';

/**
 * Marks picks a session's lock wrote from the player's default picks
 * (`docs/season-picks.md`, "Applied at the lock"), as web's
 * `DefaultPicksLabel` does. One label everywhere a player's own picks are
 * shown, so a pick they did not make is never presented as one they did.
 *
 * Not gated on the announcement: no default is applied before 2027, so
 * nothing shows it until then.
 */
export function DefaultPicksLabel() {
  return (
    <View className="shrink-0 rounded-sm border border-border px-1.5">
      <Text className="text-muted text-xs leading-5 font-medium">
        Default picks
      </Text>
    </View>
  );
}
