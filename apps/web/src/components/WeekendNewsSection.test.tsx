import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The section closes with a router `<Link>`, which needs a router context this
// test has no reason to build: the subject is the attribution row.
vi.mock('@/components/ScoringPolicyNote', () => ({
  ScoringPolicyNote: () => (
    <p>Grid penalties don’t change qualifying results.</p>
  ),
}));

const { WeekendNewsSection } = await import('./WeekendNewsSection');
const { WeekendStartingGrid } =
  await import('./race-weekend/WeekendStartingGrid');

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const item = {
  key: 'alonso-pit-lane-start',
  headline: 'Alonso starts from the pit lane at Monza',
  body: 'Aston Martin changed his power unit under parc ferme overnight.',
  affectsSessions: ['race'],
  sourceName: 'Formula 1',
  sourceUrl: 'https://www.formula1.com/en/latest/article/example',
};

function render(items: Parameters<typeof WeekendNewsSection>[0]['items']) {
  // The grid is drawn above the news, from the same stories.
  act(() =>
    root.render(
      <>
        <WeekendStartingGrid items={items} />
        <WeekendNewsSection items={items} />
      </>,
    ),
  );
}

const gridItem = {
  key: 'monza-starting-grid',
  headline: 'The Monza grid is set',
  body: 'Gasly starts his maiden pole.',
  affectsSessions: ['race'],
  sourceName: 'Formula 1',
  sourceUrl: 'https://www.formula1.com/en/latest/article/grid',
  startingGrid: [
    { position: 1, code: 'GAS', displayName: 'Pierre Gasly', team: 'Alpine' },
    {
      position: 2,
      code: 'PIA',
      displayName: 'Oscar Piastri',
      team: 'McLaren',
      note: '3-place penalty',
      newsKey: 'piastri-monza-grid-penalty',
    },
  ],
};

const penaltyItem = {
  ...item,
  key: 'piastri-monza-grid-penalty',
  headline: 'Piastri drops to sixth on the Monza grid',
};

describe('WeekendNewsSection grid links', () => {
  it('links a row note to the card that explains it', () => {
    render([gridItem, penaltyItem]);
    const link = container.querySelector('a[href^="#news-"]');
    expect(link?.getAttribute('href')).toBe('#news-piastri-monza-grid-penalty');
    // The visible text stays the caption; the label is what makes the link
    // make sense read on its own.
    expect(link?.textContent).toBe('3-place penalty');
    expect(link?.getAttribute('aria-label')).toBe(
      'Why Oscar Piastri starts P2: Piastri drops to sixth on the Monza grid',
    );
    expect(container.textContent).toContain('GAS');
    expect(container.textContent).toContain('PIA');
  });

  it('anchors the card the row points at', () => {
    render([gridItem, penaltyItem]);
    // The jump target has to exist, or the link scrolls nowhere and the reader
    // is left on a grid wondering what happened.
    expect(
      container.querySelector('#news-piastri-monza-grid-penalty'),
    ).not.toBeNull();
  });

  it('falls back to a plain note when the story is no longer there', () => {
    // A story retracted after the grid went out. A caption that reads normally
    // beats a link that scrolls to nothing.
    render([gridItem]);
    expect(container.querySelector('a[href^="#news-"]')).toBeNull();
    expect(container.textContent).toContain('3-place penalty');
  });

  it.each([
    ['with its story', [gridItem, penaltyItem]],
    ['with the grid alone', [gridItem]],
  ])('says once that a penalty does not rewrite qualifying, %s', (_, items) => {
    render(items);
    expect(
      container.textContent?.match(
        /Grid penalties don’t change qualifying results\./g,
      ),
    ).toHaveLength(1);
  });
});

describe('WeekendNewsSection source date', () => {
  it('shows when the source published the story', () => {
    render([
      { ...item, sourcePublishedAt: Date.parse('2026-09-05T09:30:00Z') },
    ]);
    const time = container.querySelector('time');
    expect(time?.textContent).toBe('5 Sept');
    // The machine-readable half. A date a reader can see and a crawler cannot
    // parse is half the reason this field exists.
    expect(time?.getAttribute('datetime')).toBe('2026-09-05');
  });

  it('renders the same date whatever the viewer timezone', () => {
    // SSR writes this into HTML a cache hands to everybody, so a local date
    // would either mismatch on hydration or serve one visitor's day to the
    // next. 23:30 UTC is the hour that would slip to the 6th in Sydney and back
    // to the 5th in Los Angeles.
    render([
      { ...item, sourcePublishedAt: Date.parse('2026-09-05T23:30:00Z') },
    ]);
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe(
      '2026-09-05',
    );
  });

  it('shows no date when the source carried none', () => {
    // Older items predate the field, and a source without a date line is left
    // blank rather than guessed at.
    render([item]);
    expect(container.querySelector('time')).toBeNull();
    // The attribution itself still renders.
    expect(container.textContent).toContain('Formula 1');
  });

  it('keeps the scoring reminder off a story that is not a penalty', () => {
    render([item]);
    expect(container.textContent).not.toContain(
      'Grid penalties don’t change qualifying results.',
    );
  });
});

