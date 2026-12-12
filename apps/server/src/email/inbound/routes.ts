// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio → E-mail: mail that came in and could not be acted on.
 *
 *   GET    /mail/inbound/failed                 the list, newest first, a page at a time
 *   POST   /mail/inbound/failed/:id/retry       once more, while its content is kept
 *   POST   /mail/inbound/failed/retry-all       every one that can be, except any that crashed the server
 *   POST   /mail/inbound/failed/:id/dismiss     closed: its content goes
 *
 * Under `system:settings:manage`, the grant the mail server's settings are
 * under. Never a word of a mail and never its address: the sender is masked
 * (`a•••@e•••.de`), and a mail that named no readable sender says so. Every
 * call is a signed-in person's, never an API key's, and audited by id alone.
 */
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../errors.js';
import type { InboundCore, InboundFailedView } from '../../inbound/index.js';
import { tagRoutes } from '../../security/route-audience.js';
import { MAIL_INBOUND_CHANNEL } from './channel.js';

export interface MailInboundRoutesDeps {
  inbound: Pick<InboundCore, 'failed'>;
  /** `PERMISSIONS.settingsManage`. */
  manageGrant: string;
}

const failedView = z
  .object({
    id: z.string(),
    /** Which way it came in: `imap`, `resend`, … */
    source: z.string(),
    kind: z.string(),
    reason: z.string().nullable(),
    /** Who it says it is from, masked; null when it named no readable sender. */
    masked: z.string().nullable(),
    receivedAt: z.number(),
    attempts: z.number(),
    retryable: z.boolean(),
  })
  .strict();
const failedQuery = z.object({ cursor: z.string().max(400).optional() });
const failedReply = z.object({ data: z.array(failedView), next: z.string().nullable(), summary: z.object({ failed: z.number(), more: z.boolean() }) });
const failedParams = z.object({ id: z.string().min(1).max(64) });
/** How many failed mails the count reads, at most. */
const FAILED_COUNT_MAX = 200;

const failedOf = (event: InboundFailedView): z.infer<typeof failedView> => ({
  id: event.id,
  source: event.source,
  kind: event.kind,
  reason: event.reason,
  masked: event.masked,
  receivedAt: event.receivedAt,
  attempts: event.attempts,
  retryable: event.retryable,
});

function signedIn(request: FastifyRequest): void {
  if (request.apiKeyPrincipal != null) throw new ForbiddenError('Received mail is looked after by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
  const user = (request as unknown as { user?: { id?: string } }).user;
  if (user?.id === undefined) throw new UnauthorizedError();
}

export function mailInboundRoutes(deps: MailInboundRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    tagRoutes(app, 'staff');
    const manage = app.rbac.require(deps.manageGrant);
    const failed = deps.inbound.failed;

    /** The failed mail with this id, or a 404: an event of another channel is not one of these. */
    async function mailNamed(id: string): Promise<InboundFailedView> {
      const event = await failed.get(id);
      if (event === null || event.channel !== MAIL_INBOUND_CHANNEL) throw new NotFoundError('No such failed mail.');
      return event;
    }

    app.get(
      '/mail/inbound/failed',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { querystring: failedQuery, response: { 200: failedReply } } },
      async (request) => {
        signedIn(request);
        const page = await failed.list({ channel: MAIL_INBOUND_CHANNEL, limit: 50, cursor: request.query.cursor ?? null });
        const count = await failed.count({ channel: MAIL_INBOUND_CHANNEL, limit: FAILED_COUNT_MAX });
        await app.rbac.audit(request, { category: 'data', action: 'mail.inbound.failed.read', changes: { after: { events: page.events.map((one) => one.id) } } });
        return { data: page.events.map(failedOf), next: page.next, summary: { failed: count.failed, more: count.more } };
      },
    );

    app.post(
      '/mail/inbound/failed/:id/retry',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { params: failedParams, response: { 200: z.object({ data: z.object({ retried: z.boolean() }) }) } } },
      async (request) => {
        signedIn(request);
        const before = await mailNamed(request.params.id);
        if (!before.retryable) throw new ConflictError('Its content is gone, so it cannot be tried again. Close it instead.', 'CONFLICT', { reason: 'body-gone' });
        const retried = await failed.retry(before.id);
        if (retried) await app.rbac.audit(request, { category: 'settings', action: 'mail.inbound.retried', changes: { after: { id: before.id, source: before.source, from: before.masked } } });
        return { data: { retried } };
      },
    );

    app.post(
      '/mail/inbound/failed/retry-all',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { response: { 200: z.object({ data: z.object({ retried: z.number(), more: z.boolean() }) }) } } },
      async (request) => {
        signedIn(request);
        const result = await failed.retryAll({ channel: MAIL_INBOUND_CHANNEL, limit: FAILED_COUNT_MAX });
        await app.rbac.audit(request, { category: 'settings', action: 'mail.inbound.retried-all', changes: { after: result } });
        return { data: result };
      },
    );

    app.post(
      '/mail/inbound/failed/:id/dismiss',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { params: failedParams, response: { 204: z.null() } } },
      async (request, reply) => {
        signedIn(request);
        const before = await mailNamed(request.params.id);
        if (await failed.dismiss(before.id)) await app.rbac.audit(request, { category: 'settings', action: 'mail.inbound.dismissed', changes: { before: { id: before.id, source: before.source, from: before.masked } } });
        return reply.code(204).send(null);
      },
    );
  };
}
