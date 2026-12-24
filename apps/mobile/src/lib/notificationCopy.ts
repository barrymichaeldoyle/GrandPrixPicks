import { SESSION_LABELS_FULL } from '@grandprixpicks/shared/sessions';

export type NotificationContent = {
  type:
    | 'results_published'
    | 'results_amended'
    | 'session_locked'
    | 'announcement'
    | 'new_follower'
    | 'season_recap';
  actorUsername?: string;
  actorDisplayName?: string;
  raceName?: string;
  sessionType?: string;
  title?: string;
  body?: string;
};

// Keep points and amendment details out of the inbox for anyone watching later.
export function notificationCopy(n: NotificationContent) {
  switch (n.type) {
    case 'season_recap':
    case 'announcement':
      return {
        title:
          n.title ??
          (n.type === 'announcement'
            ? 'Announcement'
            : 'Your season recap is ready'),
        subtitle: n.body,
      };
    case 'new_follower':
      return {
        title: `${n.actorDisplayName ?? n.actorUsername ?? 'A player'} followed you`,
        subtitle: undefined,
      };
  }
  const session =
    n.sessionType &&
    Object.prototype.hasOwnProperty.call(SESSION_LABELS_FULL, n.sessionType)
      ? SESSION_LABELS_FULL[n.sessionType as keyof typeof SESSION_LABELS_FULL]
      : undefined;
  const results = session ? `${session} results` : 'Results';
  const title =
    n.type === 'session_locked'
      ? `${session ?? 'Session'} locked`
      : n.type === 'results_amended'
        ? `${results} updated`
        : results;
  return { title, subtitle: n.raceName };
}
