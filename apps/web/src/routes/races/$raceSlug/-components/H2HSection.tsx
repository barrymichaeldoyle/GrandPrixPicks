import { DefaultPicksLabel } from '@/components/seasonPicks/DefaultPicksLabel';
import { api } from '@convex-generated/api';
import type { Doc } from '@convex-generated/dataModel';
import { defaultAppliedForSession } from '@grandprixpicks/shared/ownPicks';
import { useQuery } from '@/integrations/convex/query';
import { Pencil, Swords } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { H2HDuelFormGuide } from '@/components/H2HDuelFormGuide';
import { H2HPredictionForm } from '@/components/H2HPredictionForm';
import { H2HWinnersStrip } from '@/components/H2HWinnersStrip';
import { InlineLoader } from '@/components/InlineLoader';
import { PicksFocusOverlay } from '@/components/PicksFocusOverlay';
import { RandomizeButton } from '@/components/RandomizeButton';
import { ShareOnXButton } from '@/components/ShareOnXButton';
import { StartPicksCta } from '@/components/StartPicksCta';
import { StepBadge } from '@/components/StepBadge';
import { encodeShareCardSearch } from '@/lib/og/shareCard';
import { getRaceSessionLockAt } from '@/lib/raceSessions';
import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';
import { topFivePositions } from '@/lib/topFivePositions';
import { buildH2HPicksShareText } from '@/lib/share';
import { siteConfig } from '@/lib/site';
import { useNow } from '@/lib/testing/now';

interface H2HSectionProps {
  race: Doc<'races'>;
  selectedSession: SessionType;
  /** When provided, section is controlled by parent (e.g. to hide other section while editing). */
  editingSession?: SessionType | null;
  onEditingSessionChange?: (session: SessionType | null) => void;
  /**
   * False once this race stops being the next calendar race (or drops out of
   * `upcoming`) — mirrors the Top 5 half's `canManagePredictions`. Without this
   * gate the "Pick H2H Winners" CTA stayed reachable after that point, so a
   * player who filled it out always hit `submitH2HPredictions`'s "only open
   * for the next upcoming race" guard: a doomed submit rather than a closed
   * door. Also revokes Edit and drops any open overlay defensively.
   */
  canManagePredictions: boolean;
  /** When true, show Randomize button in this section (Top 5 done, H2H still needed). */
  showRandomizeButton?: boolean;
  hasPredictions?: boolean;
  hasH2HPredictions?: boolean;
  onEditingDirtyChange?: (dirty: boolean) => void;
  hasUnsavedEditingChanges?: boolean;
  /** Controlled open state for the first-time (cascade) picks overlay, so the
      parent can auto-open it (e.g. chained right after a Top 5 save). */
  initialPicksOpen?: boolean;
  onInitialPicksOpenChange?: (open: boolean) => void;
  /**
   * Receipt mode: the whole entry for this session is saved, so this section is
   * one row of a summary block rather than step 2 of a guided flow. Drops the
   * step badge and demotes the heading; the parent owns the block's title.
   */
  compact?: boolean;
  /**
   * A sibling share action (the Top 5 one) to sit alongside this section's own,
   * so a finished entry ends in a single row of buttons instead of one stranded
   * under each half.
   */
  shareSlot?: ReactNode;
}

