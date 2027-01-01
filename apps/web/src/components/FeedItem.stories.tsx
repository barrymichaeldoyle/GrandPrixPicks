import { api } from '@convex-generated/api';
import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps, PropsWithChildren } from 'react';

import { FeedItem } from './FeedItem/FeedItem';
import { NewsGroup } from './FeedItem/NewsGroup';
import { SessionGroup } from './FeedItem/SessionGroup';
import { FeedEmptyState, FeedItemSkeleton } from './FeedItem/states';
import {
  fakeId,
  HOUR,
  MINUTE,
  mockOtherUsers,
  mockViewer,
  NOW,
} from '@/storybook/fixtures';
import {
  StorybookMockProviders,
  buildStorybookConvexMocks,
} from '@/storybook/mockAppRuntime';

type FeedEvent = ComponentProps<typeof FeedItem>['event'];

const viewer = mockViewer;
const author = mockOtherUsers[0]!;
const otherRevUsers = [
  {
    userId: mockOtherUsers[1]!._id,
    username: mockOtherUsers[1]!.username,
    displayName: mockOtherUsers[1]!.displayName,
    avatarUrl: mockOtherUsers[1]!.avatarUrl,
  },
  {
    userId: mockOtherUsers[2]!._id,
    username: mockOtherUsers[2]!.username,
    displayName: mockOtherUsers[2]!.displayName,
    avatarUrl: mockOtherUsers[2]!.avatarUrl,
  },
];

const h2hPicks = [
  {
    matchupId: 'mclaren',
    team: 'McLaren',
    driver1: {
      _id: 'nor',
      code: 'NOR',
      displayName: 'Lando Norris',
      team: 'McLaren',
      nationality: 'GB',
    },
    driver2: {
      _id: 'pia',
      code: 'PIA',
      displayName: 'Oscar Piastri',
      team: 'McLaren',
      nationality: 'AU',
    },
    predictedWinnerId: 'pia',
    actualWinnerId: 'pia',
    correct: true,
    hasResult: true,
  },
  {
    matchupId: 'ferrari',
    team: 'Ferrari',
    driver1: {
      _id: 'lec',
      code: 'LEC',
      displayName: 'Charles Leclerc',
      team: 'Ferrari',
      nationality: 'MC',
    },
    driver2: {
      _id: 'ham',
      code: 'HAM',
      displayName: 'Lewis Hamilton',
      team: 'Ferrari',
      nationality: 'GB',
    },
    predictedWinnerId: 'lec',
    actualWinnerId: 'ham',
    correct: false,
    hasResult: true,
  },
];

function makeFeedEvent(overrides: Partial<FeedEvent> = {}): FeedEvent {
  return {
    _id: fakeId<'feedEvents'>('feed-score-published'),
    type: 'score_published',
    userId: author._id,
    username: author.username,
    displayName: author.displayName,
    avatarUrl: author.avatarUrl,
    raceId: fakeId<'races'>('miami-gp'),
    sessionType: 'race',
    points: 17,
    raceName: 'Miami Grand Prix',
    raceSlug: 'miami-grand-prix',
    season: 2026,
    picks: [
      {
        predictedPosition: 1,
        code: 'PIA',
        displayName: 'Oscar Piastri',
        team: 'McLaren',
        nationality: 'AU',
        actualPosition: 1,
        points: 5,
      },
      {
        predictedPosition: 2,
        code: 'NOR',
        displayName: 'Lando Norris',
        team: 'McLaren',
        nationality: 'GB',
        actualPosition: 3,
        points: 3,
      },
      {
        predictedPosition: 3,
        code: 'VER',
        displayName: 'Max Verstappen',
        team: 'Red Bull Racing',
        nationality: 'NL',
        actualPosition: 2,
        points: 3,
      },
      {
        predictedPosition: 4,
        code: 'LEC',
        displayName: 'Charles Leclerc',
        team: 'Ferrari',
        nationality: 'MC',
        actualPosition: 5,
        points: 1,
      },
      {
        predictedPosition: 5,
        code: 'HAM',
        displayName: 'Lewis Hamilton',
        team: 'Ferrari',
        nationality: 'GB',
        actualPosition: 8,
        points: 0,
      },
    ],
    h2hScore: {
      correctPicks: 1,
      totalPicks: 2,
      points: 1,
    },
    createdAt: NOW - 42 * MINUTE,
    ...overrides,
  };
}

