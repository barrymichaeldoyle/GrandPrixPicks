import {
  notificationCopy,
  type NotificationContent,
} from '../lib/notificationCopy';
import { READABLE_COLUMN } from '../lib/layout';
import { Ionicons } from '../components/ui/Ionicons';
import {
  NOTIFICATION_PAGE_SIZE,
  type NotificationFilter,
} from '@grandprixpicks/shared/notifications';
import { useEffect, useState } from 'react';
import { ScrollView as NativeScrollView } from 'react-native';
import { useMutation } from 'convex/react';
import { usePaginatedQuery, useQuery } from '../integrations/convex/query';
import * as Haptics from 'expo-haptics';

import { SignedOutState } from '../components/SignedOutState';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import {
  CHROME_END_PADDING,
  CollapsingChrome,
  TabChrome,
} from '../components/ui/TabChrome';
import { useHideOnScroll } from '../hooks/useHideOnScroll';
import type { ConvexId } from '../integrations/convex/api';
import { api } from '../integrations/convex/api';
import {
  applyMarkAllReadToStore,
  applyMarkReadToStore,
} from '../lib/optimisticNotifications';
import { useRefreshSpinner } from '../lib/useRefreshSpinner';
import { useMobileConfig } from '../providers/mobile-config';
import { useToast } from '../providers/ToastProvider';
import { colors } from '../theme/tokens';
import {
  ActivityIndicator,
  FlatList,
  Switch,
  Pressable,
  RefreshControl,
  Text,
  View,
} from '../tw';
import { routePushUrl } from '../lib/pushRouting';
import { userFacingMessage } from '../lib/userFacingError';
import { formatRelativeTime } from '@grandprixpicks/shared/dates';

type Notification = NotificationContent & {
  _id: ConvexId<'inAppNotifications'>;
  readAt?: number;
  createdAt: number;
  raceId?: string;
  raceSlug?: string;
  linkPath?: string;
};

/**
 * Where a row opens: the same place its push does. A results push opens the
 * round's weekend leaderboard (`push.ts`), so the row does too; it used to
 * fall back to the race page, a different screen for the same notice.
 */
/** The categories web's chip row offers, with its short labels. */
const FILTERS: { value: NotificationFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'results', label: 'Results' },
  { value: 'locked', label: 'Locks' },
  { value: 'announcements', label: 'News' },
  { value: 'followers', label: 'Followers' },
];

function notificationPath(item: Notification): string | undefined {
  if (item.linkPath) {
    return item.linkPath;
  }
  if (
    (item.type === 'results_published' || item.type === 'results_amended') &&
    item.raceId
  ) {
    return `/leaderboard?time=weekend&raceId=${item.raceId}`;
  }
  return item.raceSlug ? `/races/${item.raceSlug}` : undefined;
}

