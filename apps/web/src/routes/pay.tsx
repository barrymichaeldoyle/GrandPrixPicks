import { createFileRoute, redirect } from '@tanstack/react-router';

/**
 * The Paddle checkout page is gone with the pricing page. See `pricing.tsx`.
 */
export const Route = createFileRoute('/pay')({
  beforeLoad: () => {
    throw redirect({ to: '/', replace: true, statusCode: 301 });
  },
});
