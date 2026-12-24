import { Zap } from 'lucide-react';
export function SprintBadge() {
  return (
    <span className="inline-flex w-fit shrink-0 items-center gap-1 rounded-sm bg-sprint-text px-1.5 py-0.5 text-[11px] font-extrabold text-broadcast-base uppercase">
      <Zap aria-hidden size={12} fill="currentColor" />
      Sprint
    </span>
  );
}
