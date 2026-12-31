const SIZES = {
  xs: 'h-5 min-w-5 border-2 text-xs',
  sm: 'h-8 min-w-8 text-lg',
  md: 'h-12 min-w-12 border-4 text-2xl',
} as const;

const FILLS: Record<number, string> = {
  5: 'bg-result-exact',
  3: 'bg-result-near',
  1: 'bg-result-top5',
  0: 'bg-result-miss',
};

type PointsBallProps = {
  points: number;
  size?: keyof typeof SIZES;
  className?: string;
};

/** The points one pick scored. The colour helps; the number is the fact. */
export function PointsBall({
  points,
  size = 'sm',
  className = '',
}: PointsBallProps) {
  return (
    <span
      className={`night-ball ${SIZES[size]} ${FILLS[points] ?? 'bg-text'} ${className}`}
    >
      {points}
    </span>
  );
}
