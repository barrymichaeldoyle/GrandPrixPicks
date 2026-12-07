import { SESSION_LABELS_FULL } from '@/lib/sessions';
import type { FeedEvent } from './types';
export { formatRelativeTime } from '@grandprixpicks/shared/dates';

export const SESSION_LABELS: Record<string, string> = SESSION_LABELS_FULL;

export function eventTotalPoints(event: FeedEvent): number {
  return (event.points ?? 0) + (event.h2hScore?.points ?? 0);
}