export function NotificationsScreen({
  tabChrome = false,
}: {
  /**
   * The notifications tab has no native stack header, so it carries compact
   * chrome that hides on scroll. Pushed from Home or More, the stack already
   * titles the screen — repeating it here read as a glitch.
   */
  tabChrome?: boolean;
}) {
  const { convexEnabled } = useMobileConfig();
  const { refreshing, onRefresh } = useRefreshSpinner();
  const { showToast } = useToast();
  const hide = useHideOnScroll();
  // The filters are query arguments, as on web: an empty list means the
  // category is empty, not that it is missing from the loaded page.
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { results, status, loadMore } = usePaginatedQuery(
    api.inAppNotifications.getMyNotifications,
    convexEnabled ? { filter, unreadOnly } : 'skip',
    { initialNumItems: NOTIFICATION_PAGE_SIZE },
  );
  const counts = useQuery(
    api.inAppNotifications.getMyNotificationCounts,
    convexEnabled ? {} : 'skip',
  );
  // A filtered page can come back short without being the end of the
  // category, so keep pulling while the list is empty and there is more.
  useEffect(() => {
    if (status === 'CanLoadMore' && results.length === 0) {
      loadMore(NOTIFICATION_PAGE_SIZE);
    }
  }, [status, results.length, loadMore]);
  const unread = useQuery(
    api.inAppNotifications.getMyUnreadCount,
    convexEnabled ? {} : 'skip',
  );
  const markRead = useMutation(
    api.inAppNotifications.markRead,
  ).withOptimisticUpdate((store, args) => {
    applyMarkReadToStore(store, args.notificationId);
  });
  const markAllRead = useMutation(
    api.inAppNotifications.markAllRead,
  ).withOptimisticUpdate((store) => {
    applyMarkAllReadToStore(store);
  });

  async function handleMarkAll() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await markAllRead({});
      showToast('All notifications marked read', 'success');
    } catch (err) {
      showToast(userFacingMessage(err, 'Could not mark all read'), 'error');
    }
  }

  if (!convexEnabled) {
    return (
      <View className="flex-1 bg-page">
        {tabChrome ? <TabChrome title="Notifications" /> : null}
        <View className="px-4 pt-3">
          {tabChrome ? null : <Header subtitle="Notifications" />}
          <EmptyState
            body="Configure Convex to receive notifications."
            icon="notifications-off-outline"
            title="Not connected"
          />
        </View>
      </View>
    );
  }

  // Only block on identity. The list handles loading between filters.
  if (unread === undefined) {
    return (
      <View className="flex-1 bg-page">
        {tabChrome ? <TabChrome title="Notifications" /> : null}
        <LoadingScreen />
      </View>
    );
  }

  // `getMyUnreadCount` returns null for a reader with no identity, which is
  // the screen's auth signal. This used to be an EmptyState reading "Sign in
  // required" with no way to do so, which was a dead end even while the tabs
  // were gated and everyone arriving here had an account.
  if (unread === null) {
    const signedOut = (
      <SignedOutState
        title="Race alerts"
        description="Sign in for session results, pick reminders and updates about new followers."
      />
    );
    if (!tabChrome) {
      return signedOut;
    }
    return (
      <View className="flex-1 bg-page">
        <TabChrome title="Notifications" />
        {signedOut}
      </View>
    );
  }

  const notifications = results as Notification[];
  const unreadCount = unread.count;
  const unreadLabel = unread.hasMore ? `${unreadCount}+` : `${unreadCount}`;
  const markAll =
    unreadCount > 0 ? (
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => void handleMarkAll()}
      >
        <Text className="text-xs font-bold text-accent">Mark all read</Text>
      </Pressable>
    ) : null;

  const isDefaultView = filter === 'all' && !unreadOnly;
  const isResolving =
    status === 'LoadingFirstPage' ||
    (notifications.length === 0 && status !== 'Exhausted');
  const categoryLabel =
    FILTERS.find((f) => f.value === filter)?.label.toLowerCase() ?? 'new';
  // "You've read them all" and "there are none" are different facts.
  const readThemAll = unreadOnly && (counts?.counts[filter]?.total ?? 0) > 0;

  const filters = (
    <View className="gap-2.5 pt-3 pb-3">
      <NativeScrollView
        contentContainerStyle={{ gap: 8 }}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {FILTERS.map(({ value, label }) => {
          const selected = value === filter;
          const unreadHere = counts?.counts[value]?.unread ?? 0;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={
                unreadHere > 0 ? `${label}, ${unreadHere} unread` : label
              }
              className={`min-h-11 flex-row items-center gap-1.5 rounded-sm px-3 ${
                selected ? 'bg-button-accent' : 'bg-broadcast-row'
              }`}

              key={value}
              onPress={() => {
                void Haptics.selectionAsync();
                setFilter(value);
              }}
            >
              <Text
                className={`text-xs font-bold ${
                  selected ? 'text-text-on-accent' : 'text-muted'
                }`}
              >
                {label}
              </Text>
              {unreadHere > 0 ? (
                <Text
                  className={`text-xs font-bold ${
                    selected ? 'text-text-on-accent' : 'text-accent'
                  }`}
                >
                  {unreadHere}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </NativeScrollView>
      <View className="min-h-11 flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <Switch
            accessibilityLabel="Unread only"
            value={unreadOnly}
            onValueChange={setUnreadOnly}
            thumbColor={colors.text}
            trackColor={{
              false: colors.surfaceMuted,
              true: colors.buttonAccent,
            }}
            ios_backgroundColor={colors.surfaceMuted}
          />
          <Text className="text-foreground text-sm font-semibold">
            Unread only
          </Text>
        </View>
        {tabChrome ? markAll : null}
      </View>
    </View>
  );
  const list = (
    <FlatList
      contentContainerClassName="px-4"
      contentContainerStyle={{
        ...READABLE_COLUMN,
        paddingBottom: 24 + (tabChrome ? CHROME_END_PADDING : 0),
      }}
      data={notifications}
      keyExtractor={(item) => String(item._id)}
      ListHeaderComponent={filters}
      ListEmptyComponent={
        isResolving ? (
          <View className="items-center py-10">
            <ActivityIndicator color={colors.textMuted} />
          </View>
        ) : isDefaultView ? (
          <EmptyState
            icon="notifications-outline"
            title="No notifications yet"
          />
        ) : (
          <EmptyState
            action={
              <Pressable
                accessibilityRole="button"
                className="mt-2"
                hitSlop={8}
                onPress={() => {
                  setFilter('all');
                  setUnreadOnly(false);
                }}
              >
                <Text className="text-xs font-bold text-accent">
                  Show all notifications
                </Text>
              </Pressable>
            }
            icon="notifications-outline"
            title={
              readThemAll ? 'Nothing unread here' : `No ${categoryLabel} yet`
            }
          />
        )
      }
      ItemSeparatorComponent={RowSeparator}
      // Paging on scroll rather than a button: a phone list has no obvious
      // bottom edge to put one against.
      onEndReached={() => {
        if (status === 'CanLoadMore') {
          loadMore(NOTIFICATION_PAGE_SIZE);
        }
      }}
      // Two screens ahead, so the next page lands before the reader does.
      onEndReachedThreshold={2}
      // Held while there are older notifications, not only during a request,
      // so the list's height does not change under the reader's thumb.
      ListFooterComponent={
        status === 'CanLoadMore' || status === 'LoadingMore' ? (
          <View className="h-14 items-center justify-center">
            {status === 'LoadingMore' ? (
              <ActivityIndicator color={colors.textMuted} />
            ) : null}
          </View>
        ) : undefined
      }
      {...(tabChrome ? hide.scrollProps : {})}
      refreshControl={
        <RefreshControl
          colors={[colors.accent]}
          onRefresh={onRefresh}
          refreshing={refreshing}
          tintColor={colors.accent}
        />
      }
      renderItem={({ item }) => (
        <NotificationRow
          notification={item}
          onPress={() => {
            if (!item.readAt) {
              void Haptics.selectionAsync();
              void markRead({ notificationId: item._id });
            }
            // Same destinations as the push for this notification.
            routePushUrl(notificationPath(item));
          }}
        />
      )}
      showsVerticalScrollIndicator={false}
    />
  );

  if (tabChrome) {
    return (
      <CollapsingChrome
        chrome={<TabChrome title="Notifications" />}
        sheetStyle={hide.sheetStyle}
      >
        {list}
      </CollapsingChrome>
    );
  }

  return (
    <View className="flex-1 bg-page pt-3">
      <View className="px-4">
        <Header
          action={markAll}
          subtitle={
            unreadCount > 0
              ? `${unreadLabel} unread`
              : notifications.length > 0
                ? "You're all caught up"
                : undefined
          }
        />
      </View>
      {list}
    </View>
  );
}

function Header({
  subtitle,
  action,
}: {
  /** Omitted entirely when the list is empty: the empty state says it better. */
  subtitle?: string;
  action?: React.ReactNode;
}) {
  // The nav bar already titles this screen "Notifications" — repeating it
  // here read as a glitch, so the page header carries only the status line.
  return (
    <View className="flex-row items-center justify-between gap-3 pb-3">
      <Text className="text-muted flex-1 text-xs">{subtitle ?? ''}</Text>
      {action ?? null}
    </View>
  );
}

function NotificationRow({
  notification,
  onPress,
}: {
  notification: Notification;
  onPress: () => void;
}) {
  const isUnread = !notification.readAt;
  const { title, subtitle } = notificationCopy(notification);
  const time = formatRelativeTime(notification.createdAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[isUnread ? 'Unread' : null, title, subtitle, time]
        .filter(Boolean)
        .join(', ')}
      className={`flex-row items-center gap-3 p-3 active:opacity-70 ${isUnread ? 'bg-broadcast-hover' : 'bg-broadcast-row'}`}
      onPress={onPress}
    >
      <NotificationIcon notification={notification} />
      <View className="flex-1 gap-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-foreground flex-1 text-sm font-bold">
            {title}
          </Text>
          {isUnread ? (
            <View className="h-2 w-2 rounded-full bg-accent" />
          ) : null}
          <Text className="text-muted text-xs">{time}</Text>
        </View>
        {subtitle ? (
          <Text className="text-muted text-[13px]">{subtitle}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function NotificationIcon({ notification }: { notification: Notification }) {
  if (notification.type === 'results_published') {
    return (
      <View className="h-9 w-9 items-center justify-center rounded-full bg-accent-muted">
        <Ionicons color={colors.accent} name="trophy" size={18} />
      </View>
    );
  }
  if (notification.type === 'results_amended') {
    return (
      <View className="h-9 w-9 items-center justify-center rounded-full bg-warning/20">
        <Ionicons color={colors.warning} name="alert-circle" size={18} />
      </View>
    );
  }
  if (notification.type === 'announcement') {
    return (
      <View className="h-9 w-9 items-center justify-center rounded-full bg-accent/20">
        <Ionicons color={colors.accent} name="megaphone" size={18} />
      </View>
    );
  }
  if (notification.type === 'new_follower') {
    return (
      <View className="h-9 w-9 items-center justify-center rounded-full bg-accent/20">
        <Ionicons color={colors.accent} name="person-add" size={18} />
      </View>
    );
  }
  if (notification.type === 'season_recap') {
    return (
      <View className="h-9 w-9 items-center justify-center rounded-full bg-accent-muted">
        <Ionicons color={colors.accent} name="ribbon" size={18} />
      </View>
    );
  }
  return (
    <View className="h-9 w-9 items-center justify-center rounded-full bg-warning/20">
      <Ionicons color={colors.warning} name="lock-closed" size={18} />
    </View>
  );
}

/** Module scope: an inline component type remounted every separator per render. */
function RowSeparator() {
  return <View className="h-[2px] bg-broadcast-base" />;
}
