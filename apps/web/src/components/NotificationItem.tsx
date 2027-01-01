import { sanitizeInternalPath } from '@grandprixpicks/shared/internalPath';
import type { Id } from '@convex-generated/dataModel';
import { SESSION_LABELS } from '@/lib/sessions';
import { Link } from '@tanstack/react-router';
import { Check, Gavel, Lock, Megaphone, Trophy, UserPlus } from 'lucide-react';
import type { ReactNode } from 'react';

import { abbreviateGrandPrix } from '@/lib/display';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { PlayerHelmet } from './night/PlayerHelmet';
import { RaceFlag } from './RaceFlag';
import { formatRelativeTime } from '@grandprixpicks/shared/dates';

export type Notification = {
  _id: Id<'inAppNotifications'>;
  type:
    | 'results_published'
    | 'results_amended'
    | 'session_locked'
    | 'announcement'
    | 'new_follower'
    | 'season_recap';
  readAt?: number;
  createdAt: number;
  raceId?: Id<'races'>;
  sessionType?: 'quali' | 'sprint_quali' | 'sprint' | 'race';
  raceName?: string;
  raceSlug?: string;
  // announcement + season_recap
  title?: string;
  body?: string;
  linkPath?: string;
  // new_follower
  actorUserId?: Id<'users'>;
  actorUsername?: string;
  actorDisplayName?: string;
  actorHelmetColor?: string;
  actorCarColor?: string;
  actorAccessory?: string | null;
};

/**
 * The row's identity slot: the country flag, wearing a small badge for the
 * kind of notification it is. A new follower leads with their own helmet.
 *
 * These rows used to carry a type roundel on the left *and* a flag inside a
 * bordered chip below the title, which is two icons to say one thing. The flag
 * is the part that distinguishes one row from the next — four "results are in"
 * rows differ only by which weekend they belong to — so it takes the slot, and
 * the type rides along as a badge rather than a whole extra element.
 */
function NotificationIcon({
  countryCode,
  tone,
  icon: Icon,
}: {
  countryCode: string | null;
  tone: 'plain' | 'warning';
  icon: typeof Trophy;
}) {
  const mark = tone === 'warning' ? 'bg-warning text-ink' : 'bg-text text-ink';

  if (!countryCode) {
    return (
      <span
        className={`flex size-10 items-center justify-center rounded-full border-2 border-ink ${mark}`}
      >
        <Icon className="size-5" strokeWidth={2.75} aria-hidden />
      </span>
    );
  }

  return (
    <span className="relative inline-flex">
      <RaceFlag countryCode={countryCode} size="lg" />
      <span
        className={`absolute -right-2 -bottom-2 flex size-6 items-center justify-center rounded-full border-2 border-ink ${mark}`}
      >
        <Icon className="size-3.5" strokeWidth={3} aria-hidden />
      </span>
    </span>
  );
}

/**
 * One line under the title carrying every scrap of context: which weekend,
 * and when.
 *
 * Both used to cost a line of their own — the race in a bordered chip, the
 * timestamp in a full-height column pinned bottom-right whose width squeezed
 * the title into wrapping. Folding them together took roughly a third off the
 * row height, which on a phone is the difference between four notifications
 * and six.
 */
function NotificationMeta({
  createdAt,
  raceName,
  sessionLabel,
}: {
  createdAt: number;
  raceName?: string;
  /** Only where the title does not already name the session. */
  sessionLabel?: string;
}) {
  const created = new Date(createdAt);
  const parts = [
    raceName ? abbreviateGrandPrix(raceName) : null,
    sessionLabel ?? null,
  ].filter((part): part is string => Boolean(part));

  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-text-muted">
      {parts.map((part, index) => (
        <span key={part} className="flex items-center gap-x-1.5">
          <span
            className={index === 0 ? 'font-bold text-text-soft' : undefined}
          >
            {part}
          </span>
          <span aria-hidden>·</span>
        </span>
      ))}
      <time dateTime={created.toISOString()} title={created.toLocaleString()}>
        {formatRelativeTime(createdAt)}
      </time>
    </p>
  );
}

function NotificationRowBody({
  leading,
  title,
  trailing,
  meta,
  unreadLabel,
}: {
  leading: ReactNode;
  title: ReactNode;
  trailing?: ReactNode;
  meta: ReactNode;
  unreadLabel: ReactNode;
}) {
  return (
    <div className="flex min-h-18 items-center gap-4 px-3 py-3 sm:px-4">
      <div className="flex w-12 shrink-0 items-center justify-center">
        {leading}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2 pr-5">
          <p className="min-w-0 flex-1 text-base leading-snug font-bold">
            {unreadLabel}
            {title}
          </p>
          {trailing}
        </div>
        {meta}
      </div>
    </div>
  );
}

