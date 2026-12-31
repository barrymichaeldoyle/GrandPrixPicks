import type { NavigatorScreenParams } from '@react-navigation/native';

export type FollowListKind = 'followers' | 'following';

/**
 * The player screens every stack that shows a profile registers, so a profile
 * and its follow lists can navigate within whichever stack they were pushed on.
 */
export type ProfileRoutes = {
  PublicProfile: { username: string };
  FollowList: { username: string; kind: FollowListKind };
  /** The player's own helmet and car, from their profile or Settings. */
  YourCar: undefined;
};

export type HomeStackParamList = {
  HomeMain: undefined;
  FeedEventDetail: { feedEventId: string };
  RaceDetail: { raceSlug: string };
} & ProfileRoutes;

export type LeaderboardStackParamList = {
  LeaderboardMain:
    | { raceId?: string; time?: 'weekend' | 'season' | 'season_picks' }
    | undefined;
} & ProfileRoutes;

export type MoreStackParamList = {
  MoreMain: undefined;
  Settings: undefined;
  Races: undefined;
  RaceDetail: { raceSlug: string };
} & ProfileRoutes;

export type RootTabParamList = {
  HomeTab: NavigatorScreenParams<HomeStackParamList> | undefined;
  LeaderboardTab: NavigatorScreenParams<LeaderboardStackParamList> | undefined;
  NotificationsTab: undefined;
  MoreTab: NavigatorScreenParams<MoreStackParamList> | undefined;
};

/**
 * The root stack sits above the tabs and holds only the sign-in sheet.
 *
 * It lives here rather than inline in the navigator so any screen can ask for
 * sign-in without a cast. Every tab is reachable signed out now, so "send this
 * reader to sign-in" is a cross-cutting need, not a one-screen one. The sheet
 * is unregistered while signed in; the param remains so callers type-check.
 */
export type RootStackParamList = {
  Tabs: NavigatorScreenParams<RootTabParamList> | undefined;
  SignIn: undefined;
};
