import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { useQuery } from '@/integrations/convex/query';
import { useState } from 'react';

import { AdminBannerTab } from '@/components/admin/AdminBannerTab';
import { AdminNewsTab } from '@/components/admin/AdminNewsTab';
import { AdminVideosPanel } from '@/components/admin/AdminVideosPanel';
import { AdminRacesTab } from '@/components/admin/AdminRacesTab';
import type { AdminPredictionStatus } from '@/components/admin/AdminUsersTab';
import { AdminUsersTab } from '@/components/admin/AdminUsersTab';
import { PageHeader } from '@/components/PageHeader';
import { TabSwitch } from '@/components/TabSwitch';
import { PageLoader } from '@/components/PageLoader';

import { NotFoundPage } from '@/routes/__root';

export const Route = createFileRoute('/admin/')({
  component: AdminPage,
  head: () => ({
    meta: [
      { title: 'Admin | Grand Prix Picks' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
});

function AdminPage() {
  const isAdmin = useQuery(api.users.amIAdmin);
  const races = useQuery(api.races.listCurrentSeason)?.races;
  const [activeTab, setActiveTab] = useState<
    'races' | 'users' | 'banner' | 'news'
  >('races');
  const [selectedRaceId, setSelectedRaceId] = useState<Id<'races'> | null>(
    null,
  );
  const [sendingReminders, setSendingReminders] = useState(false);
  const triggerReminders = useMutation(api.notifications.adminTriggerReminders);

  const upcomingRaces = races?.filter((r) => r.status === 'upcoming') ?? [];
  const lockedRaces = races?.filter((r) => r.status === 'locked') ?? [];
  const finishedRaces = races?.filter((r) => r.status === 'finished') ?? [];
  const cancelledRaces = races?.filter((r) => r.status === 'cancelled') ?? [];
  const defaultSelectedRaceId =
    upcomingRaces.length > 0
      ? upcomingRaces[0]._id
      : lockedRaces.length > 0
        ? lockedRaces[0]._id
        : races && races.length > 0
          ? races[races.length - 1]._id
          : null;

  const effectiveSelectedRaceId = selectedRaceId ?? defaultSelectedRaceId;

  const predictionStatus = useQuery(
    api.users.adminPredictionStatusForRace,
    isAdmin && effectiveSelectedRaceId
      ? { raceId: effectiveSelectedRaceId }
      : 'skip',
  ) as AdminPredictionStatus | undefined;

  if (isAdmin === undefined) {
    return <PageLoader />;
  }

  if (!isAdmin) {
    return <NotFoundPage />;
  }

  return (
    <div className="min-h-screen bg-page">
      <div className="mx-auto max-w-4xl px-4 py-6">
        <PageHeader
          title="Admin"
          subtitle="Internal tools for races, results, and more."
        />
        <TabSwitch<typeof activeTab>
          value={activeTab}
          onChange={setActiveTab}
          id="admin-sections"
          panelId="admin-content"
          ariaLabel="Admin sections"
          className="mb-6 grid grid-cols-2 gap-1 rounded-sm bg-surface-sunken p-1 sm:grid-cols-4"
          buttonClassName="px-1"
          options={[
            { value: 'news', label: 'News' },
            { value: 'races', label: 'Races & Results' },
            { value: 'users', label: 'Users' },
            { value: 'banner', label: 'Banner' },
          ]}
        />
        <div
          role="tabpanel"
          id="admin-content"
          aria-labelledby={`admin-sections-${activeTab}`}
        >
          {activeTab === 'news' ? (
            <>
              <AdminNewsTab />
              <AdminVideosPanel />
            </>
          ) : activeTab === 'banner' ? (
            <AdminBannerTab />
          ) : activeTab === 'users' ? (
            <AdminUsersTab
              races={races}
              selectedRaceId={effectiveSelectedRaceId}
              onSelectRace={setSelectedRaceId}
              predictionStatus={predictionStatus}
              sendingReminders={sendingReminders}
              onSendReminders={async (raceId) => {
                setSendingReminders(true);
                try {
                  await triggerReminders({ raceId });
                } finally {
                  setSendingReminders(false);
                }
              }}
            />
          ) : (
            <AdminRacesTab
              races={races}
              upcomingRaces={upcomingRaces}
              lockedRaces={lockedRaces}
              finishedRaces={finishedRaces}
              cancelledRaces={cancelledRaces}
            />
          )}
        </div>
      </div>
    </div>
  );
}
