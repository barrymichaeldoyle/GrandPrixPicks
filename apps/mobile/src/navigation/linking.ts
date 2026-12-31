import type { LinkingOptions } from '@react-navigation/native';

import type { RootStackParamList } from './types';

export const linking: LinkingOptions<RootStackParamList> = {
  config: {
    screens: {
      SignIn: 'sign-in',
      Tabs: {
        screens: {
          HomeTab: {
            path: 'feed',
            // Keeps Home under a deep-linked race or profile, as More does
            // below, so a link that opened the app has a back button.
            initialRouteName: 'HomeMain' as never,
            screens: {
              HomeMain: { path: '', alias: [{ path: 'predict', exact: true }] },
              FeedEventDetail: ':feedEventId',
              PublicProfile: 'p/:username',
              RaceDetail: { path: 'races/:raceSlug', exact: true },
            },
          },
          LeaderboardTab: {
            path: 'leaderboard',
            screens: {
              LeaderboardMain: '',
            },
          },
          NotificationsTab: 'notifications',
          MoreTab: {
            path: 'more',
            // Keeps More under a deep-linked Races screen so it has a back
            // button. The nested config's types do not reach this far down.
            initialRouteName: 'MoreMain' as never,
            screens: {
              MoreMain: '',
              Settings: 'settings',
              YourCar: 'your-car',
              Races: { path: 'races', exact: true },
            },
          },
        },
      },
    },
  },
  prefixes: ['grandprixpicks://', 'https://grandprixpicks.com'],
};
