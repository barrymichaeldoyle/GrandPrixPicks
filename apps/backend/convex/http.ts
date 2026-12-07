import { httpRouter } from 'convex/server';
import { env, httpAction } from './_generated/server';
import { internal } from './_generated/api';
import { resend } from './lib/email';
import {
  type EmailUnsubscribeCategory,
  isEmailUnsubscribeCategory,
} from './lib/notificationChannels';
import {
  boundedBody,
  parseUploads,
  validSignature,
  YOUTUBE_TOPIC,
} from './lib/youtube';
const http = httpRouter();
http.route({
  path: '/youtube-websub',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const challenge = url.searchParams.get('hub.challenge');
    if (
      !env.YOUTUBE_WEBSUB_SECRET ||
      url.searchParams.get('hub.mode') !== 'subscribe' ||
      url.searchParams.get('hub.topic') !== YOUTUBE_TOPIC ||
      !challenge ||
      challenge.length > 1000
    ) {
      return new Response('Invalid challenge', { status: 400 });
    }
    const accepted = await ctx.runMutation(
      internal.youtubeUploads.confirmSubscription,
      {
        token: url.searchParams.get('token') ?? '',
        lease: Number(url.searchParams.get('hub.lease_seconds')),
      },
    );
    return new Response(accepted ? challenge : 'Subscription not requested', {
      status: accepted ? 200 : 403,
      headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
    });
  }),
});
http.route({
  path: '/youtube-websub',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const secret = env.YOUTUBE_WEBSUB_SECRET;
    if (!secret || secret.length < 32) {
      return new Response('Disabled', { status: 503 });
    }
    let bytes: Uint8Array;
    try {
      bytes = await boundedBody(request);
    } catch {
      return new Response('Invalid body', { status: 413 });
    }
    if (
      !(await validSignature(
        secret,
        request.headers.get('x-hub-signature'),
        bytes,
      ))
    ) {
      return new Response('Invalid signature', { status: 403 });
    }
    let uploads;
    try {
      uploads = parseUploads(new TextDecoder().decode(bytes));
    } catch {
      return new Response('Invalid feed', { status: 400 });
    }
    await ctx.runMutation(internal.youtubeUploads.ingest, { uploads });
    return new Response(null, { status: 204 });
  }),
});
async function readWorkerJson(request: Request): Promise<unknown> {
  if (
    !request.body ||
    request.headers.get('content-type')?.split(';')[0] !== 'application/json'
  ) {
    throw new Error('JSON required.');
  }
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) {
      break;
    }
    size += part.value.byteLength;
    if (size > 16_384) {
      await reader.cancel();
      throw new Error('Request too large.');
    }
    parts.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}
