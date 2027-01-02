/**
 * What a player can wear on their helmet, and how each one is earned.
 *
 * Stored as ids: earned ones in `userAccessories`, the one being worn on
 * `users.accessory`. The rules are in `apps/backend/convex/accessories.ts` and
 * the drawings in `accessoryArt.ts`.
 */
export const ACCESSORIES = [
  {
    id: 'crown_gold_2026',
    label: '2026 gold crown',
    /** Shown under the car on a profile. Season crowns only. */
    honour: '2026 champion',
    /** Shown in the picker to a player who has it. */
    reason: 'Won the 2026 season.',
  },
  {
    id: 'crown_silver_2026',
    label: '2026 silver crown',
    honour: 'Second in 2026',
    reason: 'Finished the 2026 season in second.',
  },
  {
    id: 'crown_bronze_2026',
    label: '2026 bronze crown',
    honour: 'Third in 2026',
    reason: 'Finished the 2026 season in third.',
  },
  {
    id: 'plate_2026',
    label: '2026 plate',
    reason: 'Made picks in the 2026 season.',
  },
  {
    id: 'party_hat',
    label: 'Party hat',
    /** Only what can still be earned says how, and only that shows locked. */
    how: 'Make picks for a race weekend.',
    reason: 'Made picks for a race weekend.',
  },
  {
    id: 'propeller_cap',
    label: 'Propeller cap',
    how: 'Make picks for five race weekends in a row.',
    reason: 'Made picks for five race weekends in a row.',
  },
  {
    id: 'halo',
    label: 'Halo',
    how: 'Get all five picks exactly right.',
    reason: 'Got all five picks exactly right.',
  },
  {
    id: 'laurel',
    label: 'Laurel wreath',
    how: 'Win a race weekend.',
    reason: 'Won a race weekend.',
  },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  reason: string;
  honour?: string;
  how?: string;
}>;

export type AccessoryId = (typeof ACCESSORIES)[number]['id'];

export type Accessory = {
  id: AccessoryId;
  label: string;
  reason: string;
  honour?: string;
  how?: string;
};

export const ACCESSORY_IDS = ACCESSORIES.map(
  (accessory) => accessory.id,
) as AccessoryId[];

/** The crowns of a finished season, first to third. */
export const SEASON_CROWNS: Readonly<
  Record<number, readonly [AccessoryId, AccessoryId, AccessoryId]>
> = {
  2026: ['crown_gold_2026', 'crown_silver_2026', 'crown_bronze_2026'],
};

/** What playing in a season earns. */
export const SEASON_PLATES: Readonly<Record<number, AccessoryId>> = {
  2026: 'plate_2026',
};

/** Race weekends in a row for the propeller cap. */
export const PROPELLER_CAP_WEEKENDS = 5;

const BY_ID = new Map<string, Accessory>(
  ACCESSORIES.map((accessory) => [accessory.id, accessory]),
);

/**
 * An accessory by id. Null for none, and for an id this build does not know:
 * the app in someone's pocket can be older than the accessory.
 */
export function findAccessory(id: string | null | undefined): Accessory | null {
  return (id && BY_ID.get(id)) || null;
}

/**
 * What the picker shows: everything earned, then what can still be earned.
 * Something that can no longer be earned is only shown to those who have it.
 */
export function accessoryShelf(
  owned: readonly string[],
): Array<Accessory & { earned: boolean }> {
  const shelf = [...BY_ID.values()].map((accessory) => ({
    ...accessory,
    earned: owned.includes(accessory.id),
  }));
  return [
    ...shelf.filter((accessory) => accessory.earned),
    ...shelf.filter((accessory) => !accessory.earned && accessory.how),
  ];
}
