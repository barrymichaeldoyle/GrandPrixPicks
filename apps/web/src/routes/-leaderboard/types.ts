export type LeaderboardEntry = {
  rank: number;
  userId: string;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  helmetColor?: string;
  carColor?: string;
  accessory?: string | null;
  points: number;
  raceCount?: number;
  isViewer?: boolean;
};

/** `season_picks` only exists once season picks are announced. */
export type TimeScope = 'weekend' | 'season' | 'season_picks';
export type Scope = 'global' | 'following';

export type RaceLeaderboardResult =
  | { status: 'visible'; reason: null; entries: LeaderboardEntry[] }
  | {
      status: 'locked';
      reason: 'sign_in' | 'no_prediction';
      entries: LeaderboardEntry[];
    }
  | undefined;
