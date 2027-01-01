import { SignInPanel } from '../SignedOutState';

export function SignedOutHomePanel() {
  return (
    <SignInPanel
      title="Sign in to score points"
      description="You can pick first. Sign in before the session locks."
    />
  );
}
