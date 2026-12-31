import type { api } from '@convex-generated/api';
import type { Doc, Id } from '@convex-generated/dataModel';
import type { FunctionReturnType } from 'convex/server';
import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { ShareOnXButton } from '@/components/ShareOnXButton';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { encodeShareCardSearch } from '@/lib/og/shareCard';
import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';
import {
  buildOfficialH2HResultReplyText,
  buildRaceResultShareText,
} from '@/lib/share';
import { siteConfig } from '@/lib/site';

type SavedResult = FunctionReturnType<typeof api.results.getResultForRace>;
type H2HResults = FunctionReturnType<typeof api.h2h.getH2HResultsForRace>;

/**
 * Share the saved result on X, and copy the official H2H reply. Rendered
 * inside the publish row, so it returns siblings rather than a wrapper.
 * Render it with `key={selectedSession}`: the copy status is per session.
 */
export function ResultShareActions({
  race,
  raceId,
  selectedSession,
  existingResult,
  h2hResults,
}: {
  race: Doc<'races'>;
  raceId: Id<'races'>;
  selectedSession: SessionType;
  existingResult: SavedResult | undefined;
  h2hResults: H2HResults | undefined;
}) {
  const [h2hCopyStatus, setH2hCopyStatus] = useState<
    'idle' | 'copied' | 'error'
  >('idle');
  const h2hCopyResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  // Keyed by session in the page, so a session switch remounts this with the
  // copy status back at idle; unmounting drops a pending reset.
  useEffect(
    () => () => {
      if (h2hCopyResetTimeoutRef.current) {
        clearTimeout(h2hCopyResetTimeoutRef.current);
        h2hCopyResetTimeoutRef.current = null;
      }
    },
    [],
  );

  const savedTopFive = existingResult?.enrichedClassification.slice(0, 5);
  const resultShareText =
    savedTopFive && savedTopFive.length === 5
      ? buildRaceResultShareText({
          raceName: race.name,
          sessionLabel: SESSION_LABELS[selectedSession],
          drivers: savedTopFive,
          accountHandle: siteConfig.social.x.handle,
        })
      : '';
  const resultShareUrl =
    savedTopFive && savedTopFive.length === 5
      ? `${siteConfig.url}/races/${race.slug}?${new URLSearchParams({
          ...encodeShareCardSearch({
            variant: 'result',
            session: selectedSession,
            picks: savedTopFive.map((driver) => driver.code),
          }),
          utm_source: 'x',
          utm_medium: 'social',
          utm_campaign: 'admin_share_results',
        }).toString()}`
      : '';
  const h2hReplyMatchups =
    h2hResults?.flatMap((result) => {
      const winner =
        result.driver1?._id === result.winnerId
          ? result.driver1
          : result.driver2?._id === result.winnerId
            ? result.driver2
            : null;
      const loser =
        result.driver1?._id === result.winnerId
          ? result.driver2
          : result.driver2?._id === result.winnerId
            ? result.driver1
            : null;
      return winner && loser
        ? [
            {
              team: result.team,
              winnerCode: winner.code,
              loserCode: loser.code,
            },
          ]
        : [];
    }) ?? [];
  const h2hWinnerCodes = h2hResults?.map((result) => result.winnerCode) ?? [];
  const h2hResultReplyText =
    h2hReplyMatchups.length > 0
      ? buildOfficialH2HResultReplyText({
          raceName: race.name,
          sessionLabel: SESSION_LABELS[selectedSession],
          matchups: h2hReplyMatchups,
        })
      : '';
  const h2hResultReplyUrl =
    h2hWinnerCodes.length > 0
      ? `${siteConfig.url}/races/${race.slug}?${new URLSearchParams({
          ...encodeShareCardSearch({
            variant: 'h2h_result',
            session: selectedSession,
            winners: h2hWinnerCodes,
          }),
          utm_source: 'x',
          utm_medium: 'social',
          utm_campaign: 'admin_h2h_results_reply',
        }).toString()}`
      : '';

  async function handleCopyH2HReply() {
    if (!h2hResultReplyText || !h2hResultReplyUrl) {
      return;
    }

    try {
      await navigator.clipboard.writeText(
        `${h2hResultReplyText}\n\n${h2hResultReplyUrl}`,
      );
      captureAnalyticsEvent('admin_h2h_results_reply_copied', {
        race_id: raceId,
        race_slug: race.slug,
        session_type: selectedSession,
        matchup_count: h2hReplyMatchups.length,
      });
      setH2hCopyStatus('copied');
      if (h2hCopyResetTimeoutRef.current) {
        clearTimeout(h2hCopyResetTimeoutRef.current);
      }
      h2hCopyResetTimeoutRef.current = setTimeout(() => {
        setH2hCopyStatus('idle');
        h2hCopyResetTimeoutRef.current = null;
      }, 2000);
    } catch (error) {
      console.error('Failed to copy H2H results reply:', error);
      setH2hCopyStatus('error');
    }
  }

  return (
    <>
      {resultShareText && resultShareUrl && (
        <ShareOnXButton
          text={resultShareText}
          url={resultShareUrl}
          analyticsEvent="admin_results_shared_x"
          analyticsProps={{
            race_id: raceId,
            race_slug: race.slug,
            session_type: selectedSession,
          }}
          label={`Share ${SESSION_LABELS[selectedSession]} results`}
          className="border-border-strong px-4 py-3 text-sm text-text hover:border-yellow-400 hover:text-yellow-400 focus-visible:ring-yellow-400/60 focus-visible:ring-offset-slate-800"
        />
      )}
      {h2hResultReplyText && h2hResultReplyUrl && (
        <button
          type="button"
          onClick={() => void handleCopyH2HReply()}
          aria-label={`Copy ${SESSION_LABELS[selectedSession]} H2H results reply`}
          className="inline-flex items-center gap-2 rounded-lg border border-border-strong px-4 py-3 text-sm font-semibold text-text transition-colors hover:border-yellow-400 hover:text-yellow-400 focus-visible:ring-2 focus-visible:ring-yellow-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-800 focus-visible:outline-none"
        >
          {h2hCopyStatus === 'copied' ? (
            <Check size={18} aria-hidden="true" />
          ) : (
            <Copy size={18} aria-hidden="true" />
          )}
          {h2hCopyStatus === 'copied'
            ? 'H2H reply copied'
            : h2hCopyStatus === 'error'
              ? 'Copy failed'
              : 'Copy H2H reply'}
        </button>
      )}
    </>
  );
}
