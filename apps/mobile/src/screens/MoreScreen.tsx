import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Avatar } from '../components/ui/Avatar';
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
                    label={me?.displayName || 'Your profile'}
                    avatar={
                      <Avatar
                        name={me?.displayName || username}
                        imageUrl={me?.avatarUrl}
                      />
                    }
                    onPress={() =>
                      navigation.navigate('PublicProfile', { username })
                    }
                    subtitle={`@${username}`}
                  />
                  <View className="h-px bg-broadcast-base" />
                </>
              ) : (
                <PrimaryButton
                  label="Sign in or create an account"
                  onPress={openSignIn}
                />
              )}
              <LinkRow
                icon="settings-outline"
                label="Settings"
                onPress={() => navigation.navigate('Settings')}
                subtitle="Profile, notifications and time zone"
              />
            </View>
          </View>
        ) : (
          <PrimaryButton
            label="Sign in or create an account"
            onPress={openSignIn}
          />
        )}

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
              external
              label="How to play"
              onPress={() => openOnWeb('/how-to-play')}
              subtitle="Picks, locks and scoring"
            />
          </View>
        </View>

        <View className="gap-2.5">
          <Text className="text-xs font-bold tracking-wider text-broadcast-muted uppercase">
            Help &amp; legal
          </Text>
          <View>
            <LinkRow
              icon="help-buoy-outline"
              label="Support"
              onPress={() => openOnWeb('/support')}
              external
            />
            <View className="h-px bg-broadcast-base" />
            <LinkRow
              icon="logo-discord"
              external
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
              external
            />
            <View className="h-px bg-broadcast-base" />
            <LinkRow
              icon="shield-checkmark-outline"
              label="Privacy policy"
              onPress={() => openOnWeb('/privacy')}
              external
            />
            <View className="h-px bg-broadcast-base" />
            <LinkRow
              icon="document-text-outline"
              label="Terms of service"
              onPress={() => openOnWeb('/terms')}
              external
            />
          </View>
        </View>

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
        ) : null}
      </ScrollView>
    </CollapsingChrome>
  );
}

function LinkRow({
  icon,
  label,
  subtitle,
  avatar,
  external = false,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  subtitle?: string;
  avatar?: React.ReactNode;
  external?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={external ? 'link' : 'button'}
      className="min-h-12 flex-row items-center gap-3 bg-broadcast-row p-3 active:bg-broadcast-hover"
      onPress={onPress}
    >
      {avatar ?? <Ionicons color={colors.accent} name={icon} size={18} />}
      <View className="flex-1">
        <Text className="text-foreground text-[15px] font-semibold">
          {label}
        </Text>
        {subtitle ? (
          <Text className="text-muted mt-px text-xs">{subtitle}</Text>
        ) : null}
      </View>
      <Ionicons
        color={colors.textMuted}
        name={external ? 'open-outline' : 'chevron-forward'}
        size={16}
      />
    </Pressable>
  );
}
