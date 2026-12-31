import { READABLE_COLUMN } from '../lib/layout';
import { useLayoutClass } from '../lib/useLayoutClass';
import { useSignInSheet } from '../lib/useSignInSheet';
import { ScrollView, Text, View } from '../tw';
import { nightPanel } from './night/classes';
import { NightTitle } from './ui/Night';
import { PrimaryButton } from './ui/PrimaryButton';
import { GuestCarStand } from './yourCar/CarStand';

type Props = { title: string; description: string };

export function SignInPanel({ title, description }: Props) {
  const openSignIn = useSignInSheet();
  return (
    <View className={`gap-4 p-4 ${nightPanel}`}>
      <View className="gap-1">
        <NightTitle compact>{title}</NightTitle>
        <Text className="text-foreground text-[16px] leading-[22px]">
          {description}
        </Text>
      </View>
      <PrimaryButton
        label="Sign in or create an account"
        onPress={openSignIn}
      />
    </View>
  );
}

/** The panel alone on a phone. A big window parks a car over it. */
export function SignedOutState(props: Props) {
  const big = useLayoutClass() !== 'compact';
  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName={big ? 'grow justify-center gap-6 p-4' : 'p-4'}
      contentContainerStyle={READABLE_COLUMN}
    >
      {big ? <GuestCarStand /> : null}
      <SignInPanel {...props} />
    </ScrollView>
  );
}
