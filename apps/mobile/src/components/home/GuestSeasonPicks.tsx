import {
  selectionsByTeam,
  teamChoices,
} from '@grandprixpicks/shared/seasonPicksGrid';
import { SEASON_PICKS_TOP5_TITLE } from '@grandprixpicks/shared/seasonPicksSurfaces';
import { useState } from 'react';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { captureAnalyticsEvent } from '../../lib/analytics';
import {
  loadSeasonPicksDraft,
  saveSeasonPicksDraft,
  type SeasonPicksDraft,
} from '../../lib/seasonPicksDraft';
import { useSignInSheet } from '../../lib/useSignInSheet';
import { useToast } from '../../providers/ToastProvider';
import { SeasonPicksEditorModal } from '../seasonPicks/SeasonPicksEditorModal';
import { Text, View } from '../../tw';
import { NightButton } from '../night/NightButton';

/**
 * "Make your season picks" for a guest, in `StartLights` while season picks
 * are open: web's `GuestSeasonPicks`. The picks come first and the account
 * after. Every edit is kept on the device, Save asks for an account, and
 * `PendingPickSubmitter` sends the picks once there is one.
 */
export function GuestSeasonPicks({
  season,
  locks,
}: {
  season: number;
  /** "24 Feb" */
  locks: string;
}) {
  const openSignIn = useSignInSheet();
  const { showToast } = useToast();
  const [draft, setDraft] = useState<SeasonPicksDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const grid = useQuery(api.seasonPicks.getSeasonPicksGrid, {
    season,
    scope: 'season_picks',
  });

  async function start() {
    setDraft(await loadSeasonPicksDraft(season));
    setEditing(true);
    captureAnalyticsEvent('season_picks_editor_opened', {
      season,
      signed_in: false,
      surface: 'home',
    });
  }

  return (
    <>
      <View className="gap-2">
        <NightButton
          disabled={grid === undefined}
          label="Make your season picks"
          onPress={() => {
            void start();
          }}
          size="lg"
        />
        <Text className="text-foreground text-center text-[15px] font-bold">
          {`Locks ${locks}`}
        </Text>
      </View>
      {editing && grid ? (
        <SeasonPicksEditorModal
          errorMessage="Your season picks weren’t saved. Try again."
          grid={grid}
          initialSelections={selectionsByTeam(draft?.teammatePicks ?? [])}
          initialTopFive={draft?.topFive ?? []}
          onClose={() => setEditing(false)}
          onEdit={({ topFive, selections }) => {
            void saveSeasonPicksDraft(season, {
              topFive: [...topFive],
              teammatePicks: teamChoices(grid, selections),
              awaitingAccount: false,
            });
          }}
          onSave={async (topFive, teammatePicks) => {
            await saveSeasonPicksDraft(season, {
              topFive,
              teammatePicks,
              awaitingAccount: true,
            });
            captureAnalyticsEvent('season_picks_signin_prompted', {
              season,
              surface: 'home',
            });
            setEditing(false);
            showToast('Sign in and these picks go straight in', 'success');
            openSignIn();
          }}
          saveLabel="Save season picks"
          savesOnDevice
          title={`${season} season picks`}
          top5Title={SEASON_PICKS_TOP5_TITLE}
        />
      ) : null}
    </>
  );
}