const convexMocks = buildStorybookConvexMocks({
  queries: [
    [api.users.me, viewer],
    [api.follows.getViewerFollowedIds, [otherRevUsers[0].userId]],
    [api.h2h.getH2HPicksForFeedItem, h2hPicks],
  ],
  mutations: [
    [api.follows.follow, async () => null],
    [api.follows.unfollow, async () => null],
  ],
});

function StoryShell({ children }: PropsWithChildren) {
  return (
    <StorybookMockProviders
      auth={{ isLoaded: true, isSignedIn: true }}
      convex={convexMocks}
    >
      <div className="w-[min(100%,40rem)] space-y-3">{children}</div>
    </StorybookMockProviders>
  );
}

const meta = {
  title: 'Components/FeedItem',
  component: FeedItem,
  parameters: {
    layout: 'padded',
  },
  decorators: [
    (Story) => (
      <StoryShell>
        <Story />
      </StoryShell>
    ),
  ],
  args: {
    event: makeFeedEvent(),
  },
} satisfies Meta<typeof FeedItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ScorePublished: Story = {};

export const SessionLocked: Story = {
  args: {
    event: makeFeedEvent({
      _id: fakeId<'feedEvents'>('feed-locked'),
      type: 'session_locked',
      points: undefined,
      h2hScore: null,
      createdAt: NOW - 12 * MINUTE,
    }),
  },
};

export const LineupChange: Story = {
  args: {
    event: makeFeedEvent({
      _id: fakeId<'feedEvents'>('feed-lineup-change'),
      type: 'lineup_change',
      // Authorless on purpose: this is the site talking. The card has to read
      // as an announcement without the avatar and name every other item leads
      // with, which is the thing worth looking at in isolation here.
      userId: undefined,
      username: undefined,
      displayName: undefined,
      avatarUrl: undefined,
      raceId: undefined,
      sessionType: undefined,
      points: undefined,
      picks: undefined,
      h2hScore: null,
      raceName: 'Dutch Grand Prix',
      raceSlug: 'netherlands-2026',
      season: 2026,
      round: 12,
      seatMoves: [
        {
          team: 'Red Bull Racing',
          outDriverCode: 'HAD',
          outDriverName: 'Isack Hadjar',
          outNationality: 'FR',
          inDriverCode: 'LAW',
          inDriverName: 'Liam Lawson',
          inNationality: 'NZ',
        },
        {
          team: 'Racing Bulls',
          outDriverCode: 'LAW',
          outDriverName: 'Liam Lawson',
          outNationality: 'NZ',
          inDriverCode: 'TSU',
          inDriverName: 'Yuki Tsunoda',
          inNationality: 'JP',
        },
      ],
      lineupNote:
        'Isack Hadjar injured his wrist during boxing training and missed the Dutch Grand Prix. Liam Lawson stepped up to Red Bull alongside Max Verstappen, and Yuki Tsunoda took the vacated Racing Bulls seat next to Arvid Lindblad. Hadjar will also miss Monza while he continues his recovery.',
      createdAt: NOW - 20 * MINUTE,
    }),
  },
};

/** A new entry taking a seat nobody vacated: no strike-through, no arrow. */
export const LineupChangeNewEntry: Story = {
  args: {
    event: makeFeedEvent({
      _id: fakeId<'feedEvents'>('feed-lineup-debut'),
      type: 'lineup_change',
      userId: undefined,
      username: undefined,
      displayName: undefined,
      avatarUrl: undefined,
      raceId: undefined,
      sessionType: undefined,
      points: undefined,
      picks: undefined,
      h2hScore: null,
      raceName: 'Italian Grand Prix',
      raceSlug: 'italy-2026',
      season: 2026,
      round: 13,
      seatMoves: [
        {
          team: 'Cadillac',
          inDriverCode: 'PER',
          inDriverName: 'Sergio Perez',
          inNationality: 'MX',
        },
      ],
      lineupNote: undefined,
      createdAt: NOW - 2 * HOUR,
    }),
  },
};

/**
 * `offersFollows` is the personalized feed, which is topped up with players
 * the viewer does not follow: their rows carry a Follow button.
 */
