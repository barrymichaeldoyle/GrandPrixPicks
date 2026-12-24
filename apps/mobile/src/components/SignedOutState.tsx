import { READABLE_COLUMN } from '../lib/layout';
import { useSignInSheet } from '../lib/useSignInSheet';
import { ScrollView, Text, View } from '../tw';
import { PrimaryButton } from './ui/PrimaryButton';

type Props = { title: string; description: string };

export function SignInPanel({ title, description }: Props) {
  const openSignIn = useSignInSheet();
  return (
    <View className="gap-4 bg-broadcast-row p-4">
      <View className="gap-1">
        <Text
          accessibilityRole="header"
          className="text-foreground text-lg font-bold"
        >
          {title}
        </Text>
        <Text className="text-muted text-sm leading-5">{description}</Text>
      </View>
      <PrimaryButton
        label="Sign in or create an account"
        onPress={openSignIn}
      />
    </View>
  );
}

export function SignedOutState(props: Props) {
  return (
    <ScrollView
      className="flex-1 bg-page"
      contentContainerClassName="p-4"
      contentContainerStyle={READABLE_COLUMN}
    >
      <SignInPanel {...props} />
    </ScrollView>
  );
}
