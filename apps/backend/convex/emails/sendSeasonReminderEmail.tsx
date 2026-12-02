'use node';

import { v } from 'convex/values';
import { render } from 'react-email';

import { internalAction } from '../_generated/server';
import { sendEmail } from '../lib/email';
import { SeasonOpenEmail } from './SeasonOpenEmail';

/**
 * Renders and sends the one `seasonReminders` email. Scheduled by
 * `seasonReminders.sendPicksOpen`, which has already marked the row sent, so
 * this runs at most once per address; `reminderId` is the idempotency key for
 * a retry of the action itself.
 *
 * The link goes to the landing page, not the race page: these are people with
 * no account, and that is where a signed-out visitor can pick.
 */
export const send = internalAction({
  args: {
    reminderId: v.id('seasonReminders'),
    to: v.string(),
    season: v.number(),
    raceName: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const appUrl = process.env.APP_URL ?? 'https://grandprixpicks.com';
    const url = new URL('/', appUrl);
    url.searchParams.set('utm_source', 'email');
    url.searchParams.set('utm_medium', 'email');
    url.searchParams.set('utm_campaign', `season_open_${args.season}`);
    const picksUrl = url.toString();

    await sendEmail(ctx, {
      from:
        process.env.EMAIL_FROM ??
        'Grand Prix Picks <noreply@grandprixpicks.com>',
      to: args.to,
      subject: `${args.season} picks are open: ${args.raceName}`,
      html: await render(
        <SeasonOpenEmail
          season={args.season}
          raceName={args.raceName}
          picksUrl={picksUrl}
          logoUrl={`${appUrl}/logo-email.png`}
        />,
      ),
      text: [
        `${args.season} picks are open.`,
        `Pick your Top 5 for the ${args.raceName}. Each session is scored when it finishes.`,
        '',
        picksUrl,
        '',
        'You asked for this email on grandprixpicks.com. It is the only one this address will get.',
      ].join('\n'),
      idempotencyKey: `season-open-${args.reminderId}`,
    });
    return null;
  },
});
