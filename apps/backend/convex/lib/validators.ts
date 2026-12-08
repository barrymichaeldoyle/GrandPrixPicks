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
