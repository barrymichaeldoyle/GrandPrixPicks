import { READABLE_COLUMN } from '../lib/layout';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { FeedEvent } from '../components/feed/FeedEventCard';
import { FeedEventCard } from '../components/feed/FeedEventCard';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import type { HomeStackParamList } from '../navigation/types';
import { useMobileConfig } from '../providers/mobile-config';
import { ScrollView, View } from '../tw';

type Props = NativeStackScreenProps<HomeStackParamList, 'FeedEventDetail'>;

export function FeedEventDetailScreen({ route }: Props) {
  const { convexEnabled } = useMobileConfig();
  const detail = useQuery(
    api.feed.getFeedEventByRef,
    convexEnabled ? { ref: route.params.feedEventId } : 'skip',
  );

  if (!convexEnabled) {
    return (
      <View className="flex-1">
        <EmptyState
          body="Configure Convex to view this prediction."
          icon="cloud-offline-outline"
          title="Not connected"
        />
      </View>
    );
  }

  if (detail === undefined) {
    return <LoadingScreen />;
  }

  if (detail === null) {
    return (
      <View className="flex-1">
        <EmptyState icon="alert-circle-outline" title="Not found" />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="pb-8 pt-1.5"
      contentContainerStyle={READABLE_COLUMN}
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
    >
      <FeedEventCard event={detail.event as FeedEvent} />
    </ScrollView>
  );
}
