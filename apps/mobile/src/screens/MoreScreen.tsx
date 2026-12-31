import { PrimaryButton } from '../components/ui/PrimaryButton';
import {
  nightPanel,
  nightPanelRow,
  nightPanelRowDivider,
} from '../components/night/classes';
import { PlayerHelmet } from '../components/night/Helmet';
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
import { TwoPane } from '../components/ui/TwoPane';
import { CarStand, GuestCarStand } from '../components/yourCar/CarStand';
import { useHideOnScroll } from '../hooks/useHideOnScroll';
import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import { useSignOutWithCleanup } from '../hooks/useSignOutWithCleanup';
import { useIsSignedIn } from '../lib/useIsSignedIn';
import { useLayoutClass } from '../lib/useLayoutClass';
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
  const layoutClass = useLayoutClass();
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

  // A phone goes straight to the rows. A big window has the room to park the
  // player's car over them, or beside them in two columns.
  const car =
    layoutClass === 'compact' ? null : !isSignedIn ? (
      <View className="pt-2 pb-3">
        <GuestCarStand />
      </View>
    ) : me && username ? (
      <Pressable
        accessibilityElementsHidden
        accessible={false}
        className="items-center pt-2 pb-3 active:opacity-80"
        importantForAccessibility="no-hide-descendants"
        // The row under it does the same, and says so.
        onPress={() => navigation.navigate('PublicProfile', { username })}
      >
        <View className="w-full max-w-[600px]">
          <CarStand player={{ ...me, userId: me._id }} />
        </View>
      </Pressable>
    ) : null;
  const account = isSignedIn ? (
    <>
      {username ? null : (
        <PrimaryButton
          label="Sign in or create an account"
          onPress={openSignIn}
        />
      )}
      <View className={nightPanel}>
        {me && username ? (
          <LinkRow
            first
            icon="person"
            label={me.displayName || username}
            leading={
              <PlayerHelmet player={{ ...me, userId: me._id }} size={44} />
            }
            onPress={() => navigation.navigate('PublicProfile', { username })}
            subtitle={`@${username}`}
          />
        ) : null}
        <LinkRow
          first={!username}
          icon="settings-sharp"
          label="Settings"
          onPress={() => navigation.navigate('Settings')}
        />
      </View>
    </>
  ) : (
    <PrimaryButton label="Sign in or create an account" onPress={openSignIn} />
  );
  const links = (
    <>
      <View className={nightPanel}>
        <LinkRow
          first
          icon="calendar"
          label="Races"
          onPress={() => navigation.navigate('Races')}
        />
        <LinkRow
          external
          icon="school"
          label="How to play"
          onPress={() => openOnWeb('/how-to-play')}
        />
      </View>

      <View className={nightPanel}>
        <LinkRow
          external
          first
          icon="help-buoy"
          label="Support"
          onPress={() => openOnWeb('/support')}
        />
        <LinkRow
          external
          icon="logo-discord"
          label="Discord"
          onPress={() =>
            void WebBrowser.openBrowserAsync(
              'https://discord.com/invite/c7YHSNE4Te',
            )
          }
          subtitle="Bugs, ideas, and the Android beta"
        />
        <LinkRow
          external
          icon="flag"
          label="Results and penalties"
          onPress={() => openOnWeb('/results-policy')}
        />
        <LinkRow
          external
          icon="shield-checkmark"
          label="Privacy policy"
          onPress={() => openOnWeb('/privacy')}
        />
        <LinkRow
          external
          icon="document-text"
          label="Terms of service"
          onPress={() => openOnWeb('/terms')}
        />
      </View>

      {isSignedIn ? (
        <Pressable
          accessibilityLabel="Sign out"
          accessibilityRole="button"
          className="min-h-[44px] flex-row items-center gap-2 self-center px-3 active:opacity-70"
          disabled={signingOut}
          onPress={confirmSignOut}
        >
          <Ionicons color={colors.textMuted} name="log-out" size={18} />
          <Text className="text-muted text-[16px] font-bold">
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
  const twoColumns = layoutClass === 'expanded' && car !== null;

  return (
    <CollapsingChrome
      chrome={<TabChrome title="More" twoPane={twoColumns} />}
      sheetStyle={hide.sheetStyle}
    >
      {twoColumns ? (
        <TwoPane
          main={
            <ScrollView
              contentContainerClassName="gap-4 p-4"
              contentContainerStyle={{ paddingBottom: 32 + CHROME_END_PADDING }}
            >
              {car}
              {account}
            </ScrollView>
          }
          side={
            <ScrollView
              contentContainerClassName="gap-4 p-4"
              contentContainerStyle={{ paddingBottom: 32 + CHROME_END_PADDING }}
            >
              {links}
            </ScrollView>
          }
        />
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-4 p-4"
          contentContainerStyle={{
            ...READABLE_COLUMN,
            paddingBottom: 32 + CHROME_END_PADDING,
          }}
          {...hide.scrollProps}
        >
          {car}
          {account}
          {links}
        </ScrollView>
      )}
    </CollapsingChrome>
  );
}

function LinkRow({
  icon,
  label,
  subtitle,
  leading,
  first = false,
  external = false,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  subtitle?: string;
  /** In place of the icon. */
  leading?: React.ReactNode;
  first?: boolean;
  external?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={external ? 'link' : 'button'}
      className={`${nightPanelRow} active:bg-row-hover ${first ? '' : nightPanelRowDivider}`}
      onPress={onPress}
    >
      <View className="w-[48px] items-center">
        {leading ?? <Ionicons color={colors.text} name={icon} size={22} />}
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-foreground text-[18px] leading-[22px] font-black">
          {label}
        </Text>
        {subtitle ? (
          <Text className="text-muted text-[14px] leading-[18px] font-bold">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Ionicons
        color={colors.textMuted}
        name={external ? 'open-outline' : 'chevron-forward'}
        size={18}
      />
    </Pressable>
  );
}
