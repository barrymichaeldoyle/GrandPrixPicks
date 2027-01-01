import { Text, View } from '../../tw';
import { nightPanel } from '../night/classes';
import { NightButton } from '../night/NightButton';

/**
 * Says plainly what a signed-out card is and is not.
 *
 * Letting somebody build picks before they have an account is only fair if
 * they know the terms: the picks live on this phone until they sign in, and
 * they only count if that happens before the session locks. Leaving that
 * implied would mean a reader who built a card, waited, and quietly scored
 * nothing.
 */
export function SignedOutPicksNotice({
  lockLabel,
  onSignIn,
}: {
  /** Human-readable lock time for the session being edited, if known. */
  lockLabel?: string;
  onSignIn: () => void;
}) {
  return (
    <View className={`gap-3 p-3 ${nightPanel}`}>
      <View className="gap-1">
        <Text className="text-foreground text-[18px] leading-[22px] font-black">
          Your picks are saved on this device
        </Text>
        <Text className="text-foreground text-[15px] leading-[20px]">
          {lockLabel
            ? `Sign in before ${lockLabel} or they won’t count.`
            : 'Sign in before the session locks or they won’t count.'}
        </Text>
      </View>
      <NightButton label="Sign in" onPress={onSignIn} />
    </View>
  );
}
