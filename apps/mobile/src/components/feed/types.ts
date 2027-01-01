import type { ConvexId } from '../../integrations/convex/api';

type ScoredPick = {
  code: string;
  team?: string;
  displayName?: string;
  /** Identity, for the card a tapped chip opens. */
  number?: number;
  nationality?: string;
  predictedPosition: number;
  actualPosition?: number;
  points: number;
};

type H2HScore = {
  correctPicks: number;
  totalPicks: number;
  points: number;
};

export type FeedEvent = {
  _id: ConvexId<'feedEvents'>;
  type:
    | 'practice_published'
    | 'score_published'
    | 'results_amended'
    | 'session_locked'
    | 'streak_milestone'
    | 'lineup_change'
    | 'race_news';
  /** Absent on site-authored lineup changes, news and practice results. */
  userId?: ConvexId<'users'>;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  /** The author's paint, for their helmet. */
  helmetColor?: string | null;
  carColor?: string | null;
  accessory?: string | null;
  raceId?: ConvexId<'races'>;
  sessionType?: string;
  practiceSessionType?: 'fp1' | 'fp2' | 'fp3';
  points?: number;
  raceName?: string;
  raceSlug?: string;
  previousPoints?: number;
  amendmentNote?: string;
  picks?: ScoredPick[];
  h2hScore?: H2HScore | null;
  streakCount?: number;
  round?: number;
  seatMoves?: {
    team: string;
    outDriverCode?: string;
    outDriverName?: string;
    inDriverCode: string;
    inDriverName: string;
    /** Added when the feed is read, for the flag beside each name. */
    outNationality?: string;
    inNationality?: string;
  }[];
  lineupNote?: string;
  newsKey?: string;
  newsHeadline?: string;
  newsBody?: string;
  newsAffectsSessions?: string[];
  newsCategory?: 'pick_related' | 'general';
  newsSourceName?: string;
  newsSourceUrl?: string;
  newsTeam?: string;
  newsDrivers?: Array<{
    code: string;
    displayName: string;
    team: string | null;
    number: number | null;
    nationality: string | null;
  }>;
  newsStartingGrid?: Array<{
    position: number;
    code: string;
    displayName: string;
    team: string | null;
    note?: string;
  }>;
  /** Weekend-first sort key from the server; see `compareFeedOrder`. */
  feedSort?: string;
  createdAt: number;
};