function workerAuthorized(request: Request): boolean {
  const secret = env.NEWS_WORKER_SECRET;
  return (
    !!secret &&
    secret.length >= 32 &&
    request.headers.get('authorization') === `Bearer ${secret}`
  );
}
function workerResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}
function objectWithKeys(
  value: unknown,
  required: string[],
  optional: string[] = [],
): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every(
      (key) => required.includes(key) || optional.includes(key),
    )
  );
}
http.route({
  path: '/news-worker/claim',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    if (!workerAuthorized(request)) {
      return workerResponse({ error: 'Unauthorized' }, 401);
    }
    try {
      const body = await readWorkerJson(request);
      if (!objectWithKeys(body, [])) {
        return workerResponse({ error: 'Invalid request' }, 400);
      }
      return workerResponse(
        await ctx.runMutation(internal.newsPipeline.claimBatch, {}),
      );
    } catch {
      return workerResponse({ error: 'Invalid request' }, 400);
    }
  }),
});
http.route({
  path: '/news-worker/submit',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    if (!workerAuthorized(request)) {
      return workerResponse({ error: 'Unauthorized' }, 401);
    }
    try {
      const body = await readWorkerJson(request);
      if (
        !objectWithKeys(body, ['batchId', 'proposals']) ||
        typeof body.batchId !== 'string' ||
        !Array.isArray(body.proposals) ||
        body.proposals.length > 5
      ) {
        return workerResponse({ error: 'Invalid request' }, 400);
      }
      for (const proposal of body.proposals) {
        if (
          !objectWithKeys(
            proposal,
            [
              'candidateId',
              'headline',
              'body',
              'category',
              'affectsSessions',
              'confidence',
              'reviewReason',
            ],
            ['raceSlug', 'contradictions', 'topic'],
          )
        ) {
          return workerResponse({ error: 'Invalid proposal' }, 400);
        }
      }
      return workerResponse(
        await ctx.runMutation(internal.newsPipeline.submitBatch, {
          batchId: body.batchId as never,
          proposals: body.proposals as never,
        }),
      );
    } catch {
      return workerResponse({ error: 'Invalid request' }, 400);
    }
  }),
});
http.route({
  path: '/news-worker/fail',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    if (!workerAuthorized(request)) {
      return workerResponse({ error: 'Unauthorized' }, 401);
    }
    try {
      const body = await readWorkerJson(request);
      if (
        !objectWithKeys(body, ['batchId']) ||
        typeof body.batchId !== 'string'
      ) {
        return workerResponse({ error: 'Invalid request' }, 400);
      }
      await ctx.runMutation(internal.newsPipeline.failBatch, {
        batchId: body.batchId as never,
      });
      return workerResponse({ ok: true });
    } catch {
      return workerResponse({ error: 'Invalid request' }, 400);
    }
  }),
});
http.route({
  path: '/resend-webhook',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    try {
      return await resend.handleResendEventWebhook(ctx, request);
    } catch (error) {
      // An unsigned or badly signed POST is a probe, not a failure. Anything
      // after verification still throws and reaches Sentry.
      if (error instanceof Error && error.name === 'WebhookVerificationError') {
        return new Response('Invalid signature', { status: 400 });
      }
      throw error;
    }
  }),
});
const UNSUBSCRIBE_TOPICS: Record<EmailUnsubscribeCategory, string> = {
  reminders: 'pick reminder emails',
  results: 'results emails',
  season_updates: 'season update emails',
  all: 'emails from Grand Prix Picks',
};
function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function unsubscribePage(body: string, status = 200) {
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Unsubscribe</title><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.5">${body}</body>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    },
  );
}
const unsubscribe = httpAction(async (ctx, request) => {
  const url = new URL(request.url);
  const token = url.searchParams.get('token');
  const category = url.searchParams.get('category');
  if (!token || token.length > 200 || !isEmailUnsubscribeCategory(category)) {
    return new Response('Invalid unsubscribe link.', { status: 400 });
  }
  const settingsUrl = `${process.env.APP_URL ?? 'https://grandprixpicks.com'}/settings#notifications`;
  const settingsLink = `<p><a href="${escapeHtml(settingsUrl)}">Notification settings</a></p>`;
  if (request.method === 'GET') {
    // Link scanners must not change preferences. One-click providers POST.
    const allAction = `?token=${encodeURIComponent(token)}&category=all`;
    return unsubscribePage(
      `<form method="post"><button>Stop ${UNSUBSCRIBE_TOPICS[category]}</button></form>` +
        (category === 'all'
          ? ''
          : `<form method="post" action="${escapeHtml(allAction)}" style="margin-top:1rem"><button>Stop all emails</button></form>`) +
        settingsLink,
    );
  }
  const ok = await ctx.runMutation(internal.notificationEmails.unsubscribe, {
    token,
    category,
  });
  return ok
    ? unsubscribePage(
        `<p>You won't get ${UNSUBSCRIBE_TOPICS[category]} any more.</p>${settingsLink}`,
      )
    : new Response('Invalid unsubscribe link.', {
        status: 400,
        headers: { 'Cache-Control': 'no-store' },
      });
});
http.route({
  path: '/notifications/unsubscribe',
  method: 'GET',
  handler: unsubscribe,
});
http.route({
  path: '/notifications/unsubscribe',
  method: 'POST',
  handler: unsubscribe,
});
export default http;
