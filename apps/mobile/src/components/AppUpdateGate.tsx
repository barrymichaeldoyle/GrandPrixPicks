import * as Application from 'expo-application';
import type { FunctionReturnType } from 'convex/server';
import * as Updates from 'expo-updates';
import { Component, type ReactNode, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import { captureAnalyticsEvent } from '../lib/analytics';
import { isBelowMinimum, shouldReloadBundle } from '../lib/appUpdate';
import { Sentry } from '../lib/sentry';
import { getStoredStringSync, setStoredStringSync } from '../lib/storage';
import { useMobileConfig } from '../providers/mobile-config';
import { Text, View } from '../tw';
import { NightScreen } from './night/NightBackdrop';
import { NightTitle } from './ui/Night';
import { PrimaryButton } from './ui/PrimaryButton';

// Same listings as `site.apps` in apps/web/src/lib/site.ts. Android has no
// store listing: its builds are a beta handed out on Discord.
const UPDATE_URL =
  Platform.OS === 'ios'
    ? 'https://apps.apple.com/app/grand-prix-picks/id6810265048'
    : 'https://discord.com/invite/c7YHSNE4Te';

const RELOADED_FOR_KEY = 'appUpdate.reloadedFor';

/**
 * Enforces `mobileApp.getVersionPolicy`:
 *
 * - An install older than the platform's minimum version sees only an update
 *   screen. The query is live, so raising the minimum reaches open apps too.
 * - A JavaScript bundle published before the reload cut-off fetches the newest
 *   one and reloads straight away, on launch and on return to the foreground.
 *
 * With no answer from the backend (offline, still loading) the app runs as
 * normal: this gate must never be the reason the app does not open.
 */
export function AppUpdateGate({ children }: { children: ReactNode }) {
  const [policy, setPolicy] = useState<VersionPolicy | undefined>(undefined);
  const installed = Application.nativeApplicationVersion;
  const minimum =
    Platform.OS === 'ios'
      ? (policy?.minimumVersion.ios ?? null)
      : Platform.OS === 'android'
        ? (policy?.minimumVersion.android ?? null)
        : null;
  const blocked = isBelowMinimum(installed, minimum);
  const reloadBefore = policy?.reloadBundlesBefore ?? null;
  const reloading = useRef(false);

  useEffect(() => {
    if (blocked) {
      captureAnalyticsEvent('app_update_required', {
        installed_version: installed,
        minimum_version: minimum,
      });
    }
  }, [blocked, installed, minimum]);

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled || reloadBefore === null) {
      return;
    }
    async function reloadIfStale() {
      const alreadyReloadedFor = Number(
        getStoredStringSync(RELOADED_FOR_KEY) ?? NaN,
      );
      if (
        reloading.current ||
        !shouldReloadBundle({
          runningCreatedAt: Updates.createdAt?.getTime() ?? null,
          reloadBefore,
          alreadyReloadedFor: Number.isFinite(alreadyReloadedFor)
            ? alreadyReloadedFor
            : null,
        })
      ) {
        return;
      }
      reloading.current = true;
      try {
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable) {
          return;
        }
        const fetched = await Updates.fetchUpdateAsync();
        if (!fetched.isNew) {
          return;
        }
        // Recorded before the reload: if the newest bundle is still older
        // than the cut-off, the next launch must not reload again.
        setStoredStringSync(RELOADED_FOR_KEY, String(reloadBefore));
        captureAnalyticsEvent('app_update_reloaded');
        await Updates.reloadAsync();
      } catch (error) {
        // No network or no compatible update: the normal next-launch update
        // still applies.
        Sentry.addBreadcrumb({
          category: 'app-update',
          message: 'Immediate update failed',
          data: { error: String(error) },
        });
      } finally {
        reloading.current = false;
      }
    }
    void reloadIfStale();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void reloadIfStale();
      }
    });
    return () => subscription.remove();
  }, [reloadBefore]);

  const reader = (
    <PolicyReaderBoundary>
      <PolicyReader onPolicy={setPolicy} />
    </PolicyReaderBoundary>
  );
  if (!blocked) {
    return (
      <>
        {reader}
        {children}
      </>
    );
  }
  return (
    <NightScreen>
      <View className="flex-1 items-center justify-center gap-4 px-8">
        <NightTitle compact>Update Grand Prix Picks</NightTitle>
        <Text className="text-foreground text-center text-[17px] leading-6">
          This version no longer works. Install the latest one to keep playing.
        </Text>
        <View className="w-full pt-2">
          <PrimaryButton
            icon={null}
            label={
              Platform.OS === 'ios' ? 'Open the App Store' : 'Get the beta'
            }
            onPress={() => {
              captureAnalyticsEvent('app_update_opened');
              void Linking.openURL(UPDATE_URL);
            }}
          />
        </View>
      </View>
      {reader}
    </NightScreen>
  );
}

type VersionPolicy = FunctionReturnType<typeof api.mobileApp.getVersionPolicy>;

/**
 * Reads the policy beside the app rather than around it: a failing query
 * (a backend without the function, a network error surfaced as a throw) is
 * caught by the boundary below and leaves the app untouched.
 */
function PolicyReader({
  onPolicy,
}: {
  onPolicy: (policy: VersionPolicy | undefined) => void;
}) {
  const { convexEnabled } = useMobileConfig();
  const policy = useQuery(
    api.mobileApp.getVersionPolicy,
    convexEnabled ? {} : 'skip',
  );
  useEffect(() => {
    onPolicy(policy);
  }, [onPolicy, policy]);
  return null;
}

class PolicyReaderBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    Sentry.addBreadcrumb({
      category: 'app-update',
      message: 'Version policy query failed',
      data: { error: String(error) },
    });
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
