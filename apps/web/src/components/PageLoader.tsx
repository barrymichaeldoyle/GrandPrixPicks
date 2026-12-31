import { Loader2 } from 'lucide-react';

export function PageLoader() {
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center"
    >
      <Loader2
        className="h-10 w-10 animate-spin text-accent"
        strokeWidth={3.5}
        aria-hidden
      />
      <span className="sr-only">Loading</span>
    </div>
  );
}
