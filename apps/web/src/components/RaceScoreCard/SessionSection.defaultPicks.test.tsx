import type { Id } from '@convex-generated/dataModel';
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SessionSection } from './SessionSection';
import type { SessionCardData } from './types';

const session: SessionCardData = {
  picks: ['a', 'b', 'c', 'd', 'e'].map((id, index) => ({
    driverId: id as Id<'drivers'>,
    code: `D${index}`,
  })),
  points: 12,
  breakdown: null,
  actualTop5: null,
  fullClassification: null,
  isHidden: false,
  isLocked: true,
  hasResults: true,
};

describe('SessionSection: default picks', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function labels(data: SessionCardData, variant: 'full' | 'compact') {
    act(() => {
      root.render(
        <SessionSection
          sessionType="quali"
          sessionData={data}
          variant={variant}
        />,
      );
    });
    return container.querySelectorAll('[data-testid="default-picks-label"]')
      .length;
  }

  it('labels picks a lock wrote from defaults, in both layouts', () => {
    expect(labels({ ...session, isDefault: true }, 'full')).toBe(1);
    expect(labels({ ...session, isDefault: true }, 'compact')).toBe(1);
  });

  it('labels nothing for picks the player made', () => {
    expect(labels(session, 'full')).toBe(0);
    expect(labels({ ...session, isDefault: false }, 'compact')).toBe(0);
  });
});