function NotificationRow({
  children,
  unreadControl,
}: {
  children: ReactNode;
  unreadControl: ReactNode;
}) {
  return (
    <li className="relative">
      {children}
      {unreadControl}
    </li>
  );
}

export function NotificationItem({
  notification,
  onClose,
  onMarkRead,
}: {
  notification: Notification;
  onClose?: () => void;
  onMarkRead: (id: Id<'inAppNotifications'>) => void;
}) {
  const isUnread = !notification.readAt;

  function markRead() {
    onMarkRead(notification._id);
  }

  function handleClick() {
    if (isUnread) {
      markRead();
    }
    onClose?.();
  }

  const sessionLabel = notification.sessionType
    ? SESSION_LABELS[notification.sessionType]
    : '';

  const itemClass = `block w-full text-left transition-colors hover:bg-row-hover ${isUnread ? 'bg-panel' : ''}`;

  const countryCode = notification.raceSlug
    ? getCountryCodeForRace({ slug: notification.raceSlug })
    : null;

  /**
   * Every row is the same three parts: identity on the left, a one-line title
   * with an optional trailing pill, and a meta line under it.
   *
   * `pr-5` on the title line, always, is what reserves the corner the
   * mark-as-read control is positioned over — read and unread rows have to
   * share one layout, or marking a row read would reflow it under the thumb
   * that just did it.
   */
  /**
   * The row is one big link, so the per-item control cannot live inside it —
   * nested interactive elements are invalid and unreachable by keyboard. It is
   * positioned over the dot's corner instead, and doubles as the unread marker.
   */
  const unreadControl = isUnread ? (
    <button
      type="button"
      onClick={markRead}
      // top-2/right-2 puts the 24px hit area's centre exactly where the old
      // static dot sat, so nothing moves when a row is read.
      className="group/read absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-panel-deep"
    >
      <span className="sr-only">Mark as read</span>
      <span
        aria-hidden
        className="size-3 rounded-full bg-accent group-hover/read:hidden"
      />
      <Check
        aria-hidden
        strokeWidth={4}
        className="hidden size-4 text-accent group-hover/read:block"
      />
    </button>
  ) : null;

  const unreadLabel = isUnread ? (
    <span className="sr-only">Unread notification. </span>
  ) : null;

  if (
    notification.type === 'results_published' ||
    notification.type === 'results_amended'
  ) {
    // One row for both: an amendment is the same result told again, so it
    // differs only in tone, icon and wording. No points and no amendment
    // note: either would spoil the session for anyone yet to watch it, and
    // the race page they open has both.
    const amended = notification.type === 'results_amended';
    const title = amended
      ? sessionLabel
        ? `${sessionLabel} result changed`
        : 'Result changed'
      : sessionLabel
        ? `${sessionLabel} results are in`
        : 'Results are in';
    const { raceSlug } = notification;

    return (
      <NotificationRow unreadControl={unreadControl}>
        {/* Rows written before the slug was stored go to the dashboard, as
            the locked-picks row below does, rather than to `/races/`. */}
        <Link
          to={raceSlug ? '/races/$raceSlug' : '/'}
          params={raceSlug ? { raceSlug } : undefined}
          search={
            raceSlug && notification.sessionType
              ? { session: notification.sessionType }
              : undefined
          }
          onClick={handleClick}
          className={itemClass}
        >
          <NotificationRowBody
            unreadLabel={unreadLabel}
            leading={
              <NotificationIcon
                countryCode={countryCode}
                tone={amended ? 'warning' : 'plain'}
                icon={amended ? Gavel : Trophy}
              />
            }
            title={title}
            meta={
              <NotificationMeta
                createdAt={notification.createdAt}
                raceName={notification.raceName}
              />
            }
          />
        </Link>
      </NotificationRow>
    );
  }

  if (notification.type === 'announcement') {
    // Sanitized rather than trusted: the broadcast mutation rejects off-origin
    // targets, and a row that predates that check must not render one either.
    const linkPath = sanitizeInternalPath(notification.linkPath);
    const content = (
      <NotificationRowBody
        unreadLabel={unreadLabel}
        leading={
          // Never race-scoped, so there is no flag to lead with.
          <NotificationIcon countryCode={null} tone="plain" icon={Megaphone} />
        }
        title={notification.title}
        meta={
          <>
            {notification.body && (
              <p className="mt-0.5 text-sm leading-snug text-text-soft">
                {notification.body}
              </p>
            )}
            <NotificationMeta createdAt={notification.createdAt} />
            {linkPath && (
              <p className="mt-1 text-sm font-bold underline decoration-accent decoration-3 underline-offset-4">
                {/* An accessory earned links to the player's own car. */}
                {linkPath.startsWith('/p/')
                  ? 'See your car'
                  : 'View announcement'}
              </p>
            )}
          </>
        }
      />
    );

    // Without a link there is nowhere to go, so the row drops its hover
    // affordance rather than pretending to be clickable; the corner control
    // still marks it read.
    return (
      <NotificationRow unreadControl={unreadControl}>
        {linkPath ? (
          <Link to={linkPath} onClick={handleClick} className={itemClass}>
            {content}
          </Link>
        ) : (
          <div className={isUnread ? 'bg-panel' : undefined}>{content}</div>
        )}
      </NotificationRow>
    );
  }

  if (notification.type === 'season_recap') {
    const linkPath = sanitizeInternalPath(notification.linkPath);
    const content = (
      <NotificationRowBody
        unreadLabel={unreadLabel}
        leading={
          <NotificationIcon countryCode={null} tone="plain" icon={Trophy} />
        }
        title={notification.title}
        meta={
          <>
            {notification.body && (
              <p className="mt-0.5 text-sm leading-snug text-text-soft">
                {notification.body}
              </p>
            )}
            <NotificationMeta createdAt={notification.createdAt} />
            {linkPath && (
              <p className="mt-1 text-sm font-bold underline decoration-accent decoration-3 underline-offset-4">
                See my season recap
              </p>
            )}
          </>
        }
      />
    );
    return (
      <NotificationRow unreadControl={unreadControl}>
        {linkPath ? (
          <Link to={linkPath} onClick={handleClick} className={itemClass}>
            {content}
          </Link>
        ) : (
          <div className={isUnread ? 'bg-panel' : undefined}>{content}</div>
        )}
      </NotificationRow>
    );
  }

  if (notification.type === 'new_follower') {
    const { actorUsername } = notification;
    const name = notification.actorDisplayName ?? actorUsername ?? 'A player';
    const content = (
      <NotificationRowBody
        unreadLabel={unreadLabel}
        leading={
          notification.actorUserId ? (
            <PlayerHelmet
              player={{
                userId: notification.actorUserId,
                helmetColor: notification.actorHelmetColor,
                carColor: notification.actorCarColor,
                accessory: notification.actorAccessory,
              }}
              className="w-12"
            />
          ) : (
            <NotificationIcon countryCode={null} tone="plain" icon={UserPlus} />
          )
        }
        title={
          <>
            <span className="font-medium">{name}</span> followed you
          </>
        }
        meta={<NotificationMeta createdAt={notification.createdAt} />}
      />
    );
    // The row opens their profile, where the follow-back button is.
    return (
      <NotificationRow unreadControl={unreadControl}>
        {actorUsername ? (
          <Link
            to="/p/$username"
            params={{ username: actorUsername }}
            search={{ from: undefined, fromLabel: undefined }}
            onClick={handleClick}
            className={itemClass}
          >
            {content}
          </Link>
        ) : (
          <div className={isUnread ? 'bg-panel' : undefined}>{content}</div>
        )}
      </NotificationRow>
    );
  }

  // session_locked — the race page is where the locked picks actually are;
  // older notifications predate the slug being stored, so those fall back to
  // the dashboard, which carries the same activity stream the feed page did.
  return (
    <NotificationRow unreadControl={unreadControl}>
      <Link
        to={notification.raceSlug ? '/races/$raceSlug' : '/'}
        params={
          notification.raceSlug
            ? { raceSlug: notification.raceSlug }
            : undefined
        }
        search={
          notification.raceSlug && notification.sessionType
            ? { session: notification.sessionType }
            : undefined
        }
        onClick={handleClick}
        className={itemClass}
      >
        <NotificationRowBody
          unreadLabel={unreadLabel}
          leading={
            <NotificationIcon
              countryCode={countryCode}
              tone="plain"
              icon={Lock}
            />
          }
          title={
            notification.raceName && sessionLabel
              ? `${sessionLabel} picks are locked`
              : 'Session picks are locked'
          }
          meta={
            // "See how everyone lined up" used to hang off the end here. It
            // was a caption for a link the whole row already is, and on a
            // longer race name it wrapped the meta line, spending a second
            // line to say nothing the row did not.
            <NotificationMeta
              createdAt={notification.createdAt}
              raceName={notification.raceName}
            />
          }
        />
      </Link>
    </NotificationRow>
  );
}
