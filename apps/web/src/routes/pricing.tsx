import { createFileRoute, redirect } from '@tanstack/react-router';

/**
 * Nothing is sold, so there is no pricing page. The season pass was shelved on
 * 2026-12-06 before anyone bought one; see `docs/pro-subscription-migration.md`.
 *
 * 301, not the default 307: the page is retired, and old links (emails,
 * bookmarks, search results) should fold onto the home page for good.
 */
export const Route = createFileRoute('/pricing')({
  beforeLoad: () => {
    throw redirect({ to: '/', replace: true, statusCode: 301 });
  },
});
