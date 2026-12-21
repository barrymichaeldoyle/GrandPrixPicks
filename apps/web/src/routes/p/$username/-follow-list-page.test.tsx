import type { Id } from '@convex-generated/dataModel';
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useQuery } from '@/integrations/convex/query';

import { FollowListPage } from './-follow-list-page';

vi.mock('@/integrations/convex/query', () => ({ useQuery: vi.fn() }));
beforeEach(() =>
  vi.mocked(useQuery).mockReturnValue({ followerCount: 2, followingCount: 0 }),
);

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

vi.mock('@/components/FollowButton', () => ({
  FollowButton: () => <button type="button">Follow</button>,
}));

function id(value: string) {
  return value as Id<'users'>;
}
const owner = {
  _id: id('owner'),
  username: 'owner',
  displayName: 'Owner',
  isOwner: true,
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render(node: React.ReactNode) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

describe('FollowListPage', () => {
  it('sends your own empty Following list to the leaderboard', () => {
    const view = render(
      <FollowListPage
        kind="following"
        username="owner"
        profile={owner}
        users={[]}
        viewerUserId={owner._id}
      />,
    );
    expect(view.textContent).toContain('Not following anyone yet');
    const link = [...view.querySelectorAll('a')].find(
      (a) => a.textContent === 'Find players on the leaderboard',
    );
    expect(link?.getAttribute('href')).toBe('/leaderboard');
  });

  it('shows each row its place on the board and whether they follow you', () => {
    const view = render(
      <FollowListPage
        kind="followers"
        username="owner"
        profile={{ ...owner, isOwner: false }}
        users={[
          {
            _id: id('rival'),
            username: 'rival',
            displayName: 'Rival',
            seasonRank: 3,
            seasonPoints: 1470,
            followsViewer: true,
          },
          { _id: id('me'), username: 'me', displayName: 'Me' },
        ]}
        viewerUserId={id('me')}
      />,
    );
    const rows = [...view.querySelectorAll('li')];
    expect(rows[0]?.textContent).toContain('P3');
    expect(rows[0]?.textContent).toContain('1,470 pts');
    expect(rows[0]?.textContent).toContain('Follows you');
    expect(rows[0]?.querySelector('button')).not.toBeNull();
    expect(rows[1]?.textContent).toContain('You');
    expect(rows[1]?.querySelector('button')).toBeNull();
    expect(view.textContent).toContain('Followers2');
  });
});
