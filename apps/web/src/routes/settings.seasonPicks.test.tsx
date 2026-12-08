import { act } from 'react';
import type { ComponentType } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SeasonPicksAnnouncedProvider } from '@/lib/seasonPicksFlag';

/**
 * `/settings` with season picks announced and not. Unannounced the page must
 * be what it was: no default picks section and no nav entry for one.
 */

vi.mock('@/integrations/clerk/useViewerSession', () => ({
  useViewerSession: () => ({ isSignedIn: true, isLoaded: true }),
}));
vi.mock('@/hooks/usePushNotifications', () => ({
  usePushNotifications: () => ({
    isSupported: false,
    permission: 'default',
    isSubscribed: false,
    isLoading: false,
    subscribe: () => Promise.resolve(false),
    unsubscribe: () => Promise.resolve(),
  }),
}));
function useQueryMock() {
  return { _id: 'me', username: 'viewer' };
}
vi.mock('@/integrations/convex/query', () => ({ useQuery: useQueryMock }));
vi.mock('convex/react', () => ({
  useQuery: useQueryMock,
  useMutation: () => () => Promise.resolve(),
}));
vi.mock('./settings/-components/ProfileSection', () => ({
  ProfileSection: () => <section id="profile" />,
}));
vi.mock('./settings/-components/RegionalSection', () => ({
  RegionalSection: () => <section id="regional" />,
}));
vi.mock('./settings/-components/NotificationsSection', () => ({
  NotificationsSection: () => <section id="notifications" />,
}));
vi.mock('./settings/-components/FamilySection', () => ({
  FamilySection: () => <section id="family" />,
}));
vi.mock('./settings/-components/DefaultPicksSection', () => ({
  DefaultPicksSettings: () => <section id="default-picks" />,
}));

const { Route } = await import('./settings');
const SettingsPage = Route.options.component as ComponentType;

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => () => {},
}));

describe('/settings: default picks', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    vi.spyOn(Route, 'useSearch').mockReturnValue({} as never);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(announced: boolean | null) {
    act(() => {
      root.render(
        announced === null ? (
          <SettingsPage />
        ) : (
          <SeasonPicksAnnouncedProvider announced={announced}>
            <SettingsPage />
          </SeasonPicksAnnouncedProvider>
        ),
      );
    });
    return {
      nav: [...container.querySelectorAll('nav a')].map(
        (link) => link.textContent,
      ),
      sections: [...container.querySelectorAll('section')].map(
        (section) => section.id,
      ),
    };
  }

  it('is unchanged while season picks are unannounced', () => {
    const before = {
      nav: ['Profile', 'Regional', 'Notifications', 'Family'],
      sections: ['profile', 'regional', 'notifications', 'family'],
    };
    expect(render(null)).toEqual(before);
    const markup = container.innerHTML;
    expect(render(false)).toEqual(before);
    expect(container.innerHTML).toBe(markup);
  });

  it('adds the default picks section and its nav entry once announced', () => {
    expect(render(true)).toEqual({
      nav: ['Profile', 'Default picks', 'Regional', 'Notifications', 'Family'],
      sections: [
        'profile',
        'default-picks',
        'regional',
        'notifications',
        'family',
      ],
    });
  });
});
