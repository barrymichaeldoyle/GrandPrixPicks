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
          Your picks are saved on this phone
        </Text>
        <Text className="text-foreground text-[15px] leading-[20px]">
          {lockLabel
            ? `They only count once you sign in, before this session locks on ${lockLabel}.`
            : 'They only count once you sign in, before the session locks.'}
        </Text>
      </View>
      <NightButton
        accessibilityLabel="Sign in so your picks count"
        label="Sign in so they count"
        onPress={onSignIn}
      />
    </View>
  );
}
