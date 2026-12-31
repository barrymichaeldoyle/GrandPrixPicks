/**
 * The break between two race weekends in the activity stream.
 *
 * No label: the block underneath already flies the flag and names the race, and
 * saying it again here would be the interface narrating its own layout. This
 * mark has one job, which is "different weekend".
 */
export function WeekendSplit() {
  return <div className="gpp-weekend-split" aria-hidden="true" />;
}
