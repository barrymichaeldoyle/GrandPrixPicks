import { Link } from '@tanstack/react-router';

export function ScoringPolicyNote({ className = '' }: { className?: string }) {
  return (
    <p className={className}>
      Grid penalties don’t change qualifying results.{' '}
      <Link
        to="/results-policy"
        hash="sessions-heading"
        className="gpp-touch-target night-link whitespace-nowrap"
      >
        How scoring works
      </Link>
    </p>
  );
}
