import { READABLE_COLUMN } from '../lib/layout';
import { Ionicons } from '../components/ui/Ionicons';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert } from 'react-native';

import {
  CHROME_END_PADDING,
  CollapsingChrome,
  TabChrome,
} from '../components/ui/TabChrome';
import { useHideOnScroll } from '../hooks/useHideOnScroll';
import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import { useSignOutWithCleanup } from '../hooks/useSignOutWithCleanup';
import { useIsSignedIn } from '../lib/useIsSignedIn';
import { useSignInSheet } from '../lib/useSignInSheet';
import type { MoreStackParamList } from '../navigation/types';
import { colors } from '../theme/tokens';
import { Pressable, ScrollView, Text, View } from '../tw';
import { siteUrl } from '../lib/siteUrl';

export function MoreScreen() {
  const navigation = useNavigation<NavigationProp<MoreStackParamList>>();
  const signOut = useSignOutWithCleanup();

  const isSignedIn = useIsSignedIn();
  const me = useQuery(api.users.me, isSignedIn ? {} : 'skip');
  const username = me?.username;
  const openSignIn = useSignInSheet();
  const hide = useHideOnScroll();
  const [signingOut, setSigningOut] = useState(false);

  function openOnWeb(path: string) {
    void WebBrowser.openBrowserAsync(siteUrl(path));
  }

  function confirmSignOut() {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { style: 'cancel', text: 'Cancel' },
      {
        onPress: () => {
          // Sign-out clears push tokens and caches first, which takes a
          // couple of seconds with nothing else on screen changing.
          setSigningOut(true);
          void signOut().finally(() => setSigningOut(false));
        },
        style: 'destructive',
        text: 'Sign out',
      },
    ]);
  }

  return (
    <CollapsingChrome
      chrome={<TabChrome title="More" />}
      sheetStyle={hide.sheetStyle}
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-6 p-4"
        contentContainerStyle={{
          ...READABLE_COLUMN,
          paddingBottom: 32 + CHROME_END_PADDING,
        }}
        {...hide.scrollProps}
      >
        <View className="gap-2.5">
          <Text className="text-xs font-bold tracking-wider text-broadcast-muted uppercase">
            Season
          </Text>
          <View>
            <LinkRow
              icon="calendar-outline"
              label="Races"
              onPress={() => navigation.navigate('Races')}
              subtitle="Calendar, session times and results"
            />
            <View className="h-px bg-broadcast-base" />
            <LinkRow
              icon="school-outline"
              label="How to play"
              onPress={() => openOnWeb('/how-to-play')}
              subtitle="Picks, locks and scoring"
            />
          </View>
        </View>

        {isSignedIn ? (
          <View className="gap-2.5">
            <Text className="text-xs font-bold tracking-wider text-broadcast-muted uppercase">
              Account
            </Text>
            <View>
              {username ? (
                <>
                  <LinkRow
                    icon="person-outline"
                    label="Your profile"
                    onPress={() =>
                      navigation.navigate('PublicProfile', { username })
                    }
                    subtitle={`@${username}`}
                  />
                  <View className="h-px bg-broadcast-base" />
                </>
              ) : null}
              <LinkRow
                icon="settings-outline"
                label="Settings"
                onPress={() => navigation.navigate('Settings')}
                subtitle="Profile, notifications, timezone"
              />
            </View>
          </View>
        ) : null}

        <View className="gap-2.5">
          <Text className="text-xs font-bold tracking-wider text-broadcast-muted uppercase">
            Help &amp; legal
          </Text>
          <View>
            <LinkRow
              icon="help-buoy-outline"
              label="Support"
              onPress={() => openOnWeb('/support')}
              subtitle="Get help or report a problem"
            />
            <View className="h-px bg-broadcast-base" />
            <LinkRow
              icon="logo-discord"
              label="Discord"
              onPress={() =>
                void WebBrowser.openBrowserAsync(
                  'https://discord.com/invite/c7YHSNE4Te',
                )
              }
              subtitle="Bugs, ideas, and the Android beta"
            />
            <View className="h-px bg-broadcast-base" />
            <LinkRow
              icon="flag-outline"
              label="Results and penalties"
              onPress={() => openOnWeb('/results-policy')}
              subtitle="Which classification scores"
            />
            <View className="h-px bg-broadcast-base" />
            <LinkRow
              icon="shield-checkmark-outline"
              label="Privacy policy"
              onPress={() => openOnWeb('/privacy')}
              subtitle="How your data is handled"
            />
            <View className="h-px bg-broadcast-base" />
            <LinkRow
              icon="document-text-outline"
              label="Terms of service"
              onPress={() => openOnWeb('/terms')}
              subtitle="The agreement for using the app"
            />
          </View>
        </View>

        {/* Signed out this offered "Sign out", which is both wrong and the
            only route back to an account from here now that the tabs are not
            gated. */}
        {isSignedIn ? (
          <Pressable
            accessibilityLabel="Sign out"
            accessibilityRole="button"
            className="flex-row items-center gap-1.5 self-center py-2 active:opacity-70"
            disabled={signingOut}
            hitSlop={8}
            onPress={confirmSignOut}
          >
            <Ionicons
              color={colors.textMuted}
              name="log-out-outline"
              size={14}
            />
            <Text className="text-muted text-xs font-semibold">
              {signingOut ? 'Signing out…' : 'Sign out'}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityLabel="Sign in or create an account"
            accessibilityRole="button"
            className="self-center rounded-sm bg-accent px-4 py-2.5 active:bg-accent-press"
            onPress={openSignIn}
          >
            <Text className="text-[13px] font-bold text-text-on-accent">
              Sign in or create an account
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </CollapsingChrome>
  );
}

function LinkRow({
  icon,
  label,
  subtitle,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      className="flex-row items-center gap-3 bg-broadcast-row p-3 active:bg-broadcast-hover"
      onPress={onPress}
    >
      <Ionicons color={colors.accent} name={icon} size={18} />
      <View className="flex-1">
        <Text className="text-foreground text-[15px] font-semibold">
          {label}
        </Text>
        <Text className="text-muted mt-px text-xs">{subtitle}</Text>
      </View>
      <Ionicons color={colors.textMuted} name="chevron-forward" size={16} />
    </Pressable>
  );
}
