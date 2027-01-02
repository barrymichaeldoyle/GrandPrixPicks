import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CarEditor } from './CarEditor';

const save = vi.fn();
vi.mock('@/integrations/convex/query', () => ({
  useMutation: () => save,
  useQuery: () => ['laurel'],
}));

const player = { userId: 'user-1', helmetColor: 'cream', carColor: 'yellow' };

describe('CarEditor', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    save.mockReset().mockResolvedValue(null);
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(<CarEditor player={player} />));
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  function swatch(label: string) {
    return host.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
  }
  function click(element: Element) {
    return act(async () => {
      element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }

  it('offers twelve named colours with the current one pressed', () => {
    const group = host.querySelector('[aria-label="Helmet colour"]')!;
    expect(group.querySelectorAll('button')).toHaveLength(12);
    expect(swatch('Cream').getAttribute('aria-pressed')).toBe('true');
    expect(swatch('Pink').getAttribute('aria-pressed')).toBe('false');
  });

  it('saves a pick with the other colour unchanged', async () => {
    await click(swatch('Pink'));
    expect(save).toHaveBeenCalledWith({
      helmetColor: 'pink',
      carColor: 'yellow',
    });
  });

  it('paints the car after tapping it in the picture', async () => {
    await click(host.querySelector('[data-testid="paint-car"]')!);
    expect(swatch('Yellow').getAttribute('aria-pressed')).toBe('true');
    await click(swatch('Teal'));
    expect(save).toHaveBeenCalledWith({
      helmetColor: 'cream',
      carColor: 'teal',
    });
  });

  async function openExtras() {
    const tab = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Extras',
    );
    await click(tab!);
  }

  it('wears an earned extra', async () => {
    await openExtras();
    expect(swatch('None').getAttribute('aria-pressed')).toBe('true');
    await click(swatch('Laurel wreath'));
    expect(save).toHaveBeenCalledWith({ accessory: 'laurel' });
  });

  it('says how the extra being worn was earned', async () => {
    // Left saving, so the choice stays on.
    save.mockReturnValue(new Promise(() => {}));
    await openExtras();
    await click(swatch('Laurel wreath'));
    expect(host.querySelector('[aria-live]')?.textContent).toBe(
      'Laurel wreathWon a race weekend.',
    );
  });

  it('says how to earn a locked extra without saving anything', async () => {
    await openExtras();
    const halo = host.querySelector('[aria-label^="Halo, not earned yet"]')!;
    await click(halo);
    expect(halo.getAttribute('aria-expanded')).toBe('true');
    expect(save).not.toHaveBeenCalled();
    expect(host.querySelector('[aria-live]')?.textContent).toBe(
      'HaloGet all five picks exactly right.',
    );
    await click(halo);
    expect(halo.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[aria-live]')?.textContent).toBe('');
    // A season crown nobody can earn any more is not dangled.
    expect(host.querySelector('[aria-label*="crown"]')).toBeNull();
  });

  it('puts the saved colour back and says so when the save fails', async () => {
    save.mockRejectedValue(new Error('offline'));
    await click(swatch('Pink'));
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(swatch('Cream').getAttribute('aria-pressed')).toBe('true');
  });
});
