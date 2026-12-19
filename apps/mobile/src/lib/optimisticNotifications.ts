import { NOTIFICATION_FILTER_VALUES } from '@grandprixpicks/shared/notifications';
import { optimisticallyUpdateValueInPaginatedQuery } from 'convex/react';

import type { ConvexId } from '../integrations/convex/api';
import { api } from '../integrations/convex/api';

type NotificationStore = Parameters<
  typeof optimisticallyUpdateValueInPaginatedQuery
>[0];

/**
 * Every argument set the notifications list can be subscribed with: an
 * optimistic update only reaches a paginated query whose args match exactly,
 * and the screen passes its filter and unread lens.
 */
const LIST_ARGS = [
  {},
  ...NOTIFICATION_FILTER_VALUES.flatMap((filter) => [
    { filter, unreadOnly: false },
    { filter, unreadOnly: true },
  ]),
];

function updateEveryList(
  store: NotificationStore,
  update: Parameters<typeof optimisticallyUpdateValueInPaginatedQuery>[3],
) {
  for (const args of LIST_ARGS) {
    optimisticallyUpdateValueInPaginatedQuery(
      store,
      api.inAppNotifications.getMyNotifications,
      args,
      update,
    );
  }
}

export function applyMarkReadToStore(
  store: NotificationStore,
  notificationId: ConvexId<'inAppNotifications'>,
) {
  let markedUnread = false;
  updateEveryList(store, (current) => {
    if (
      String(current._id) !== String(notificationId) ||
      current.readAt !== undefined
    ) {
      return current;
    }
    markedUnread = true;
    return { ...current, readAt: Date.now() };
  });

  if (!markedUnread) {
    return;
  }

  const unread = store.getQuery(api.inAppNotifications.getMyUnreadCount, {});
  if (unread && unread.count > 0) {
    store.setQuery(
      api.inAppNotifications.getMyUnreadCount,
      {},
      {
        ...unread,
        count: unread.count - 1,
      },
    );
  }
}

export function applyMarkAllReadToStore(store: NotificationStore) {
  const now = Date.now();
  updateEveryList(store, (current) =>
    current.readAt !== undefined ? current : { ...current, readAt: now },
  );

  const unread = store.getQuery(api.inAppNotifications.getMyUnreadCount, {});
  if (unread) {
    store.setQuery(
      api.inAppNotifications.getMyUnreadCount,
      {},
      {
        count: 0,
        hasMore: false,
      },
    );
  }
}
