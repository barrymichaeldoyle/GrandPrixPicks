import { TabStatusBar } from '../components/ui/TabChrome';
import { Ionicons } from '../components/ui/Ionicons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import type { Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { analyticsEvents } from '@grandprixpicks/shared/analytics';
import { useRef } from 'react';
import { Linking, Platform } from 'react-native';

import { NightScreen } from '../components/night/NightBackdrop';
import type { NightBackdropVariant } from '../components/night/NightBackdrop';
import {
  HeaderBackground,
  TabBarBackground,
} from '../components/ui/HeaderBackground';
import { useQuery } from '../integrations/convex/query';
import { api } from '../integrations/convex/api';
import { useMobileConfig } from '../providers/mobile-config';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeedEventDetailScreen } from '../screens/FeedEventDetailScreen';
import { LeaderboardScreen } from '../screens/LeaderboardScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { FollowListScreen } from '../screens/FollowListScreen';
import { PublicProfileScreen } from '../screens/PublicProfileScreen';
import { RaceDetailScreen } from '../screens/RaceDetailScreen';
import { RacesScreen } from '../screens/RacesScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { YourCarScreen } from '../screens/YourCarScreen';
import { FeedScreen } from '../screens/feed/FeedScreen';
import { SignInScreen } from '../screens/auth/SignInScreen';
import { flushPendingPushRoute } from '../lib/pushRouting';
import { captureAnalyticsEvent } from '../lib/analytics';
import { tabBarHeight, tabBarPaddingBottom } from '../lib/layout';
import { useIsSignedIn } from '../lib/useIsSignedIn';
import { useLayoutClass } from '../lib/useLayoutClass';
import { RUBIK } from '../theme/rubik';
import { colors } from '../theme/tokens';
import { useTypography } from '../theme/typography';
import { PendingPickSubmitter } from '../components/PendingPickSubmitter';
import { ProfileSync } from '../components/ProfileSync';
import { linking } from './linking';
import { navigationRef } from './navigationRef';
import type {
  FollowListKind,
  HomeStackParamList,
  LeaderboardStackParamList,
  MoreStackParamList,
  RootStackParamList,
  RootTabParamList,
} from './types';

const Tab = createBottomTabNavigator<RootTabParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const LeaderboardStack =
  createNativeStackNavigator<LeaderboardStackParamList>();
const MoreStack = createNativeStackNavigator<MoreStackParamList>();

const SCREEN_OPTIONS = {
  contentStyle: { backgroundColor: colors.page },
  headerBackButtonDisplayMode: 'minimal' as const,
  headerBackground: () => <HeaderBackground />,
  headerShadowVisible: false,
  headerStyle: { backgroundColor: 'transparent' },
  headerTintColor: colors.text,
  headerTitleStyle: {
    color: colors.accent,
    fontFamily: RUBIK.black,
    fontSize: 20,
  },
};

/**
 * The night behind every pushed screen. Tab roots have their own, under the
 * status bar (`TabPage`), so a screen with no header is left alone.
 */
function nightLayout({
  children,
  options,
}: {
  children: React.ReactElement;
  options: { headerShown?: boolean };
}) {
  return options.headerShown === false ? (
    children
  ) : (
    <NightScreen lamps={false} variant="quiet">
      {children}
    </NightScreen>
  );
}

const NAVIGATION_COLORS = {
  background: colors.page,
  border: colors.ink,
  card: colors.page,
  notification: colors.accent,
  primary: colors.accent,
  text: colors.text,
};

/** Titles and tab labels are drawn by the navigator, outside `src/tw`. */
function useNavigationTheme(): Theme {
  const { fontsLoaded } = useTypography();
  function face(
    fontFamily: string,
    fontWeight: '400' | '500' | '700' | '900',
  ): { fontFamily: string; fontWeight: typeof fontWeight } {
    return fontsLoaded
      ? { fontFamily, fontWeight: '400' }
      : { fontFamily: 'System', fontWeight };
  }
  return {
    colors: NAVIGATION_COLORS,
    dark: true,
    fonts: {
      regular: face(RUBIK.regular, '400'),
      medium: face(RUBIK.bold, '700'),
      bold: face(RUBIK.bold, '700'),
      heavy: face(RUBIK.black, '900'),
    },
  };
}

const RACE_DETAIL_OPTIONS = { title: 'Race' };
/** Draws its own header, under the lamps. */
const YOUR_CAR_OPTIONS = { headerShown: false, title: 'Your car' };