describe('WeekendNewsSection fold', () => {
  const many = Array.from({ length: 9 }, (_, index) => ({
    ...item,
    key: `story-${index}`,
    headline: `Story ${index}`,
  }));

  function folded() {
    return [
      ...container.querySelectorAll('div[hidden] > article[id^="news-"]'),
    ].map((card) => card.id);
  }

  function moreButton() {
    return [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.endsWith(' more'),
    );
  }

  it('shows the newest six and folds the rest behind one button', () => {
    render(many);
    expect(folded()).toEqual(['news-story-6', 'news-story-7', 'news-story-8']);
    expect(moreButton()?.textContent).toBe('3 more');
    // Folded, not dropped: the server HTML still carries every story.
    expect(container.textContent).toContain('Story 8');
    act(() => moreButton()?.click());
    expect(folded()).toEqual([]);
    expect(moreButton()).toBeUndefined();
  });

  it('draws no fold when everything fits', () => {
    render(many.slice(0, 6));
    expect(folded()).toEqual([]);
    expect(moreButton()).toBeUndefined();
  });

  it('keeps a grid, and the cards it links to, out of the fold', () => {
    render([...many, gridItem, penaltyItem]);
    expect(
      container.querySelector('#news-monza-starting-grid')?.closest('[hidden]'),
    ).toBeNull();
    expect(folded()).not.toContain('news-piastri-monza-grid-penalty');
  });
});

describe('WeekendNewsSection fold and shared links', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('opens the fold when the URL points at a folded card', () => {
    window.history.replaceState(null, '', '/#news-story-8');
    Element.prototype.scrollIntoView = vi.fn();
    render(
      Array.from({ length: 9 }, (_, index) => ({
        ...item,
        key: `story-${index}`,
        headline: `Story ${index}`,
      })),
    );
    const story = container.querySelector('#news-story-8');
    expect(story?.closest('[hidden]')).toBeNull();
    expect(story?.querySelector('button')?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  // A client navigation from the landing page's headlines is `pushState`, which
  // never updates `:target`, so the card has to be marked by the component.
  it('scrolls to and marks a lead card the URL points at', () => {
    window.history.replaceState(null, '', '/#news-story-1');
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(
      Array.from({ length: 3 }, (_, index) => ({
        ...item,
        key: `story-${index}`,
        headline: `Story ${index}`,
      })),
    );
    const marked = container.querySelectorAll('[data-hash-target]');
    expect([...marked].map((card) => card.id)).toEqual(['news-story-1']);
    expect(scrollIntoView).toHaveBeenCalled();
  });
});

describe('WeekendNewsSection store card', () => {
  function storeCard() {
    return [...container.querySelectorAll('article')].find((article) =>
      article.textContent?.includes('Team kit at the F1 Store'),
    );
  }
  function stories(count: number) {
    return Array.from({ length: count }, (_, index) => ({
      ...item,
      key: `story-${index}`,
    }));
  }

  it('closes the news with one store card', () => {
    render(stories(2));
    const cards = [...container.querySelectorAll('article')];
    expect(cards.at(-1)).toBe(storeCard());
  });

  it('can present an archive recap without a competing store card', () => {
    act(() =>
      root.render(
        <WeekendNewsSection
          items={[item]}
          heading="What decided the race"
          showStoreCard={false}
        />,
      ),
    );
    expect(container.querySelector('h2')?.textContent).toBe(
      'What decided the race',
    );
    expect(container.textContent).toContain(item.headline);
    expect(
      container.querySelector(`a[href="${item.sourceUrl}"]`),
    ).not.toBeNull();
    expect(storeCard()).toBeUndefined();
  });
});

describe('WeekendNewsSection story rows', () => {
  function toggle(key: string) {
    return container.querySelector<HTMLButtonElement>(`#news-${key} h3 button`);
  }
  function body(key: string) {
    return container.querySelector<HTMLElement>(
      `[id="${toggle(key)?.getAttribute('aria-controls')}"]`,
    );
  }

  it('keeps a story behind its headline until it is tapped', () => {
    render([item]);
    expect(toggle(item.key)?.getAttribute('aria-expanded')).toBe('false');
    expect(body(item.key)?.classList.contains('hidden')).toBe(true);
    // Closed, not dropped: the story is in the HTML for a crawler.
    expect(body(item.key)?.textContent).toContain(item.body);

    act(() => toggle(item.key)?.click());
    expect(toggle(item.key)?.getAttribute('aria-expanded')).toBe('true');
    expect(body(item.key)?.classList.contains('hidden')).toBe(false);
  });

  it('never folds a grid, and opens the story a shared link points at', () => {
    window.history.replaceState(null, '', `/#news-${penaltyItem.key}`);
    Element.prototype.scrollIntoView = vi.fn();
    render([gridItem, penaltyItem, item]);
    expect(toggle(gridItem.key)).toBeNull();
    expect(container.textContent).toContain(gridItem.body);
    expect(body(penaltyItem.key)?.classList.contains('hidden')).toBe(false);
    expect(body(item.key)?.classList.contains('hidden')).toBe(true);
    // The reader can still close it.
    act(() => toggle(penaltyItem.key)?.click());
    expect(body(penaltyItem.key)?.classList.contains('hidden')).toBe(true);
    window.history.replaceState(null, '', '/');
  });
});
