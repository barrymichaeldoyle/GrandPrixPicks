import { SignInPrompt } from '@/components/SignInPrompt';

export function SignInRequired() {
  return (
    <SignInPrompt
      eyebrow="Settings"
      title="Your settings"
      description="Change your name, time zone and notifications."
      behind={[
        'Display name and avatar',
        'Time zone and locale for session times',
        'Email and push notification preferences',
      ]}
    />
  );
}