export function H2HSection({
  race,
  selectedSession,
  editingSession: controlledEditing,
  onEditingSessionChange,
  canManagePredictions,
  showRandomizeButton,
  hasPredictions,
  hasH2HPredictions,
  onEditingDirtyChange,
  hasUnsavedEditingChanges = false,
  initialPicksOpen: controlledInitialPicksOpen,
  onInitialPicksOpenChange,
  compact = false,
  shareSlot,
}: H2HSectionProps) {
  const [internalEditing, setInternalEditing] = useState<SessionType | null>(
    null,
  );
  const editingSession =
    onEditingSessionChange !== undefined
      ? (controlledEditing ?? null)
      : internalEditing;
  const setEditingSession = onEditingSessionChange ?? setInternalEditing;
  // First-time H2H picks (cascade to all sessions) also happen in the focus
  // overlay; this tracks whether it's open (from the start CTA, or auto-opened
  // by the parent right after the Top 5 save).
  const [internalInitialPicksOpen, setInternalInitialPicksOpen] =
    useState(false);
  const initialPicksOpen =
    onInitialPicksOpenChange !== undefined
      ? (controlledInitialPicksOpen ?? false)
      : internalInitialPicksOpen;
  const setInitialPicksOpen =
    onInitialPicksOpenChange ?? setInternalInitialPicksOpen;
  const h2hPredictions = useQuery(api.h2h.myH2HPredictionsForRace, {
    raceId: race._id,
  });
  const matchups = useQuery(api.h2h.getMatchupsForSeason, {
    round: race.round,
    season: race.season,
  });
  // Same subscription the page's Top 5 half already holds, so this is a cache
  // hit. The Top 5 being edited (or, for a first card, the one the cascade
  // just saved) answers the duels it covers before the overlay opens.
  const weekendTop5 = useQuery(api.predictions.myWeekendPredictions, {
    raceId: race._id,
  });
  const now = useNow();
  const selectedSessionLockTime = getRaceSessionLockAt(race, selectedSession);
  const selectedSessionLocked = now >= selectedSessionLockTime;
  const isLoadingPredictions =
    h2hPredictions === undefined || matchups === undefined;
  const canEditSelectedSession = Boolean(
    canManagePredictions &&
    !isLoadingPredictions &&
    hasH2HPredictions &&
    !selectedSessionLocked,
  );
  const selectedSessionHasH2H =
    !isLoadingPredictions && h2hPredictions?.[selectedSession] != null;
  // Duel picks a lock wrote from the player's default picks. Only a locked
  // session can have them, so an open one never asks.
  const defaultApplied = useQuery(
    api.defaultPicks.getMyDefaultAppliedForRace,
    selectedSessionLocked ? { raceId: race._id } : 'skip',
  );
  const selectedSessionIsDefault =
    selectedSessionHasH2H &&
    defaultAppliedForSession(selectedSession, null, defaultApplied?.h2h).h2h;

  // H2H picks sharing (this section only renders before the session has
  // published results, so these are always pre-result picks).
  const me = useQuery(api.users.me, {});
  const selectedSessionH2HPicks = h2hPredictions?.[selectedSession] ?? null;
  const myH2HPickCodes = (matchups ?? [])
    .map((matchup) => {
      const pickId = selectedSessionH2HPicks?.[matchup._id];
      if (pickId === matchup.driver1._id) {
        return matchup.driver1.code;
      }
      if (pickId === matchup.driver2._id) {
        return matchup.driver2.code;
      }
      return null;
    })
    .filter((code): code is string => code != null);
  const canShareH2HPicks =
    selectedSessionHasH2H &&
    !selectedSessionIsDefault &&
    myH2HPickCodes.length > 0;
  const h2hPicksShareText = canShareH2HPicks
    ? buildH2HPicksShareText({
        raceName: race.name,
        sessionLabel: SESSION_LABELS[selectedSession],
        winnerCodes: myH2HPickCodes,
        accountHandle: siteConfig.social.x.handle,
      })
    : '';
  const h2hPicksShareUrl = canShareH2HPicks
    ? `${siteConfig.url}/races/${race.slug}?${new URLSearchParams({
        ...encodeShareCardSearch({
          variant: 'h2h_picks',
          session: selectedSession,
          winners: myH2HPickCodes,
          by: me?.displayName || me?.username || undefined,
        }),
        utm_source: 'x',
        utm_medium: 'social',
        utm_campaign: 'share_h2h_picks',
      }).toString()}`
    : '';

  // Defensive: a chained auto-open from the Top 5 save, or an overlay left
  // open across a tab that outlived this race's window, must not stay
  // reachable once `submitH2HPredictions` would refuse it anyway.
  const overlayOpen =
    canManagePredictions && (initialPicksOpen || editingSession !== null);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  function closeOverlay() {
    setShowCloseConfirm(false);
    setInitialPicksOpen(false);
    setEditingSession(null);
    onEditingDirtyChange?.(false);
  }

  function requestCloseOverlay() {
    if (hasUnsavedEditingChanges) {
      setShowCloseConfirm(true);
      return;
    }
    closeOverlay();
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          {!compact && (
            <StepBadge step={2} done={Boolean(selectedSessionHasH2H)} />
          )}
          <h2
            className={
              compact
                ? 'text-sm font-semibold text-text'
                : 'text-xl font-semibold text-text'
            }
          >
            {compact ? (
              'Head-to-Head'
            ) : (
              <>
                <span className="sm:hidden">H2H Predictions</span>
                <span className="hidden sm:inline">
                  Head-to-Head Predictions
                </span>
              </>
            )}
          </h2>
          {selectedSessionIsDefault ? <DefaultPicksLabel /> : null}
          {/* Locked shows as the absence of Edit, not as a badge: the
              session line above already says "Locked" once for both halves.
              See `top5HeaderAside`. */}
          {hasH2HPredictions && canEditSelectedSession && (
            <Button
              variant="text"
              size="inline"
              leftIcon={Pencil}
              onClick={() => setEditingSession(selectedSession)}
              title={`Edit ${SESSION_LABELS[selectedSession]} H2H Predictions`}
              data-testid="h2h-edit-button"
            >
              <span className="hidden sm:inline">Edit</span>
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canManagePredictions &&
            showRandomizeButton &&
            hasPredictions !== undefined &&
            hasH2HPredictions !== undefined && (
              <RandomizeButton
                raceId={race._id}
                hasPredictions={hasPredictions}
                hasH2HPredictions={hasH2HPredictions}
              />
            )}
        </div>
      </div>

      <ErrorBoundary>
        {isLoadingPredictions ? (
          <InlineLoader />
        ) : hasH2HPredictions || selectedSessionIsDefault ? (
          <>
            <H2HWinnersStrip
              matchups={matchups}
              selections={h2hPredictions?.[selectedSession] ?? {}}
            />
            {(canShareH2HPicks || shareSlot) && (
              // Top 5 first, so the share row runs in the same order as the
              // two rows of picks above it.
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {shareSlot}
                {canShareH2HPicks && (
                  <ShareOnXButton
                    text={h2hPicksShareText}
                    url={h2hPicksShareUrl}
                    analyticsEvent="h2h_picks_shared_x"
                    analyticsProps={{
                      race_slug: race.slug,
                      session_type: selectedSession,
                    }}
                    label="Share my H2H"
                  />
                )}
              </div>
            )}
          </>
        ) : canManagePredictions ? (
          <StartPicksCta
            icon={Swords}
            description="Pick each team-mate matchup once. We'll apply it across the weekend, and you can edit sessions before they start."
            actionLabel="Pick H2H Winners"
            onStart={() => setInitialPicksOpen(true)}
            data-testid="h2h-start-button"
          />
        ) : null}
      </ErrorBoundary>

      {matchups !== undefined && (
        <PicksFocusOverlay
          open={overlayOpen}
          onClose={requestCloseOverlay}
          suspended={showCloseConfirm}
          title={
            editingSession
              ? `${SESSION_LABELS[editingSession]}: Head-to-Head`
              : 'Head-to-Head Predictions'
          }
          subtitle={
            editingSession
              ? 'Applies to this session only'
              : 'Applies to every session this weekend'
          }
        >
          <H2HPredictionForm
            raceId={race._id}
            matchups={matchups}
            topFivePositions={topFivePositionsFor(
              weekendTop5?.predictions,
              editingSession ?? selectedSession,
            )}
            sessionType={editingSession ?? undefined}
            existingPicks={
              editingSession
                ? (h2hPredictions?.[editingSession] ?? undefined)
                : undefined
            }
            onSuccess={closeOverlay}
            onDirtyChange={onEditingDirtyChange}
            renderInsight={(matchup) => (
              <H2HDuelFormGuide
                matchup={matchup}
                sessionType={editingSession ?? undefined}
                raceId={race._id}
                season={race.season}
              />
            )}
          />
        </PicksFocusOverlay>
      )}
      <ConfirmDialog
        open={showCloseConfirm}
        onClose={() => setShowCloseConfirm(false)}
        onConfirm={closeOverlay}
        title="Close without saving?"
        description="You have unsaved H2H changes. We'll keep them as a draft on this device, but they won't count until you save them."
        confirmLabel="Close Without Saving"
      />
    </div>
  );
}

function topFivePositionsFor(
  predictions: Partial<Record<SessionType, string[] | null>> | undefined,
  session: SessionType,
): Record<string, number> | undefined {
  const picks =
    predictions?.[session] ??
    Object.values(predictions ?? {}).find((candidate) => candidate != null);
  return picks ? topFivePositions(picks) : undefined;
}
