import { SignInPanel } from '../SignedOutState';

export function SignedOutHomePanel() {
  return (
    <SignInPanel
      title="Save your picks"
      description="Sign in and submit your picks before the session locks to score points."
    />
  );
}
