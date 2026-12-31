import { PAINT_IDS } from '@grandprixpicks/shared/playerPaint';
import { v } from 'convex/values';

/** A weekend session: `@grandprixpicks/shared/sessions` `SessionType`. */
export const sessionTypeValidator = v.union(
  v.literal('quali'),
  v.literal('sprint_quali'),
  v.literal('sprint'),
  v.literal('race'),
);

/** A player's units: `@grandprixpicks/shared/units` `UnitSystem`. */
export const unitSystemValidator = v.union(
  v.literal('metric'),
  v.literal('uk'),
  v.literal('us'),
);

/** A helmet or car colour: `@grandprixpicks/shared/playerPaint` `PaintId`. */
export const paintIdValidator = v.union(
  ...PAINT_IDS.map((id) => v.literal(id)),
);