function followListOptions({
  route,
}: {
  route: { params: { username: string; kind: FollowListKind } };
}) {
  return {
    title: route.params.kind === 'followers' ? 'Followers' : 'Following',
  };
}

const TAB_ICONS: Record<
  keyof RootTabParamList,
  React.ComponentProps<typeof Ionicons>['name']
> = {
  HomeTab: 'home',
  LeaderboardTab: 'trophy',
  NotificationsTab: 'notifications',
  MoreTab: 'ellipsis-horizontal',
};

function HomeStackNavigator() {
  return (
    <HomeStack.Navigator
      screenLayout={nightLayout}
      screenOptions={SCREEN_OPTIONS}
    >
      <HomeStack.Screen
        component={HomeTabScreen}
        name="HomeMain"
        options={{ headerShown: false, title: 'Home' }}
      />
      <HomeStack.Screen
        component={FeedEventDetailScreen}
        name="FeedEventDetail"
        options={{ title: 'Prediction' }}
      />
      <HomeStack.Screen
        component={PublicProfileScreen}
        name="PublicProfile"
        options={({ route }) => ({ title: `@${route.params.username}` })}
      />
      <HomeStack.Screen
        component={FollowListScreen}
        name="FollowList"
        options={followListOptions}
      />
      <HomeStack.Screen
        component={RaceDetailScreen}
        name="RaceDetail"
        options={RACE_DETAIL_OPTIONS}
      />
      <HomeStack.Screen
        component={YourCarScreen}
        name="YourCar"
        options={YOUR_CAR_OPTIONS}
      />
    </HomeStack.Navigator>
  );
}

function LeaderboardStackNavigator() {
  return (
    <LeaderboardStack.Navigator
      screenLayout={nightLayout}
      screenOptions={SCREEN_OPTIONS}
    >
      <LeaderboardStack.Screen
        component={LeaderboardTabScreen}
        name="LeaderboardMain"
        options={{ headerShown: false, title: 'Leaderboard' }}
      />
      <LeaderboardStack.Screen
        component={PublicProfileScreen}
        name="PublicProfile"
        options={({ route }) => ({ title: `@${route.params.username}` })}
      />
      <LeaderboardStack.Screen
        component={FollowListScreen}
        name="FollowList"
        options={followListOptions}
      />
      <LeaderboardStack.Screen
        component={YourCarScreen}
        name="YourCar"
        options={YOUR_CAR_OPTIONS}
      />
    </LeaderboardStack.Navigator>
  );
}

function MoreStackNavigator() {
  return (
    <MoreStack.Navigator
      screenLayout={nightLayout}
      screenOptions={SCREEN_OPTIONS}
    >
      <MoreStack.Screen
        component={MoreTabScreen}
        name="MoreMain"
        options={{ headerShown: false, title: 'More' }}
      />
      <MoreStack.Screen
        component={SettingsScreen}
        name="Settings"
        options={{ title: 'Settings' }}
      />
      <MoreStack.Screen
        component={RacesScreen}
        name="Races"
        options={{ title: 'Races' }}
      />
      <MoreStack.Screen
        component={RaceDetailScreen}
        name="RaceDetail"
        options={RACE_DETAIL_OPTIONS}
      />
      <MoreStack.Screen
        component={PublicProfileScreen}
        name="PublicProfile"
        options={({ route }) => ({ title: `@${route.params.username}` })}
      />
      <MoreStack.Screen
        component={FollowListScreen}
        name="FollowList"
        options={followListOptions}
      />
      <MoreStack.Screen
        component={YourCarScreen}
        name="YourCar"
        options={YOUR_CAR_OPTIONS}
      />
    </MoreStack.Navigator>
  );
}

