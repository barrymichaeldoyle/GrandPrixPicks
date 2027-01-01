import { api } from '@convex-generated/api';
import type { Doc, Id } from '@convex-generated/dataModel';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useId, useState } from 'react';

import { H2HResultsTable } from '@/components/H2HResultsTable';
import { ShareOnXButton } from '@/components/ShareOnXButton';
import {
  toPointsBySession,
  useMyH2HScoresBySession,
} from '@/hooks/useMyH2HScoresBySession';
import { useQuery } from '@/integrations/convex/query';
import { encodeShareCardSearch } from '@/lib/og/shareCard';
import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';
import { buildH2HScoreShareText } from '@/lib/share';
import { siteConfig } from '@/lib/site';

interface H2HResultsSectionProps {
  race: Doc<'races'>;
  selectedSession: SessionType;
  /** The viewer has picks here, so their scores go above the duels. */
  showScores: boolean;
  /** The viewer's Top 5 for the session. */
  picks?: ReactNode;
}

/**
 * One scored session from the player's side: their Top 5, what each half was
 * worth, and how every team-mate duel finished. The finishing order itself is
 * on the session's own row at the top of the page.
 */
export function H2HResultsSection({
  race,
  selectedSession,
  showScores,
  picks,
}: H2HResultsSectionProps) {
  const raceId = race._id;
  const me = useQuery(api.users.me, {});
  const myTop5Scores = useQuery(api.results.getMyScoresForRace, { raceId });
  const h2hResults = useQuery(api.h2h.getH2HResultsForRace, {
    raceId,
    sessionType: selectedSession,
  });
  const { scoresBySession: myH2HScoresBySession, pointsBySession } =
    useMyH2HScoresBySession(raceId);
  const myH2HScore = myH2HScoresBySession[selectedSession];
  const myH2HPredictions = useQuery(api.h2h.myH2HPredictionsForRace, {
    raceId,
  });
  const selectedSessionPicks = myH2HPredictions?.[selectedSession] ?? null;
  const [duelsOpen, setDuelsOpen] = useState(false);
  const duelsId = useId();

  const h2hSummaryItems: {
    rowId: string;
    matchupId: Id<'h2hMatchups'>;
    team: string;
    myPickId: Id<'drivers'> | null;
    myPickCode: string | null;
    winnerId: Id<'drivers'>;
    points: number;
  }[] = (h2hResults ?? []).map((result) => {
    const myPickId = selectedSessionPicks?.[result.matchupId] ?? null;
    const myPickDriver =
      myPickId === result.driver1?._id
        ? result.driver1
        : myPickId === result.driver2?._id
          ? result.driver2
          : null;
    const points = myPickId && myPickId === result.winnerId ? 1 : 0;
    return {
      rowId: `h2h-${result.matchupId}`,
      matchupId: result.matchupId,
      team: result.team,
      myPickId,
      myPickCode: myPickDriver?.code ?? null,
      winnerId: result.winnerId,
      points,
    };
  });
  const h2hResultMatchups = (h2hResults ?? [])
    .map((result) => {
      if (!result.driver1 || !result.driver2) {
        return null;
      }
      return {
        _id: result.matchupId,
        team: result.team,
        driver1: result.driver1,
        driver2: result.driver2,
      };
    })
    .filter(
      (matchup): matchup is NonNullable<typeof matchup> => matchup != null,
    );
  const h2hSelections = Object.fromEntries(
    h2hSummaryItems.map((item) => [item.matchupId, item.myPickId ?? undefined]),
  );
  const h2hWinners = Object.fromEntries(
    h2hSummaryItems.map((item) => [item.matchupId, item.winnerId]),
  );
  const h2hPointsMap = Object.fromEntries(
    h2hSummaryItems.map((item) => [item.matchupId, item.points]),
  );
  const h2hShareBy = me?.displayName || me?.username || undefined;
  const h2hShareText = myH2HScore
    ? buildH2HScoreShareText({
        raceName: race.name,
        sessionLabel: SESSION_LABELS[selectedSession],
        correct: myH2HScore.correctPicks,
        total: myH2HScore.totalPicks,
        picks: h2hSummaryItems.map((item) => ({
          code: item.myPickCode,
          correct: item.points > 0,
        })),
        accountHandle: siteConfig.social.x.handle,
      })
    : '';
  const h2hShareUrl = myH2HScore
    ? `${siteConfig.url}/races/${race.slug}?${new URLSearchParams({
        ...encodeShareCardSearch({
          variant: 'h2h_score',
          session: selectedSession,
          correct: myH2HScore.correctPicks,
          total: myH2HScore.totalPicks,
          points: myH2HScore.points,
          // Skipped matchups have no code; the card simply omits their chip.
          picks: h2hSummaryItems.flatMap((item) =>
            item.myPickCode
              ? [{ code: item.myPickCode, correct: item.points > 0 }]
              : [],
          ),
          by: h2hShareBy,
        }),
        utm_source: 'x',
        utm_medium: 'social',
        utm_campaign: 'share_h2h_score',
      }).toString()}`
    : '';

  const duels =
    h2hResultMatchups.length > 0 ? (
      <H2HResultsTable
        matchups={h2hResultMatchups}
        selections={h2hSelections}
        winners={h2hWinners}
        pointsByMatchup={h2hPointsMap}
        showViewerColumn={showScores}
        caption={`${race.name} ${SESSION_LABELS[selectedSession]} team-mate results: which driver finished ahead in each pairing.`}
      />
    ) : null;

  if (!showScores) {
    return <div data-testid="session-points-breakdown">{duels}</div>;
  }

  return (
    <div data-testid="session-points-breakdown" className="space-y-3">
      {/* One session at a time here, so the card gets the whole column. */}
      <div className="[&_.lg\:grid-cols-2]:grid-cols-1">{picks}</div>
      <div className="grid grid-cols-2 gap-2">
        <p className="night-row flex items-center justify-between gap-2 px-3 font-bold md:px-4 md:text-lg">
          Top 5
          <span className="text-2xl font-black tabular-nums">
            {toPointsBySession(myTop5Scores)[selectedSession]}
          </span>
        </p>
        <button
          type="button"
          aria-expanded={duelsOpen}
          aria-controls={duelsId}
          onClick={() => setDuelsOpen(!duelsOpen)}
          className="night-row flex items-center gap-2 px-3 text-left leading-tight font-bold tracking-tight md:px-4 md:text-lg"
        >
          <span className="flex-1">Team-mate picks</span>
          <span className="text-2xl font-black tabular-nums">
            {pointsBySession[selectedSession]}
          </span>
          <ChevronDown
            className={`size-5 shrink-0 transition-transform duration-200 ${duelsOpen ? 'rotate-180' : ''}`}
            strokeWidth={4}
            aria-hidden
          />
        </button>
      </div>
      <div id={duelsId} hidden={!duelsOpen} className="space-y-3">
        {duels}
        {h2hShareText && h2hShareUrl ? (
          <ShareOnXButton
            text={h2hShareText}
            url={h2hShareUrl}
            analyticsEvent="h2h_score_shared_x"
            analyticsProps={{
              race_slug: race.slug,
              session_type: selectedSession,
              correct_picks: myH2HScore?.correctPicks,
              total_picks: myH2HScore?.totalPicks,
              points: myH2HScore?.points,
            }}
            label="Share my team-mate score"
          />
        ) : null}
      </div>
    </div>
  );
}
