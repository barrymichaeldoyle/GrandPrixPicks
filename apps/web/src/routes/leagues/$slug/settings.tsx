import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { useQuery } from '@/integrations/convex/query';
import {
  ArrowLeft,
  Check,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Settings,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { createContext, useContext, useEffect, useState } from 'react';

import { toUserFacingMessage } from '@/lib/userFacingError';

import { Button } from '@/components/Button/Button';
import { PlayerHelmet } from '@/components/night/PlayerHelmet';
import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { PageLoader } from '@/components/PageLoader';
import { convexHttp as convex } from '@/integrations/convex/client';
import { withRetry } from '@/lib/retry';
import { pageMeta } from '@/lib/site';
import { NoticeCard } from '@/components/NoticeCard';
import { SignInPrompt } from '@/components/SignInPrompt';

export const Route = createFileRoute('/leagues/$slug/settings')({
  component: LeagueSettingsPage,
  // Only the head reads this (the page has its own live query), so a failed
  // read costs the league's name in the title, not the page.
  loader: async ({ params }) => {
    const league = await withRetry(() =>
      convex.query(api.leagues.getLeagueBySlug, {
        slug: params.slug,
      }),
    ).catch(() => null);
    return { league };
  },
  head: ({ loaderData, params }) => {
    const league = loaderData?.league;
    const title = league
      ? `${league.name} Settings | Grand Prix Picks`
      : 'League Settings | Grand Prix Picks';
    const description = league
      ? `Manage settings for ${league.name}.`
      : 'Manage league settings.';
    return pageMeta({
      title,
      description,
      path: `/leagues/${params.slug}/settings`,
      noIndex: true,
    });
  },
});

type League = NonNullable<
  ReturnType<typeof useQuery<typeof api.leagues.getLeagueBySlug>>
>;

/**
 * Set by the edit form while a slug change is saving, to the league as it was.
 *
 * Convex delivers the query update before the mutation's promise resolves, so
 * the lookup by the old slug turns `null` a beat before the form can navigate
 * to the new one, and the page flashed "League not found" mid-save.
 */
const RenameContext = createContext<(league: League | null) => void>(() => {});

function LeagueSettingsPage() {
  const { slug } = Route.useParams();
  const { isSignedIn, isLoaded } = useViewerSession();
  const liveLeague = useQuery(api.leagues.getLeagueBySlug, { slug });
  const [renaming, setRenaming] = useState<League | null>(null);
  // Once the new slug resolves the rename is over.
  useEffect(() => {
    if (liveLeague) {
      // oxlint-disable-next-line react/set-state-in-effect
      setRenaming(null);
    }
  }, [liveLeague]);
  // Covers both the old slug's `null` and the new slug still loading after
  // the navigation, which would otherwise swap the form for a page loader.
  const league = liveLeague == null && renaming ? renaming : liveLeague;

  // Signed-out first: it is resolved at SSR, so it renders immediately rather
  // than behind the loader, and the league lookup below is only ever going to
  // end at the same gate for an anonymous visitor anyway.
  if (!isSignedIn) {
    return <LeagueSettingsSignInPrompt />;
  }

  if (!isLoaded || league === undefined) {
    return <PageLoader />;
  }

  if (league === null) {
    return (
      <div className="min-h-full">
        <div className="mx-auto max-w-4xl px-4 py-6">
          <NoticeCard
            level="page"
            icon={Shield}
            title="League not found"
            description="This league doesn't exist or may have been deleted."
            action={
              <Button asChild size="sm" leftIcon={ArrowLeft}>
                <Link to="/leagues">Back to leagues</Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const isAdmin = league.viewerRole === 'admin';
  const isMember = league.viewerRole !== null;

  if (!isMember) {
    return (
      <div className="min-h-full">
        <div className="mx-auto max-w-3xl px-4 py-6">
          <NoticeCard
            icon={Settings}
            title="League settings are for members"
            action={
              <Button asChild size="sm" leftIcon={ArrowLeft}>
                <Link to="/leagues/$slug" params={{ slug: league.slug }}>
                  Back to league
                </Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <RenameContext value={setRenaming}>
      <LeagueSettingsContent league={league} isAdmin={isAdmin} />
    </RenameContext>
  );
}

function LeagueSettingsContent({
  league,
  isAdmin,
}: {
  league: League;
  isAdmin: boolean;
}) {
  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-3xl px-4 py-6">
        <Button
          asChild
          size="sm"
          leftIcon={ArrowLeft}
          className="mb-2"
          variant="text"
        >
          <Link to="/leagues/$slug" params={{ slug: league.slug }}>
            Back to league
          </Link>
        </Button>

        <h1 className="night-title">League settings</h1>
        <p className="mt-3 mb-6 text-lg font-bold wrap-anywhere">
          {league.name}
        </p>

        <div className="space-y-4">
          {isAdmin && <AdminGeneralSettings league={league} />}
          {isAdmin && <MemberManagement league={league} />}
          <DangerZone leagueId={league._id} league={league} isAdmin={isAdmin} />
        </div>
      </div>
    </div>
  );
}

function AdminGeneralSettings({ league }: { league: League }) {
  const updateLeague = useMutation(api.leagues.updateLeague);
  const setPasswordMutation = useMutation(api.leagues.setPassword);
  const removePasswordMutation = useMutation(api.leagues.removePassword);
  const [showEdit, setShowEdit] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const isPublic = league.visibility === 'public';

  async function handleSetPassword() {
    if (!newPassword.trim()) {
      return;
    }
    setPasswordLoading(true);
    try {
      await setPasswordMutation({
        leagueId: league._id,
        password: newPassword,
      });
      setNewPassword('');
      setShowPasswordForm(false);
    } finally {
      setPasswordLoading(false);
    }
  }

  async function handleRemovePassword() {
    setPasswordLoading(true);
    try {
      await removePasswordMutation({ leagueId: league._id });
    } finally {
      setPasswordLoading(false);
    }
  }

  return (
    <div className="night-panel p-4 sm:p-5">
      <h2 className="mb-4 text-2xl leading-tight font-black">General</h2>
      <div className="space-y-3">
        <div>
          <p className="flex items-center gap-2 font-black">
            {isPublic ? (
              <Globe
                className="size-5 shrink-0"
                strokeWidth={2.5}
                aria-hidden
              />
            ) : (
              <Lock className="size-5 shrink-0" strokeWidth={2.5} aria-hidden />
            )}
            {isPublic ? 'Public' : 'Private'}
          </p>
          <p className="mt-1 text-sm text-text-muted">
            Set when the league is created. It cannot be changed.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setShowEdit(!showEdit)}
            leftIcon={Pencil}
          >
            Edit league
          </Button>
          {!isPublic &&
            (league.hasPassword ? (
              <Button
                size="sm"
                loading={passwordLoading}
                variant="secondary"
                onClick={handleRemovePassword}
                leftIcon={Lock}
              >
                Remove password
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowPasswordForm(!showPasswordForm)}
                leftIcon={Lock}
              >
                Set password
              </Button>
            ))}
        </div>

        {showPasswordForm && !league.hasPassword && !isPublic && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter password"
              aria-label="New league password"
              maxLength={50}
              className="night-input min-h-11 min-w-40 flex-1 px-3 py-2"
            />
            <Button
              size="sm"
              loading={passwordLoading}
              disabled={!newPassword.trim()}
              onClick={() => void handleSetPassword()}
            >
              Save
            </Button>
            <Button
              size="sm"
              variant="text"
              onClick={() => setShowPasswordForm(false)}
            >
              Cancel
            </Button>
          </div>
        )}

        {showEdit && (
          <EditLeagueForm
            league={league}
            updateLeague={updateLeague}
            onClose={() => setShowEdit(false)}
          />
        )}
      </div>
    </div>
  );
}

type MemberAction = 'promote' | 'demote' | 'remove';

/**
 * Admins promote, demote and remove members here. This went missing when the
 * league page was rebuilt in March 2026, which left a league's only admin with
 * no way to hand over before leaving: the warning below pointed at a members
 * section that no longer existed.
 *
 * The creator's row has no actions for anyone else while they are an admin;
 * `leagues.requireNotCreator` refuses them on the server either way.
 */
function MemberManagement({ league }: { league: League }) {
  const me = useQuery(api.users.me, {});
  const members = useQuery(api.leagues.getLeagueMembers, {
    leagueId: league._id,
  });
  const promoteMember = useMutation(api.leagues.promoteMember);
  const demoteMember = useMutation(api.leagues.demoteMember);
  const removeMember = useMutation(api.leagues.removeMember);
  const [pending, setPending] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<Id<'users'> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: MemberAction, userId: Id<'users'>) {
    setPending(`${action}:${userId}`);
    setError(null);
    try {
      const args = { leagueId: league._id, userId };
      if (action === 'promote') {
        await promoteMember(args);
      } else if (action === 'demote') {
        await demoteMember(args);
      } else {
        await removeMember(args);
      }
      setConfirmRemove(null);
    } catch (err) {
      setError(
        toUserFacingMessage(err, 'That change wasn’t saved. Try again.'),
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="night-panel p-4 sm:p-5">
      <h2 className="mb-4 text-2xl leading-tight font-black">
        Members{members ? ` (${members.length})` : ''}
      </h2>
      {members === undefined || me === undefined ? (
        <Loader2
          className="h-4 w-4 animate-spin text-text-muted"
          aria-label="Loading members"
        />
      ) : (
        <ul className="space-y-2">
          {[...members]
            .sort((a, b) =>
              a.role === b.role
                ? a.username.localeCompare(b.username)
                : a.role === 'admin'
                  ? -1
                  : 1,
            )
            .map((member) => {
              const isCreator = member.userId === league.createdBy;
              const isViewer = member.userId === me?._id;
              const protectedCreator =
                isCreator && member.role === 'admin' && !isViewer;
              const busy = pending?.endsWith(`:${member.userId}`) ?? false;
              return (
                <li
                  key={member._id}
                  className="night-row flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
                >
                  <PlayerHelmet
                    player={member}
                    blink={false}
                    className="w-10 shrink-0"
                  />
                  {member.familyPlayer ? (
                    <span className="min-w-0 flex-1 truncate text-lg font-black">
                      {member.displayName}
                      <span className="block text-sm font-bold text-text-soft">
                        Family player
                      </span>
                    </span>
                  ) : (
                    <Link
                      to="/p/$username"
                      params={{ username: member.username }}
                      search={{ from: undefined, fromLabel: undefined }}
                      className="min-w-0 flex-1 truncate text-lg font-black hover:underline"
                    >
                      {member.username}
                      {isViewer ? ' (you)' : ''}
                    </Link>
                  )}
                  {member.role === 'admin' ? (
                    <span className="text-sm font-bold text-text-soft">
                      {isCreator ? 'Creator' : 'Admin'}
                    </span>
                  ) : null}
                  {isViewer || protectedCreator ? null : confirmRemove ===
                    member.userId ? (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-text">
                        Remove{' '}
                        {member.familyPlayer
                          ? member.displayName
                          : member.username}
                        ?
                      </span>
                      <Button
                        size="sm"
                        variant="danger"
                        loading={pending === `remove:${member.userId}`}
                        onClick={() => void run('remove', member.userId)}
                      >
                        Remove
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => setConfirmRemove(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      {member.familyPlayer ? null : (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={
                            pending === `promote:${member.userId}` ||
                            pending === `demote:${member.userId}`
                          }
                          disabled={pending !== null && !busy}
                          onClick={() =>
                            void run(
                              member.role === 'admin' ? 'demote' : 'promote',
                              member.userId,
                            )
                          }
                        >
                          {member.role === 'admin'
                            ? 'Make member'
                            : 'Make admin'}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="text"
                        disabled={pending !== null}
                        onClick={() => {
                          setError(null);
                          setConfirmRemove(member.userId);
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
        </ul>
      )}
      {error ? (
        <p className="mt-2 font-bold text-error" aria-live="assertive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function DangerZone({
  leagueId,
  league,
  isAdmin,
}: {
  leagueId: Id<'leagues'>;
  league: League;
  isAdmin: boolean;
}) {
  const navigate = useNavigate();
  const deleteLeagueMutation = useMutation(api.leagues.deleteLeague);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const slugMatches = deleteConfirmSlug.trim() === league.slug;

  async function handleDelete() {
    if (!slugMatches) {
      return;
    }
    setIsDeleting(true);
    try {
      await deleteLeagueMutation({ leagueId: league._id });
      void navigate({ to: '/leagues' });
    } finally {
      setIsDeleting(false);
    }
  }

  function resetDeleteConfirm() {
    setShowDeleteConfirm(false);
    setDeleteConfirmSlug('');
  }

  return (
    <div className="night-panel p-4 sm:p-5">
      <h2 className="mb-4 text-2xl leading-tight font-black">
        {isAdmin && league.viewerCanDelete ? 'Leave or delete' : 'Leave'}
      </h2>
      <div className="space-y-6">
        {isAdmin && league.adminCount === 1 ? (
          <div>
            <p className="font-black">You&apos;re the only admin</p>
            <p className="mt-1 text-text-soft">
              To leave without deleting the league, make another member an admin
              in Members above.
            </p>
          </div>
        ) : (
          <LeaveButton leagueId={leagueId} />
        )}

        {isAdmin && league.viewerCanDelete && (
          <div>
            <p className="mb-3 text-text-soft">
              Deleting removes the league for everyone. This cannot be undone.
            </p>
            {showDeleteConfirm ? (
              <div className="space-y-3">
                <p>
                  Type the league slug{' '}
                  <code className="rounded-sm bg-surface-sunken px-1.5 py-0.5 text-sm font-bold">
                    {league.slug}
                  </code>{' '}
                  to confirm:
                </p>
                <input
                  type="text"
                  value={deleteConfirmSlug}
                  onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                  placeholder={league.slug}
                  className="night-input min-h-11 w-full px-3 py-2"
                  disabled={isDeleting}
                  aria-label="Type league slug to confirm deletion"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="danger"
                    loading={isDeleting}
                    disabled={!slugMatches}
                    onClick={handleDelete}
                    leftIcon={Trash2}
                  >
                    Delete forever
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={resetDeleteConfirm}
                    disabled={isDeleting}
                    leftIcon={X}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                size="sm"
                variant="danger"
                leftIcon={Trash2}
                onClick={() => setShowDeleteConfirm(true)}
              >
                Delete league
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function EditLeagueForm({
  league,
  updateLeague,
  onClose,
}: {
  league: League;
  updateLeague: ReturnType<typeof useMutation<typeof api.leagues.updateLeague>>;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const setRenaming = useContext(RenameContext);
  const [name, setName] = useState(league.name);
  const [slug, setSlug] = useState(league.slug);
  const [description, setDescription] = useState(league.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const slugChanged = slug !== league.slug;
  const slugAvailable = useQuery(
    api.leagues.isSlugAvailable,
    slugChanged && slug.length >= 3 ? { slug } : 'skip',
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    if (slugChanged) {
      setRenaming(league);
    }
    try {
      await updateLeague({
        leagueId: league._id,
        name,
        slug,
        description,
      });
      if (slugChanged) {
        // Still settings: the admin was editing here, and the old URL is now
        // a league that does not exist.
        void navigate({
          to: '/leagues/$slug/settings',
          params: { slug },
          replace: true,
        });
      }
      onClose();
    } catch (err) {
      setRenaming(null);
      setError(
        err instanceof Error
          ? toUserFacingMessage(
              err,
              'The league settings weren’t updated. Try again.',
            )
          : 'The league settings weren’t updated. Try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
      <div>
        <label htmlFor="edit-league-name" className="mb-1.5 block font-black">
          Name
        </label>
        <input
          id="edit-league-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={50}
          required
          className="night-input min-h-12 w-full px-3 py-2"
        />
      </div>
      <div>
        <label htmlFor="edit-league-slug" className="mb-1.5 block font-black">
          Slug
        </label>
        <div className="flex items-center gap-2">
          <input
            id="edit-league-slug"
            type="text"
            value={slug}
            onChange={(e) =>
              setSlug(
                e.target.value
                  .toLowerCase()
                  .replace(/[^a-z0-9-]/g, '-')
                  .replace(/-+/g, '-')
                  .replace(/^-|-$/g, '')
                  .slice(0, 30),
              )
            }
            maxLength={30}
            required
            className="night-input min-h-12 w-full px-3 py-2"
          />
          {slugChanged && slug.length >= 3 && (
            <span className="shrink-0">
              {slugAvailable === undefined ? (
                <Loader2 className="h-4 w-4 animate-spin text-text-muted" />
              ) : slugAvailable ? (
                <Check className="h-4 w-4 text-success" />
              ) : (
                <span className="text-sm font-bold text-error">Taken</span>
              )}
            </span>
          )}
        </div>
      </div>
      <div>
        <label
          htmlFor="edit-league-description"
          className="mb-1.5 block font-black"
        >
          Description
        </label>
        <input
          id="edit-league-description"
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={200}
          className="night-input min-h-12 w-full px-3 py-2"
        />
      </div>
      {error && <p className="font-bold text-error">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="md" loading={isSubmitting}>
          Save changes
        </Button>
        <Button size="md" variant="text" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function LeaveButton({ leagueId }: { leagueId: Id<'leagues'> }) {
  const navigate = useNavigate();
  const leaveLeague = useMutation(api.leagues.leaveLeague);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLeave() {
    setError(null);
    setIsLeaving(true);
    try {
      await leaveLeague({ leagueId });
      void navigate({ to: '/leagues' });
    } catch (err) {
      setError(
        err instanceof Error
          ? toUserFacingMessage(err, 'You’re still in this league. Try again.')
          : 'You’re still in this league. Try again.',
      );
      setIsLeaving(false);
    }
  }

  if (showConfirm) {
    return (
      <div>
        <p className="mb-3">
          Are you sure you want to leave this league? You can rejoin later if
          invited.
        </p>
        {error && <p className="mb-2 font-bold text-error">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="danger"
            loading={isLeaving}
            leftIcon={LogOut}
            onClick={() => void handleLeave()}
          >
            Leave league
          </Button>
          <Button
            size="sm"
            variant="text"
            onClick={() => setShowConfirm(false)}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-3 text-text-soft">
        You can rejoin with the link if the league is still open.
      </p>
      <Button
        size="sm"
        variant="danger"
        leftIcon={LogOut}
        onClick={() => setShowConfirm(true)}
      >
        Leave league
      </Button>
    </div>
  );
}

function LeagueSettingsSignInPrompt() {
  return (
    <SignInPrompt
      eyebrow="League settings"
      title="Only admins can change a league"
      description="Sign in as an admin of this league to edit its details, manage who is in it, and control how people join."
      actionLabel="Sign in to manage this league"
      behind={[
        'League name and description',
        'Join password and access',
        'Members, admins and removals',
        'Deleting the league',
      ]}
    />
  );
}