function TabsNavigator() {
  const insets = useSafeAreaInsets();
  const layout = useLayoutClass();
  const { convexEnabled } = useMobileConfig();
  const isSignedIn = useIsSignedIn();
  const unread = useQuery(
    api.inAppNotifications.getMyUnreadCount,
    convexEnabled && isSignedIn ? {} : 'skip',
  );
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: colors.page },
        tabBarActiveTintColor: colors.accent,
        // Android's own bottom bar keeps its labels one size. Scaled up,
        // "Leaderboard" and "Notifications" are cut short on a phone.
        tabBarAllowFontScaling: Platform.OS !== 'android',
        tabBarIcon: ({ color, size }) => (
          <Ionicons color={color} name={TAB_ICONS[route.name]} size={size} />
        ),
        tabBarInactiveTintColor: colors.textMuted,
        tabBarItemStyle: {
          justifyContent: 'center',
          paddingBottom: 0,
          paddingTop: 0,
        },
        // Beside its icon only where four full words fit. The navigator goes by
        // the window's shape, which cut them short on the iPhone Duo.
        tabBarLabelPosition:
          layout === 'expanded' ? 'beside-icon' : 'below-icon',
        tabBarLabelStyle: {
          fontSize: 12,
          marginBottom: 0,
        },
        tabBarBackground: () => <TabBarBackground />,
        tabBarStyle: {
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          elevation: 0,
          height: tabBarHeight(insets.bottom, Platform.OS),
          paddingBottom: tabBarPaddingBottom(insets.bottom, Platform.OS),
          // Each side its own: the navigator pads both by the wider inset, and
          // the iPhone Duo's is on one side only.
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingTop: 10,
        },
      })}
    >
      <Tab.Screen
        component={HomeStackNavigator}
        name="HomeTab"
        options={{ title: 'Home' }}
      />
      <Tab.Screen
        component={LeaderboardStackNavigator}
        name="LeaderboardTab"
        options={{ title: 'Leaderboard' }}
      />
      <Tab.Screen
        component={NotificationsTabScreen}
        name="NotificationsTab"
        options={{
          title: 'Notifications',
          tabBarBadge: unread?.count ? unread.count : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accent,
            color: colors.ink,
          },
        }}
      />
      <Tab.Screen
        component={MoreStackNavigator}
        name="MoreTab"
        options={{ title: 'More' }}
      />
    </Tab.Navigator>
  );
}

const INITIAL_URL_TIMEOUT_MS = 3000;

/**
 * React Navigation waits 150ms for the link that opened the app, then shows
 * Home. A cold start on a slow Android phone takes longer than that to answer,
 * so a link tapped with the app closed was dropped. With no link the answer is
 * an immediate `null`, so the longer limit costs a normal launch nothing.
 */
const linkingWithPatience = {
  ...linking,
  getInitialURL: () =>
    Promise.race([
      Linking.getInitialURL(),
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), INITIAL_URL_TIMEOUT_MS);
      }),
    ]),
};

export function AppNavigator() {
  const isSignedIn = useIsSignedIn();
  const theme = useNavigationTheme();
  const previousRouteKeyRef = useRef<string | null>(null);

  function captureCurrentScreen() {
    const route = navigationRef.getCurrentRoute();
    if (route && route.key !== previousRouteKeyRef.current) {
      previousRouteKeyRef.current = route.key;
      captureAnalyticsEvent(analyticsEvents.screenViewed, {
        screen: route.name,
      });
    }
  }

  return (
    <NavigationContainer
      linking={linkingWithPatience}
      onReady={() => {
        flushPendingPushRoute();
        captureCurrentScreen();
      }}
      onStateChange={captureCurrentScreen}
      ref={navigationRef}
      theme={theme}
    >
      {/*
        No auth gate above the tabs. The calendar, the countdown and the
        leaderboard are public, and a visitor can build a card before they
        have an account. Sign-in is a sheet they reach from those screens —
        and it is omitted once they have a session, so a signed-in viewer
        cannot land on it via navigate, back-gesture, or a leftover modal.
      */}
      <ProfileSync />
      <PendingPickSubmitter />
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        <RootStack.Screen component={TabsNavigator} name="Tabs" />
        {isSignedIn ? null : (
          <RootStack.Screen
            component={SignInScreen}
            name="SignIn"
            options={{ presentation: 'modal' }}
          />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}

function TabPage({
  children,
  variant = 'quiet',
}: {
  children: React.ReactNode;
  variant?: NightBackdropVariant;
}) {
  return (
    <NightScreen variant={variant}>
      <TabStatusBar />
      {children}
    </NightScreen>
  );
}
function HomeTabScreen() {
  return (
    <TabPage variant="full">
      <FeedScreen />
    </TabPage>
  );
}
function LeaderboardTabScreen() {
  return (
    <TabPage>
      <LeaderboardScreen />
    </TabPage>
  );
}
function MoreTabScreen() {
  return (
    <TabPage>
      <MoreScreen />
    </TabPage>
  );
}
function NotificationsTabScreen() {
  return (
    <TabPage>
      <NotificationsScreen tabChrome />
    </TabPage>
  );
}
