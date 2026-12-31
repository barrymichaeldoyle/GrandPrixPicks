/**
 * The three ways a Top 5 pick scores.
 *
 * The landing page and the predictions hub each had their own copy: the hub's
 * as bordered cards with full-caps "POINTS" and different wording ("Elsewhere
 * in the top 5" against "In the actual Top 5"). Same three facts, so one list.
 */
const scoringBands = [
  {
    points: 5,
    unit: 'points',
    title: 'Exact position',
    short: 'Exact position',
    copy: 'Your driver finishes exactly where you predicted.',
    fieldClass: 'bg-result-exact',
  },
  {
    points: 3,
    unit: 'points',
    title: 'One position away',
    short: 'One place off, even fifth to sixth',
    copy: 'Your driver finishes one place above or below your pick.',
    fieldClass: 'bg-result-near',
  },
  {
    points: 1,
    unit: 'point',
    title: 'In the actual Top 5',
    short: 'Two or more places off, still in the top five',
    copy: 'Your driver finishes in the Top 5, two or more places from your pick.',
    fieldClass: 'bg-result-top5',
  },
] as const;

/**
 * `rule` sets each band as a ball, a title and a sentence. `list` is the short
 * version in rows. `field` makes each band a block of its own scoring colour,
 * with ink on it (all three clear 4.5:1).
 */
export function ScoringBands({
  className = '',
  variant = 'rule',
}: {
  className?: string;
  variant?: 'rule' | 'field' | 'list';
}) {
  if (variant === 'field') {
    return (
      <dl className={`grid content-start gap-2 ${className}`}>
        {scoringBands.map((band) => (
          <div
            key={band.points}
            className={`night-row grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-4 px-4 py-4 text-ink sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:px-5 ${band.fieldClass}`}
          >
            <dt className="contents">
              <span className="gpp-hero-digits row-span-2 text-current">
                {band.points}
                <span className="sr-only"> {band.unit}</span>
              </span>
              <span className="text-lg leading-tight font-black">
                {band.title}
              </span>
            </dt>
            <dd className="col-start-2 mt-0.5 text-sm leading-snug">
              {band.copy}
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  const list = variant === 'list';
  return (
    <dl
      className={`grid content-start ${list ? 'gap-2' : 'gap-x-8 gap-y-5'} ${className}`}
    >
      {scoringBands.map((band) => (
        <div
          key={band.points}
          className={
            list
              ? 'night-row grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-4 px-4 py-3'
              : undefined
          }
        >
          <dt className={list ? 'contents' : 'flex items-center gap-3'}>
            <span
              className={`night-ball h-12 w-12 border-4 text-2xl ${band.fieldClass}`}
            >
              {band.points}
              <span className="sr-only"> {band.unit}</span>
            </span>
            <span
              className={
                list ? 'text-base font-bold text-text' : 'font-bold text-text'
              }
            >
              {list ? band.short : band.title}
            </span>
          </dt>
          {!list && (
            <dd className="gpp-reading-copy mt-2 text-text-muted">
              {band.copy}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
