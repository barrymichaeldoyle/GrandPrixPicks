import { Zap } from 'lucide-react';
export function SprintBadge() {
  return (
    <span className="night-chip w-fit shrink-0 border-2 bg-sprint-text px-1.5 py-0.5 text-xs text-ink">
      <Zap aria-hidden size={12} fill="currentColor" />
      Sprint
    </span>
  );
}
