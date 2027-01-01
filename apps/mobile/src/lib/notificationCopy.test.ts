import { expect, it } from 'vitest';
import { notificationCopy } from './notificationCopy';

it.each([
  ['results_published', 'Qualifying results are in'],
  ['results_amended', 'Qualifying result changed'],
] as const)('keeps %s spoiler-free', (type, title) => {
  expect(
    notificationCopy({
      type,
      sessionType: 'quali',
      raceName: 'British GP',
      title: 'Winner',
      body: 'Penalty, 12 points',
    }),
  ).toEqual({ title, subtitle: 'British GP' });
});
it('names sprint qualifying and handles missing sessions', () => {
  expect(
    notificationCopy({ type: 'session_locked', sessionType: 'sprint_quali' })
      .title,
  ).toBe('Sprint Qualifying locked');
  expect(notificationCopy({ type: 'results_published' }).title).toBe(
    'Results are in',
  );
});
it('retains announcement text and follower names', () => {
  expect(
    notificationCopy({
      type: 'announcement',
      title: 'Calendar',
      body: 'Time changed',
    }),
  ).toEqual({ title: 'Calendar', subtitle: 'Time changed' });
  expect(
    notificationCopy({ type: 'new_follower', actorUsername: 'jay' }).title,
  ).toBe('jay followed you');
});
