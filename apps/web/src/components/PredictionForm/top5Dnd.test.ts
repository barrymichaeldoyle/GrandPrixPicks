import type { Active, Over } from '@dnd-kit/core';
import { describe, expect, it } from 'vitest';

import { DRIVER_POOL_DROPPABLE_ID, emptySlotId } from './dndIds';
import { applyTop5Drop, top5DndAccessibility } from './top5Dnd';

describe('applyTop5Drop', () => {
  const picks = ['a', 'b', 'c'];

  it('does nothing without a target', () => {
    expect(applyTop5Drop(picks, 'a', null)).toBeNull();
  });

  it('removes a pick dropped on the pool, and ignores a pool driver there', () => {
    expect(applyTop5Drop(picks, 'b', DRIVER_POOL_DROPPABLE_ID)).toEqual([
      'a',
      'c',
    ]);
    expect(applyTop5Drop(picks, 'x', DRIVER_POOL_DROPPABLE_ID)).toBeNull();
  });

  it('adds a pool driver at an empty slot, never past the end', () => {
    expect(applyTop5Drop(picks, 'x', emptySlotId(4))).toEqual([
      'a',
      'b',
      'c',
      'x',
    ]);
    expect(applyTop5Drop(picks, 'a', emptySlotId(4))).toBeNull();
    expect(
      applyTop5Drop(['a', 'b', 'c', 'd', 'e'], 'x', emptySlotId(4)),
    ).toBeNull();
  });

  it('moves a pick onto another, and inserts a pool driver at its place', () => {
    expect(applyTop5Drop(picks, 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(applyTop5Drop(picks, 'a', 'a')).toBeNull();
    expect(applyTop5Drop(picks, 'x', 'b')).toEqual(['a', 'x', 'b', 'c']);
    expect(applyTop5Drop(['a', 'b', 'c', 'd', 'e'], 'x', 'b')).toBeNull();
    expect(applyTop5Drop(picks, 'x', 'nowhere')).toBeNull();
  });
});

describe('top5DndAccessibility', () => {
  const names: Record<string, string> = { a: 'Lando Norris', x: 'Max' };
  const { announcements } = top5DndAccessibility(['a'], (id) => names[id]!);
  function active(id: string) {
    return { id } as unknown as Active;
  }
  function over(id: string) {
    return { id } as unknown as Over;
  }

  it('names drivers and positions, never ids', () => {
    expect(announcements.onDragStart({ active: active('a') })).toBe(
      'Picked up Lando Norris, P1.',
    );
    expect(
      announcements.onDragOver({ active: active('x'), over: over('a') }),
    ).toBe('Max is over P1.');
    expect(
      announcements.onDragEnd({
        active: active('x'),
        over: over(emptySlotId(1)),
      }),
    ).toBe('Max dropped at P2.');
    expect(
      announcements.onDragEnd({
        active: active('a'),
        over: over(DRIVER_POOL_DROPPABLE_ID),
      }),
    ).toBe('Lando Norris dropped at the driver list.');
    expect(
      announcements.onDragCancel({ active: active('a'), over: null }),
    ).toBe('Moving Lando Norris cancelled.');
  });
});
