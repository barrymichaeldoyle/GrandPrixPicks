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

import { nightPanelRow } from '../components/night/classes';
import { PlayerHelmet } from '../components/night/Helmet';
import { NightSwitch } from '../components/night/NightSwitch';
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
import { shortRaceName } from '../lib/raceNames';
import { useRefreshSpinner } from '../lib/useRefreshSpinner';
import { useMobileConfig } from '../providers/mobile-config';
import { useToast } from '../providers/ToastProvider';
import { colors } from '../theme/tokens';
import {
  ActivityIndicator,
  FlatList,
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
  actorUserId?: string;
  actorHelmetColor?: string;
  actorCarColor?: string;
  actorAccessory?: string | null;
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
  { value: 'announcements', label: 'Announcements' },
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
      showToast(
        userFacingMessage(
          err,
          'Your notifications weren’t marked read. Try again.',
        ),
        'error',
      );
    }
  }

  if (!convexEnabled) {
    return (
      <View className="flex-1">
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
      <View className="flex-1">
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
        title="Your notifications"
        description="Session locks, results and announcements."
      />
    );
    if (!tabChrome) {
      return signedOut;
    }
    return (
      <View className="flex-1">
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
        className="min-h-[44px] justify-center"
        onPress={() => void handleMarkAll()}
      >
        <Text className="text-[15px] font-black text-accent">
          Mark all read
        </Text>
      </Pressable>
    ) : null;

  const isDefaultView = filter === 'all' && !unreadOnly;
  const isResolving =
    status === 'LoadingFirstPage' ||
    (notifications.length === 0 && status !== 'Exhausted');
  // "You've read them all" and "there are none" are different facts.
  const readThemAll = unreadOnly && (counts?.counts[filter]?.total ?? 0) > 0;

  const filters = (
    <View className="gap-2.5 pt-3 pb-3">
      <NativeScrollView
        contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
        horizontal
        showsHorizontalScrollIndicator={false}
        // Out to the screen's edges, so a cut-off chip says there are more.
        style={{ marginHorizontal: -16 }}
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
              className={`min-h-[44px] flex-row items-center gap-1.5 rounded-full border-4 border-ink px-3.5 ${
                selected ? 'bg-foreground' : 'bg-panel'
              }`}
              key={value}
              onPress={() => {
                void Haptics.selectionAsync();
                setFilter(value);
              }}
            >
              <Text
                className={`text-[15px] font-black ${
                  selected ? 'text-ink' : 'text-foreground'
                }`}
              >
                {label}
              </Text>
              {unreadHere > 0 ? (
                <Text
                  className={`text-[15px] font-black ${
                    selected ? 'text-ink' : 'text-accent'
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
          <NightSwitch
            accessibilityLabel="Unread only"
            onValueChange={setUnreadOnly}
            value={unreadOnly}
          />
          <Text className="text-foreground text-[16px] font-bold">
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
          <View className="pt-12">
            <EmptyState
              icon="notifications-outline"
              title="No notifications yet"
            />
          </View>
        ) : (
          <EmptyState
            action={
              <Pressable
                accessibilityRole="button"
                className="min-h-[44px] justify-center"
                onPress={() => {
                  setFilter('all');
                  setUnreadOnly(false);
                }}
              >
                <Text className="text-[16px] font-black text-accent">
                  Show all notifications
                </Text>
              </Pressable>
            }
            icon="notifications-outline"
            title={readThemAll ? 'Nothing unread here' : 'Nothing here yet'}
          />
        )
      }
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
          progressBackgroundColor={colors.surface}
          refreshing={refreshing}
          tintColor={colors.accent}
        />
      }
      renderItem={({ item, index }) => (
        <NotificationRow
          first={index === 0}
          last={index === notifications.length - 1}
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
    <View className="flex-1 pt-3">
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
      <Text className="text-muted flex-1 text-[15px] font-bold">
        {subtitle ?? ''}
      </Text>
      {action ?? null}
    </View>
  );
}

/** Rows share one panel, so the first and last carry its corners. */
function NotificationRow({
  notification,
  first,
  last,
  onPress,
}: {
  notification: Notification;
  first: boolean;
  last: boolean;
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
      className={`${nightPanelRow} active:opacity-70 ${isUnread ? 'bg-row-hover' : 'bg-panel'}`}
      onPress={onPress}
      style={{
        borderBottomLeftRadius: last ? 22 : 0,
        borderBottomRightRadius: last ? 22 : 0,
        borderBottomWidth: last ? 4 : 0,
        borderColor: colors.ink,
        borderLeftWidth: 4,
        borderRightWidth: 4,
        borderTopLeftRadius: first ? 22 : 0,
        borderTopRightRadius: first ? 22 : 0,
        borderTopWidth: first ? 4 : 3,
        minHeight: 64,
      }}
    >
      <NotificationIcon notification={notification} />
      <View className="min-w-0 flex-1 pl-1">
        <Text
          className={`text-[16px] leading-[20px] ${isUnread ? 'text-foreground font-black' : 'text-muted font-bold'}`}
        >
          {title}
        </Text>
        <Text className="text-muted text-[14px] leading-[18px]">
          {subtitle ? `${shortRaceName(subtitle)} · ${time}` : time}
        </Text>
      </View>
      {isUnread ? (
        <View className="h-[14px] w-[14px] rounded-full border-[3px] border-ink bg-accent" />
      ) : null}
    </Pressable>
  );
}

const ICONS = {
  results_published: 'trophy',
  results_amended: 'alert',
  announcement: 'megaphone',
  new_follower: 'person-add',
  season_recap: 'ribbon',
  session_locked: 'lock-closed',
} as const;

/** The player who followed you, or what the notice is about. */
function NotificationIcon({ notification }: { notification: Notification }) {
  if (notification.type === 'new_follower' && notification.actorUserId) {
    return (
      <PlayerHelmet
        player={{
          userId: notification.actorUserId,
          helmetColor: notification.actorHelmetColor,
          carColor: notification.actorCarColor,
          accessory: notification.actorAccessory,
        }}
        size={42}
      />
    );
  }
  return (
    <View className="bg-foreground h-[42px] w-[42px] items-center justify-center rounded-full border-[3px] border-ink">
      <Ionicons color={colors.ink} name={ICONS[notification.type]} size={20} />
    </View>
  );
}