function GroupedSessionExample({
  offersFollows = false,
  longNames = false,
}: {
  offersFollows?: boolean;
  /**
   * The identity line at its fullest: a long name beside the Follow button,
   * the duel score and the total. The name gives way, never the controls.
   */
  longNames?: boolean;
}) {
  {
    const session = {
      raceName: 'Miami Grand Prix',
      sessionType: 'race',
      raceSlug: 'miami-grand-prix',
      createdAt: NOW - 50 * MINUTE,
      top5: [
        {
          code: 'PIA',
          displayName: 'Oscar Piastri',
          team: 'McLaren',
          nationality: 'AU',
        },
        {
          code: 'VER',
          displayName: 'Max Verstappen',
          team: 'Red Bull Racing',
          nationality: 'NL',
        },
        {
          code: 'NOR',
          displayName: 'Lando Norris',
          team: 'McLaren',
          nationality: 'GB',
        },
        {
          code: 'LEC',
          displayName: 'Charles Leclerc',
          team: 'Ferrari',
          nationality: 'MC',
        },
        {
          code: 'HAM',
          displayName: 'Lewis Hamilton',
          team: 'Ferrari',
          nationality: 'GB',
        },
      ],
      h2h: [
        {
          team: 'Ferrari',
          winner: {
            code: 'LEC',
            displayName: 'Charles Leclerc',
            team: 'Ferrari',
          },
          loser: {
            code: 'HAM',
            displayName: 'Lewis Hamilton',
            team: 'Ferrari',
          },
        },
        {
          team: 'McLaren',
          winner: {
            code: 'PIA',
            displayName: 'Oscar Piastri',
            team: 'McLaren',
          },
          loser: { code: 'NOR', displayName: 'Lando Norris', team: 'McLaren' },
        },
        {
          team: 'Mercedes',
          winner: {
            code: 'ANT',
            displayName: 'Kimi Antonelli',
            team: 'Mercedes',
          },
          loser: {
            code: 'RUS',
            displayName: 'George Russell',
            team: 'Mercedes',
          },
        },
        {
          team: 'Red Bull Racing',
          winner: {
            code: 'VER',
            displayName: 'Max Verstappen',
            team: 'Red Bull Racing',
          },
          loser: {
            code: 'LAW',
            displayName: 'Liam Lawson',
            team: 'Red Bull Racing',
          },
        },
        {
          team: 'Williams',
          winner: { code: 'ALB', displayName: 'Alex Albon', team: 'Williams' },
          loser: { code: 'SAI', displayName: 'Carlos Sainz', team: 'Williams' },
        },
      ],
    };

    const events = [
      makeFeedEvent({
        _id: fakeId<'feedEvents'>('feed-group-1'),
        createdAt: NOW - 40 * MINUTE,
      }),
      makeFeedEvent({
        _id: fakeId<'feedEvents'>('feed-group-2'),
        userId: fakeId<'users'>('user-oliver'),
        username: longNames ? 'oliver_kane_the_second' : 'oliver',
        displayName: longNames
          ? 'Oliver Bartholomew Kane-Featherstonehaugh'
          : 'Oliver Kane',
        avatarUrl: 'https://i.pravatar.cc/80?img=18',
        points: 21,
        h2hScore: {
          correctPicks: longNames ? 11 : 2,
          totalPicks: longNames ? 11 : 2,
          points: longNames ? 11 : 2,
        },
        createdAt: NOW - 39 * MINUTE,
      }),
      makeFeedEvent({
        _id: fakeId<'feedEvents'>('feed-group-viewer'),
        userId: viewer._id,
        username: viewer.username,
        displayName: viewer.displayName,
        avatarUrl: viewer.avatarUrl,
        points: 14,
        h2hScore: {
          correctPicks: 1,
          totalPicks: 2,
          points: 1,
        },
        createdAt: NOW - 39 * MINUTE,
      }),
      makeFeedEvent({
        _id: fakeId<'feedEvents'>('feed-group-3'),
        userId: fakeId<'users'>('user-noah'),
        username: longNames ? 'averyveryverylongusernamewithnospaces' : 'noah',
        displayName: longNames
          ? 'averyveryverylongusernamewithnospaces'
          : 'Noah Evans',
        avatarUrl: 'https://i.pravatar.cc/80?img=20',
        points: 9,
        h2hScore: null,
        createdAt: NOW - 38 * MINUTE,
      }),
    ];

    return (
      <SessionGroup
        session={session}
        events={events}
        viewerId={viewer._id}
        followedIds={
          offersFollows
            ? new Set(longNames ? [] : [events[1]?.userId ?? ''])
            : undefined
        }
      />
    );
  }
}

export const GroupedSession: Story = {
  render: () => <GroupedSessionExample />,
};

export const GroupedSessionWithNearbyPlayers: Story = {
  render: () => <GroupedSessionExample offersFollows />,
};

export const GroupedSessionLongNames: Story = {
  render: () => <GroupedSessionExample offersFollows longNames />,
};

