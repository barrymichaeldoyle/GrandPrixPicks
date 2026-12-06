import { createFileRoute, redirect } from '@tanstack/react-router';

/**
 * Nothing is sold, so there is nothing to refund. See `pricing.tsx`. The terms
 * are the closest page that still answers "what did I agree to".
 */
export const Route = createFileRoute('/refund-policy')({
  beforeLoad: () => {
    throw redirect({ to: '/terms', replace: true, statusCode: 301 });
  },
});
