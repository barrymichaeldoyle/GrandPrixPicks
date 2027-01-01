import { READABLE_COLUMN } from '../../lib/layout';
import {
  isClerkAPIResponseError,
  useAuth,
  useClerk,
  useSSO,
} from '@clerk/expo';
import { useSignInWithApple } from '@clerk/expo/apple';
/*
 * `useSignIn` / `useSignUp` come from `@clerk/expo/legacy`.
 *
 * Clerk Core 3 replaced the default exports of these two hooks with a
 * signals API: `useSignIn()` now returns a `SignInSignalValue` with no
 * `isLoaded`, and the create/attempt calls resolve to `{ error }` instead of
 * a resource carrying `status` and `createdSessionId`. Every other Clerk
 * hook kept its shape across the major.
 *
 * The legacy entry point is Clerk's own supported path for exactly this, and
 * it keeps the custom email + SSO flows below behaving identically through
 * the upgrade. Moving them to the signals API is a separate piece of work,
 * worth doing deliberately rather than folding into a package rename.
 */
import { useSignIn, useSignUp } from '@clerk/expo/legacy';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import type { ScrollViewInstance, TextInputInstance } from 'react-native';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NightBackdrop } from '../../components/night/NightBackdrop';
import { NightButton } from '../../components/night/NightButton';
import { BrandMark } from '../../components/ui/BrandMark';
import { SegmentedTabs } from '../../components/ui/SegmentedTabs';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { useLayoutClass } from '../../lib/useLayoutClass';
import type { RootStackParamList } from '../../navigation/types';
import { NightField, NightTitle } from '../../components/ui/Night';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  View,
} from '../../tw';
import { siteUrl } from '../../lib/siteUrl';
import {
  NOT_READY_MESSAGE,
  accountHasNoPassword,
  appleFailedInstantly,
  authFailureReason,
  clerkMessage,
  closedAuthBrowser,
  emailCodeFirstFactor,
  emailCodeSecondFactor,
  isAlreadySignedInError,
  needsUsernameOnly,
  unfinishedAuthMessage,
} from './signInMessages';
import {
  AuthField,
  FormError,
  GoogleLogo,
  PrimaryButton,
  TextLink,
} from './SignInParts';
import { CodeStep, NewPasswordStep, UsernameStep } from './SignInSteps';

WebBrowser.maybeCompleteAuthSession();

type Mode = 'signIn' | 'signUp';

const MODES = [
  { value: 'signIn', label: 'Sign in' },
  { value: 'signUp', label: 'Sign up' },
] as const;

type Screen =
  | 'auth'
  | 'verify'
  | 'signInCode'
  | 'resetCode'
  | 'newPassword'
  | 'username';

type PendingSignUp = NonNullable<ReturnType<typeof useSignUp>['signUp']>;