export const FeedStates: Story = {
  render: () => (
    <div className="space-y-3">
      <FeedItem event={makeFeedEvent()} />
      <FeedItemSkeleton />
      <FeedEmptyState message="Follow players or join leagues to see activity here." />
    </div>
  ),
};

/**
 * The same group while the cars are still on track: the header carries the
 * running order rather than a result, and every row is scored against it.
 *
 * Its own mock provider, not the file's: the live board is what turns a group
 * live, and mocking it once at the top would have made every other pending
 * story in this file a live one too.
 */
export const GroupedSessionLive: Story = {
  render: () => {
    const raceId = fakeId<'races'>('race-monza');
    const players = [
      {
        userId: viewer._id,
        username: viewer.username,
        displayName: viewer.displayName,
        avatarUrl: viewer.avatarUrl,
        picks: ['VER', 'NOR', 'LEC', 'RUS', 'HAM'],
        points: [5, 5, 3, 3, 0],
        h2hPoints: 6,
      },
      {
        userId: fakeId<'users'>('user-noah'),
        username: 'noah',
        displayName: 'Noah Evans',
        avatarUrl: 'https://i.pravatar.cc/80?img=20',
        picks: ['NOR', 'VER', 'HAM', 'PIA', 'LEC'],
        points: [3, 3, 0, 0, 1],
        h2hPoints: 4,
      },
    ];
    const teams: Record<string, string> = {
      VER: 'Red Bull Racing',
      NOR: 'McLaren',
      PIA: 'McLaren',
      LEC: 'Ferrari',
      HAM: 'Ferrari',
      RUS: 'Mercedes',
    };

    const liveBoard = {
      sessionType: 'race',
      updatedAt: NOW - 15 * 1000,
      totalPlayers: 42,
      top5: ['VER', 'NOR', 'LEC', 'RUS', 'HAM'].map((code) => ({
        code,
        displayName: code,
        team: teams[code] ?? null,
      })),
      players: players.map((player) => {
        const top5Points = player.points.reduce((sum, n) => sum + n, 0);
        return {
          userId: player.userId,
          rank: null,
          top5Points,
          h2hPoints: player.h2hPoints,
          total: top5Points + player.h2hPoints,
          picks: player.picks.map((code, index) => ({
            code,
            displayName: code,
            team: teams[code] ?? null,
            predictedPosition: index + 1,
            points: player.points[index]!,
          })),
        };
      }),
    };

    const events = players.map((player) =>
      makeFeedEvent({
        _id: fakeId<'feedEvents'>(`feed-live-${player.username}`),
        type: 'session_locked',
        userId: player.userId,
        username: player.username,
        displayName: player.displayName,
        avatarUrl: player.avatarUrl,
        raceId,
        sessionType: 'race',
        raceName: 'Italian Grand Prix',
        raceSlug: 'italy-2026',
        points: undefined,
        picks: undefined,
        h2hScore: null,
        createdAt: NOW - 70 * MINUTE,
      }),
    );

    return (
      <StorybookMockProviders
        auth={{ isLoaded: true, isSignedIn: true }}
        convex={buildStorybookConvexMocks({
          queries: [
            [api.users.me, viewer],
            [api.liveScoring.getLiveSessionBoard, liveBoard],
          ],
        })}
      >
        <SessionGroup
          session={{
            raceName: 'Italian Grand Prix',
            sessionType: 'race',
            raceSlug: 'italy-2026',
            createdAt: NOW - 70 * MINUTE,
            top5: [],
          }}
          events={events}
          viewerId={viewer._id}
        />
      </StorybookMockProviders>
    );
  },
};

/** News cards: who each headline is about, and the folds on a phone. */
export const GroupedNews: Story = {
  render: () => (
    <NewsGroup
      events={[
        "Norris awarded MBE in New Year's Honours",
        ...Array.from({ length: 7 }, (_, index) => `Pirelli story ${index}`),
      ].map((newsHeadline, index) => ({
        _id: fakeId<'feedEvents'>(`news-${index}`),
        type: 'race_news' as const,
        newsKey: `news-${index}`,
        newsHeadline,
        newsBody:
          "Lando Norris has been made an MBE in the King's New Year's Honours, for services to motorsport and charity. The honour follows his first Formula 1 world championship, won with McLaren in 2025.",
        newsSourceName: 'Sky Sports',
        newsSourceUrl: 'https://example.com',
        newsSubjectDrivers:
          index === 0
            ? [{ code: 'NOR', displayName: 'Lando Norris', team: 'McLaren' }]
            : [],
        createdAt: NOW - index * HOUR,
      }))}
    />
  ),
};