export function SignInScreen() {
  const insets = useSafeAreaInsets();
  // The Duo's side strip would cut the lit header short, so it counts as big.
  const big = useLayoutClass() !== 'compact' || insets.right > 0;
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { startSSOFlow } = useSSO();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const clerk = useClerk();
  const { isLoaded: authLoaded, isSignedIn, sessionId } = useAuth();
  const { signIn, isLoaded: signInLoaded } = useSignIn();
  const { signUp, isLoaded: signUpLoaded } = useSignUp();

  const [mode, setMode] = useState<Mode>('signIn');
  const [screen, setScreen] = useState<Screen>('auth');

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A first-time Apple or Google sign-up that Clerk created but cannot finish
  // until it has a username, which this instance requires. Without this step
  // the sheet closed, nothing happened, and every retry did the same.
  const [pendingSignUp, setPendingSignUp] = useState<PendingSignUp | null>(
    null,
  );
  // Where Clerk sent the sign-in code (masked), for "We sent a code to ...".
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  // Whether that code is the sign-in itself, or the check after a password.
  const [codeIsSignIn, setCodeIsSignIn] = useState(false);

  /**
   * Whether Clerk's sign-in/sign-up resources are usable yet.
   *
   * Every handler on this screen used to open with `if (!signInLoaded) return`
   * and Clerk's own `startSSOFlow` does the same internally, so when the client
   * resource never arrived, all five buttons swallowed the tap: no browser, no
   * spinner, no message, and no network request. A dead button is
   * indistinguishable from a broken app, so nothing here fails silently any
   * more — the controls go inert and say why, and a handler reached in that
   * state reports it.
   */
  const authReady = signInLoaded && signUpLoaded && !!signIn && !!signUp;

  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  // The form sits at the bottom of the sheet, so the keyboard covered every
  // field below the one focused (and the submit button). Scroll to the end
  // once the keyboard has shrunk the view.
  function revealForm() {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
  }

  // Android's keyboard is often still opening 250ms after the focus, so there
  // the first scroll had nowhere to go. Scroll again once it is up.
  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const subscription = Keyboard.addListener('keyboardDidShow', () => {
      timer = setTimeout(
        () => scrollRef.current?.scrollToEnd({ animated: true }),
        100,
      );
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);
  const confirmPasswordRef = useRef<TextInputInstance>(null);
  const codeRef = useRef<TextInputInstance>(null);

  // The sheet is a route, not a gate. Successful auth used to leave it up:
  // `setActive` flipped the session and every handler just `return`ed. Pop
  // the moment there is a session so a signed-in viewer cannot stay here.
  useEffect(() => {
    if (!isSignedIn) {
      return;
    }
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate('Tabs');
  }, [isSignedIn, navigation]);

  // Recovery for the case where Clerk has a session resource on the device
  // but `setActive` never fired (e.g. OAuth flow returned a session and then
  // threw before activating it). Without this, the user sees "You're already
  // signed in" on every subsequent attempt because client.signIn is non-empty
  // while useAuth().isSignedIn is still false.
  useEffect(() => {
    if (!authLoaded || isSignedIn) {
      return;
    }
    const sessions = clerk.client?.sessions ?? [];
    const active = sessions.find((s) => s.status === 'active');
    if (active && clerk.setActive) {
      void clerk.setActive({ session: active.id }).catch(() => {
        // If activation fails, clear the stuck state so the user can retry.
        void clerk.signOut().catch(() => {});
      });
    }
  }, [authLoaded, isSignedIn, sessionId, clerk]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword('');
    setConfirmPassword('');
  }

  async function clearStuckSession() {
    try {
      await clerk.signOut();
      setError(null);
    } catch (err) {
      setError(
        clerkMessage(err, 'Sign-in didn’t work. Close the app and try again.'),
      );
    }
  }

  // ── OAuth ──────────────────────────────────────────────────────────────────

  /**
   * Native Sign in with Apple on iOS: the system sheet, Face ID, no browser.
   * The web OAuth flow it replaces opened appleid.apple.com in a browser
   * session and asked for the Apple ID password, which App Review treats as a
   * worse experience than the platform sheet (and which a reviewer notices).
   * Android has no native Apple sheet, so it keeps the browser flow.
   */
  async function handleApple() {
    if (Platform.OS !== 'ios') {
      await handleSSO('oauth_apple');
      return;
    }
    if (!authReady) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    setError(null);
    captureAnalyticsEvent('auth_started', { method: 'apple' });
    setLoading(true);
    const startedAt = Date.now();
    try {
      const {
        createdSessionId,
        setActive,
        signUp: appleSignUp,
      } = await startAppleAuthenticationFlow();
      if (createdSessionId) {
        await (setActive ?? clerk.setActive)({ session: createdSessionId });
        captureAnalyticsEvent('auth_completed', { method: 'apple' });
      } else if (needsUsernameOnly(appleSignUp)) {
        askForUsername(appleSignUp!);
      } else if (appleSignUp?.status === 'missing_requirements') {
        setError(unfinishedAuthMessage(appleSignUp.status));
      }
      // Otherwise no session and no throw is a cancelled sheet: say nothing.
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        await clearStuckSession();
        setError('Sign-in didn’t work. Try again.');
        return;
      }
      // Clerk rejected Apple's token, which is what happens until the iOS
      // app is registered under Native applications in the Clerk dashboard
      // (bundle ID + team ID). Fall back to the browser flow rather than
      // leave Apple sign-in broken.
      if (isClerkAPIResponseError(err)) {
        console.warn('[auth] native Apple rejected, using browser flow', err);
        setLoading(false);
        await handleSSO('oauth_apple');
        return;
      }
      const failedInstantly = appleFailedInstantly(err, Date.now() - startedAt);
      console.warn('[auth] native Apple flow failed', err);
      captureAnalyticsEvent('auth_failed', {
        method: 'apple',
        reason: authFailureReason(err),
      });
      if (failedInstantly) {
        setLoading(false);
        await handleSSO('oauth_apple');
        return;
      }
      // expo-apple-authentication's errors carry a code and a Swift file
      // path in the message; neither belongs on screen. "Unknown" is also what
      // iOS returns when the device has no Apple Account and the player
      // closes the prompt to add one.
      const code =
        err && typeof err === 'object' && 'code' in err ? err.code : null;
      setError(
        typeof code === 'string' && code.startsWith('ERR_REQUEST')
          ? 'Apple sign-in didn’t finish. Try again.'
          : clerkMessage(err, 'Apple sign-in didn’t work. Try again.'),
      );
    } finally {
      setLoading(false);
    }
  }

  function askForUsername(signUpToFinish: PendingSignUp) {
    setPendingSignUp(signUpToFinish);
    setUsername('');
    setError(null);
    setScreen('username');
  }

  async function handleChooseUsername() {
    if (!pendingSignUp) {
      setScreen('auth');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await pendingSignUp.update({ username: username.trim() });
      if (result.status === 'complete' && result.createdSessionId) {
        await clerk.setActive({ session: result.createdSessionId });
        captureAnalyticsEvent('auth_completed', { method: 'social_sign_up' });
        setPendingSignUp(null);
      } else {
        setError(unfinishedAuthMessage(result.status));
      }
    } catch (err) {
      setError(clerkMessage(err, 'Your username wasn’t saved. Try again.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleSSO(strategy: 'oauth_google' | 'oauth_apple') {
    if (!authReady) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    setError(null);
    const method = strategy === 'oauth_apple' ? 'apple' : 'google';
    captureAnalyticsEvent('auth_started', { method });
    setLoading(true);
    try {
      const {
        createdSessionId,
        signIn: ssoSignIn,
        signUp: ssoSignUp,
        authSessionResult,
      } = await startSSOFlow({
        strategy,
        // `sso-callback` is Clerk's own default path, and the path matters:
        // a bare `grandprixpicks://` redirect collides with the deep-link
        // prefix React Navigation already claims in `navigation/linking.ts`.
        redirectUrl: AuthSession.makeRedirectUri({ path: 'sso-callback' }),
      });
      if (createdSessionId) {
        await clerk.setActive({ session: createdSessionId });
        captureAnalyticsEvent('auth_completed', { method });
        return;
      }
      // Before any status: a closed browser leaves Clerk's sign-in unfinished,
      // and its status would read as a failure.
      if (closedAuthBrowser(authSessionResult)) {
        return;
      }
      // No session, and no throw. That is a sign-in that needs more steps (2FA,
      // more info), or Clerk's own internal `isLoaded` guard bailing before it
      // made a request. Both have to say something.
      if (needsUsernameOnly(ssoSignUp)) {
        askForUsername(ssoSignUp!);
        return;
      }
      if (ssoSignUp?.status === 'missing_requirements') {
        setError(unfinishedAuthMessage(ssoSignUp.status));
        return;
      }
      const status = ssoSignIn?.status ?? null;
      if (status && status !== 'complete') {
        captureAnalyticsEvent('auth_failed', { method, reason: status });
        setError(unfinishedAuthMessage(status));
      } else {
        captureAnalyticsEvent('auth_failed', {
          method,
          reason: `no_session_${authSessionResult?.type ?? 'none'}`,
        });
        setError('Sign-in didn’t finish. Try again.');
      }
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        // Clerk has a session on the device that never got activated. Clear
        // it so the next tap starts fresh.
        await clearStuckSession();
        setError('Sign-in didn’t work. Try again.');
        return;
      }
      // Log the full error so we can see what's actually going wrong.
      console.warn(`[auth] ${strategy} flow failed`, err);
      captureAnalyticsEvent('auth_failed', {
        method,
        reason: authFailureReason(err),
      });
      setError(
        clerkMessage(
          err,
          strategy === 'oauth_google'
            ? 'Google sign-in didn’t work. Try again.'
            : 'Apple sign-in didn’t work. Try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  // ── Email sign-in ──────────────────────────────────────────────────────────

  async function handleSignIn() {
    if (!signInLoaded || !signIn) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    setError(null);
    setLoading(true);
    captureAnalyticsEvent('auth_started', { method: 'email_sign_in' });
    try {
      const result = await signIn.create({
        identifier: email.trim(),
        password,
      });
      if (result.status === 'complete') {
        await clerk.setActive({ session: result.createdSessionId });
        captureAnalyticsEvent('auth_completed', { method: 'email_sign_in' });
        return;
      }
      // Right password, new device (or email two-step): Clerk wants a code
      // sent to the account's email before it hands over a session.
      const factor = emailCodeSecondFactor(
        result.status,
        result.supportedSecondFactors,
      );
      if (factor) {
        await result.prepareSecondFactor({
          strategy: 'email_code',
          emailAddressId: factor.emailAddressId,
        });
        captureAnalyticsEvent('auth_code_sent', {
          method: 'email_sign_in',
          reason: result.status,
        });
        setCode('');
        setCodeIsSignIn(false);
        setCodeSentTo(factor.safeIdentifier ?? null);
        setScreen('signInCode');
        return;
      }
      captureAnalyticsEvent('auth_failed', {
        method: 'email_sign_in',
        reason: result.status ?? 'no_status',
      });
      setError(unfinishedAuthMessage(result.status));
    } catch (err) {
      captureAnalyticsEvent('auth_failed', {
        method: 'email_sign_in',
        reason: authFailureReason(err),
      });
      if (isAlreadySignedInError(err)) {
        await clearStuckSession();
        setError('Sign-in didn’t work. Try again.');
      } else if (accountHasNoPassword(err)) {
        // Made on the web with an emailed code: send one rather than refuse.
        await handleEmailCode();
      } else {
        setError(clerkMessage(err, 'Sign-in didn’t work. Try again.'));
      }
    } finally {
      setLoading(false);
    }
  }

  /** Sign in with an emailed code and no password. Also resends that code. */
  async function handleEmailCode() {
    if (!signInLoaded || !signIn) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    if (!email.trim()) {
      setError('Enter your email first.');
      return;
    }
    setError(null);
    setLoading(true);
    captureAnalyticsEvent('auth_started', { method: 'email_code_sign_in' });
    try {
      const attempt = await signIn.create({ identifier: email.trim() });
      const factor = emailCodeFirstFactor(attempt.supportedFirstFactors);
      if (!factor) {
        captureAnalyticsEvent('auth_failed', {
          method: 'email_code_sign_in',
          reason: 'no_email_code',
        });
        setError('This account can’t sign in with a code. Use your password.');
        return;
      }
      await attempt.prepareFirstFactor({
        strategy: 'email_code',
        emailAddressId: factor.emailAddressId,
      });
      captureAnalyticsEvent('auth_code_sent', { method: 'email_code_sign_in' });
      setCode('');
      setCodeIsSignIn(true);
      setCodeSentTo(factor.safeIdentifier ?? email.trim());
      setScreen('signInCode');
    } catch (err) {
      captureAnalyticsEvent('auth_failed', {
        method: 'email_code_sign_in',
        reason: authFailureReason(err),
      });
      if (isAlreadySignedInError(err)) {
        await clearStuckSession();
        setError('Sign-in didn’t work. Try again.');
      } else {
        setError(clerkMessage(err, 'We couldn’t send a code. Try again.'));
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSignInCode() {
    const method = codeIsSignIn ? 'email_code_sign_in' : 'email_sign_in';
    if (!signInLoaded || !signIn) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const attempt = { strategy: 'email_code', code } as const;
      const result = codeIsSignIn
        ? await signIn.attemptFirstFactor(attempt)
        : await signIn.attemptSecondFactor(attempt);
      if (result.status === 'complete') {
        await clerk.setActive({ session: result.createdSessionId });
        captureAnalyticsEvent('auth_completed', { method });
      } else {
        captureAnalyticsEvent('auth_failed', {
          method,
          reason: `code_${result.status ?? 'no_status'}`,
        });
        setError(unfinishedAuthMessage(result.status));
      }
    } catch (err) {
      captureAnalyticsEvent('auth_failed', {
        method,
        reason: `code_${authFailureReason(err)}`,
      });
      setError(
        clerkMessage(err, 'That code didn’t work. Check it and try again.'),
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResendSignInCode() {
    if (!signInLoaded || !signIn) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    const factor = emailCodeSecondFactor(
      signIn.status,
      signIn.supportedSecondFactors,
    );
    if (!factor) {
      setScreen('auth');
      setError('Sign-in didn’t finish. Try again.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signIn.prepareSecondFactor({
        strategy: 'email_code',
        emailAddressId: factor.emailAddressId,
      });
      setCode('');
    } catch (err) {
      setError(clerkMessage(err, 'We couldn’t send a new code. Try again.'));
    } finally {
      setLoading(false);
    }
  }

  // ── Email sign-up ──────────────────────────────────────────────────────────

  async function handleSignUp() {
    if (!signUpLoaded || !signUp) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    setError(null);
    setLoading(true);
    captureAnalyticsEvent('auth_started', { method: 'email_sign_up' });
    try {
      await signUp.create({
        emailAddress: email.trim(),
        password,
        username: username.trim(),
      });
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setScreen('verify');
    } catch (err) {
      captureAnalyticsEvent('auth_failed', {
        method: 'email_sign_up',
        reason: authFailureReason(err),
      });
      if (isAlreadySignedInError(err)) {
        await clearStuckSession();
        setError('Sign-up didn’t work. Try again.');
      } else {
        setError(clerkMessage(err, 'Sign-up didn’t work. Try again.'));
      }
    } finally {
      setLoading(false);
    }
  }

  // ── Password reset ────────────────────────────────────────────────────────

  async function handleForgotPassword() {
    if (!signInLoaded || !signIn) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    if (!email.trim()) {
      setError('Enter your email first.');
      return;
    }
    setError(null);
    setLoading(true);
    captureAnalyticsEvent('auth_started', { method: 'password_reset' });
    try {
      await signIn.create({
        identifier: email.trim(),
        strategy: 'reset_password_email_code',
      });
      setCode('');
      setPassword('');
      setConfirmPassword('');
      setScreen('resetCode');
    } catch (err) {
      captureAnalyticsEvent('auth_failed', {
        method: 'password_reset',
        reason: authFailureReason(err),
      });
      setError(clerkMessage(err, 'We couldn’t send a code. Try again.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleResetCode() {
    if (!signInLoaded || !signIn) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await signIn.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code,
      });
      if (result.status === 'needs_new_password') {
        setScreen('newPassword');
      } else {
        setError('That code didn’t work. Ask for a new one.');
      }
    } catch (err) {
      setError(
        clerkMessage(err, 'That code didn’t work. Check it and try again.'),
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword() {
    if (!signInLoaded || !signIn) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await signIn.resetPassword({ password });
      if (result.status === 'complete' && result.createdSessionId) {
        await clerk.setActive({ session: result.createdSessionId });
        captureAnalyticsEvent('auth_completed', { method: 'password_reset' });
      } else {
        setError('Password was reset. Sign in with your new password.');
        setScreen('auth');
      }
    } catch (err) {
      captureAnalyticsEvent('auth_failed', {
        method: 'password_reset',
        reason: authFailureReason(err),
      });
      setError(clerkMessage(err, 'Your password wasn’t changed. Try again.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify() {
    if (!signUpLoaded || !signUp) {
      setError(NOT_READY_MESSAGE);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await signUp.attemptEmailAddressVerification({ code });
      if (result.status === 'complete') {
        await clerk.setActive({ session: result.createdSessionId });
        captureAnalyticsEvent('auth_completed', { method: 'email_sign_up' });
      } else {
        captureAnalyticsEvent('auth_failed', {
          method: 'email_sign_up',
          reason: result.status ?? 'no_status',
        });
        setError(unfinishedAuthMessage(result.status));
      }
    } catch (err) {
      if (isAlreadySignedInError(err)) {
        await clearStuckSession();
        setError('Sign-up didn’t work. Try again.');
      } else {
        setError(
          clerkMessage(err, 'That code didn’t work. Check it and try again.'),
        );
      }
    } finally {
      setLoading(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  if (isSignedIn) {
    return <View className="flex-1 bg-page" />;
  }

  const isSignUp = mode === 'signUp';
  const canSubmit =
    authReady &&
    !!email &&
    !!password &&
    (!isSignUp || username.trim().length >= 4) &&
    !loading;

  const canUseSocial = authReady && !loading;

  return (
    <View
      className="flex-1 bg-page"
      // A modal route is a card below the status bar on iOS and full screen on
      // Android, where Close would draw under the clock.
      style={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingTop: Platform.OS === 'android' ? insets.top : 0,
      }}
    >
      {/* A phone fits the form and lights only the strip over it. */}
      {big ? <NightBackdrop lamps={false} variant="quiet" /> : null}
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          contentContainerClassName="grow"
          contentContainerStyle={READABLE_COLUMN}
          keyboardShouldPersistTaps="handled"
          ref={scrollRef}
        >
          <View className="flex-row items-center gap-3 px-4 py-4">
            {big ? null : <NightField />}
            <BrandMark size={40} />
            <View className="min-w-0 flex-1">
              <NightTitle compact>Grand Prix Picks</NightTitle>
            </View>
            <NightButton
              accessibilityLabel="Close"
              icon="close"
              onPress={() => {
                if (navigation.canGoBack()) {
                  navigation.goBack();
                  return;
                }
                navigation.navigate('Tabs');
              }}
              size="sm"
              tone="dark"
            />
          </View>
          <View
            className={
              big
                ? 'grow justify-center gap-4 px-5 pt-6 pb-40'
                : 'gap-3 border-t-4 border-ink px-5 pt-6 pb-12'
            }
          >
            {screen === 'verify' ||
            screen === 'signInCode' ||
            screen === 'resetCode' ? (
              <CodeStep
                code={code}
                email={
                  screen === 'signInCode' ? (codeSentTo ?? 'your email') : email
                }
                error={error}
                inputRef={codeRef}
                loading={loading}
                onBack={() => {
                  setScreen('auth');
                  setCode('');
                  setError(null);
                }}
                onChangeCode={(value) => {
                  setCode(value);
                  setError(null);
                }}
                onResend={
                  screen === 'resetCode'
                    ? () => void handleForgotPassword()
                    : screen === 'signInCode'
                      ? () =>
                          void (codeIsSignIn
                            ? handleEmailCode()
                            : handleResendSignInCode())
                      : undefined
                }
                onSubmit={() =>
                  void (screen === 'verify'
                    ? handleVerify()
                    : screen === 'signInCode'
                      ? handleSignInCode()
                      : handleResetCode())
                }
                submitLabel={
                  screen === 'verify'
                    ? 'Verify email'
                    : screen === 'signInCode'
                      ? 'Sign in'
                      : 'Continue'
                }
              />
            ) : screen === 'username' ? (
              <UsernameStep
                error={error}
                loading={loading}
                onChangeUsername={(value) => {
                  setUsername(value);
                  setError(null);
                }}
                onSubmit={() => void handleChooseUsername()}
                username={username}
              />
            ) : screen === 'newPassword' ? (
              <NewPasswordStep
                confirmPassword={confirmPassword}
                confirmRef={confirmPasswordRef}
                error={error}
                loading={loading}
                onChangeConfirmPassword={(value) => {
                  setConfirmPassword(value);
                  setError(null);
                }}
                onChangePassword={(value) => {
                  setPassword(value);
                  setError(null);
                }}
                onSubmit={() => void handleResetPassword()}
                password={password}
              />
            ) : (
              /* ── Sign in / Sign up ── */
              <>
                <View className="mb-1">
                  <SegmentedTabs
                    onChange={switchMode}
                    options={MODES}
                    value={mode}
                  />
                </View>

                {!authReady ? (
                  <Text className="text-muted pb-1 text-center text-[15px]">
                    {NOT_READY_MESSAGE}
                  </Text>
                ) : null}

                {/* OAuth */}
                {Platform.OS === 'ios' ? (
                  // Apple's own button, so its mark and wording are always the
                  // approved ones. It cannot be disabled, so its box is.
                  <View
                    className={canUseSocial ? '' : 'opacity-50'}
                    pointerEvents={canUseSocial ? 'auto' : 'none'}
                  >
                    <AppleAuthenticationButton
                      buttonStyle={AppleAuthenticationButtonStyle.WHITE}
                      buttonType={
                        isSignUp
                          ? AppleAuthenticationButtonType.SIGN_UP
                          : AppleAuthenticationButtonType.SIGN_IN
                      }
                      cornerRadius={16}
                      // The native button keeps the wording it was made with.
                      key={mode}
                      onPress={() => void handleApple()}
                      style={{ height: 52, width: '100%' }}
                    />
                  </View>
                ) : null}
                <Pressable
                  accessibilityLabel={
                    isSignUp ? 'Sign up with Google' : 'Sign in with Google'
                  }
                  accessibilityRole="button"
                  className={`min-h-[52px] flex-row items-center justify-center gap-3 rounded-[16px] bg-white ${
                    authReady
                      ? 'active:opacity-80'
                      : 'opacity-50 active:opacity-50'
                  }`}
                  disabled={!authReady || loading}
                  onPress={() => void handleSSO('oauth_google')}
                >
                  <GoogleLogo />
                  <Text className="text-[19px] font-semibold text-[#1f1f1f]">
                    {isSignUp ? 'Sign up with Google' : 'Sign in with Google'}
                  </Text>
                </Pressable>

                <Text className="text-muted text-center text-[16px] font-bold">
                  or
                </Text>

                {/* Email / password */}
                {isSignUp ? (
                  <AuthField
                    accessibilityLabel="Username"
                    autoCapitalize="none"
                    autoComplete="username-new"
                    autoCorrect={false}
                    onChangeText={(value) => {
                      setUsername(value);
                      setError(null);
                    }}
                    onFocus={revealForm}
                    onSubmitEditing={() => emailRef.current?.focus()}
                    submitBehavior="submit"
                    placeholder="Username"
                    returnKeyType="next"
                    value={username}
                  />
                ) : null}
                <AuthField
                  accessibilityLabel="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  spellCheck={false}
                  keyboardType="email-address"
                  onChangeText={(v) => {
                    setEmail(v);
                    setError(null);
                  }}
                  onFocus={revealForm}
                  onSubmitEditing={() => {
                    passwordRef.current?.focus();
                  }}
                  inputRef={emailRef}
                  placeholder="Email"
                  returnKeyType="next"
                  // Keep the keyboard up while focus moves to the password.
                  submitBehavior="submit"
                  value={email}
                />
                <AuthField
                  accessibilityLabel="Password"
                  autoComplete={isSignUp ? 'new-password' : 'password'}
                  onChangeText={(v) => {
                    setPassword(v);
                    setError(null);
                  }}
                  onFocus={revealForm}
                  onSubmitEditing={() => {
                    void (isSignUp ? handleSignUp() : handleSignIn());
                  }}
                  inputRef={passwordRef}
                  placeholder="Password"
                  returnKeyType="go"
                  secureTextEntry
                  value={password}
                />
                {!isSignUp ? (
                  <View className="flex-row flex-wrap justify-between gap-x-4">
                    <TextLink
                      disabled={loading || !authReady}
                      label="Email me a code"
                      onPress={() => void handleEmailCode()}
                    />
                    <TextLink
                      disabled={loading}
                      label="Forgot password?"
                      onPress={() => void handleForgotPassword()}
                    />
                  </View>
                ) : null}
                <PrimaryButton
                  enabled={canSubmit}
                  label={
                    loading
                      ? isSignUp
                        ? 'Creating account…'
                        : 'Signing in…'
                      : isSignUp
                        ? 'Create account'
                        : 'Sign in'
                  }
                  onPress={() =>
                    void (isSignUp ? handleSignUp() : handleSignIn())
                  }
                />

                <FormError message={error} />

                {isSignUp ? <View nativeID="clerk-captcha" /> : null}

                <Text className="text-muted -mb-2 pt-3 text-center text-[14px]">
                  By continuing you agree to our
                </Text>
                <Text className="text-muted text-center text-[14px]">
                  <Text
                    className="text-[14px] font-bold text-accent underline"
                    onPress={() =>
                      void WebBrowser.openBrowserAsync(siteUrl('/terms'))
                    }
                  >
                    Terms of Service
                  </Text>
                  {' and '}
                  <Text
                    className="text-[14px] font-bold text-accent underline"
                    onPress={() =>
                      void WebBrowser.openBrowserAsync(siteUrl('/privacy'))
                    }
                  >
                    Privacy Policy
                  </Text>
                </Text>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
