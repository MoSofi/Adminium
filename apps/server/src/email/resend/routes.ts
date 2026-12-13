// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Mailboxes → Resend: the Resend account this server receives
 * mail through.
 *
 *   GET    /mail/resend           the account (or none), whether it can be connected now, whether Resend can reach this server, the apps that read mail
 *   POST   /mail/resend           connect: the key is checked, the account read from now, a webhook registered when Resend can reach this server
 *   PUT    /mail/resend/key       a new key for the same account: where reading stands is kept
 *   PUT    /mail/resend/address   the address customers' mail is sent or forwarded to
 *   PUT    /mail/resend/reader    which app reads it, or none
 *   POST   /mail/resend/webhook   register the webhook again
 *   DELETE /mail/resend           delete the webhook at Resend, then the account here
 *
 * Under `system:settings:manage`, as the mailboxes: the key is a server-wide
 * secret. Every call is a signed-in person's, never an API key's, and audited
 * without the key, which no reply ever carries.
 */
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { tagRoutes } from '../../security/route-audience.js';
import { refuseUnlessAllowed } from '../../trial/refuse.js';
import { RESEND_FAILURES } from './api.js';
import { ResendGoneError, ResendInputError, type ResendConnectResult, type ResendService } from './service.js';
import { RESEND_ERRORS, RESEND_HOLDS, ResendConflictError } from './store.js';

export interface ResendRoutesDeps {
  service: ResendService;
  /** `PERMISSIONS.settingsManage`. */
  manageGrant: string;
  /** May Resend be connected now, and if not why: the trial profile and the network switch. */
  way(): { available: boolean; reason: 'network-off' | 'trial-mode' | 'hosted-mode' | null };
}

const accountView = z
  .object({
    id: z.string(),
    revision: z.number(),
    address: z.string().nullable(),
    /** The key's last four characters; the key itself is never shown. */
    keyHint: z.string(),
    webhook: z.enum(['registered', 'none']),
    reader: z.string().nullable(),
    health: z.enum(['off', 'failing', 'window-closing', 'waiting-for-app', 'held-back', 'catching-up', 'healthy']),
    error: z.object({ code: z.enum(RESEND_ERRORS), at: z.number() }).nullable(),
    failingSince: z.number().nullable(),
    checkedAt: z.number().nullable(),
    okAt: z.number().nullable(),
    lastMessageAt: z.number().nullable(),
    waitingSince: z.number().nullable(),
    keptUntil: z.number().nullable(),
    backlog: z.number(),
    heldBack: z.enum(RESEND_HOLDS).nullable(),
    gmailCode: z.object({ code: z.string(), at: z.number() }).nullable(),
    baselineAt: z.number(),
    createdAt: z.number(),
  })
  .strict();

const webhookState = z.enum(['registered', 'not-reachable', 'failed']);

const getReply = z.object({
  data: z.object({
    account: accountView.nullable(),
    available: z.boolean(),
    reason: z.enum(['network-off', 'trial-mode', 'hosted-mode']).nullable(),
    /** Whether Resend could reach this server now, so a webhook can be registered. */
    reachable: z.boolean(),
    readers: z.array(z.object({ key: z.string(), name: z.string() })),
  }),
});

const connectReply = z.object({
  data: z.discriminatedUnion('connected', [
    z.object({ connected: z.literal(true), account: accountView, webhook: webhookState }),
    z.object({ connected: z.literal(false), account: z.null(), failure: z.enum(RESEND_FAILURES) }),
  ]),
});

const key = z.string().min(1).max(256);
const revision = z.number().int();

function userOf(request: FastifyRequest): string {
  if (request.apiKeyPrincipal != null) throw new ForbiddenError('The Resend account is managed by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
  const user = (request as unknown as { user?: { id?: string } }).user;
  if (user?.id === undefined) throw new UnauthorizedError();
  return user.id;
}

async function answering<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ResendInputError) throw new ValidationFailedError(error.message, { field: error.field });
    if (error instanceof ResendConflictError) throw new ConflictError(error.message);
    if (error instanceof ResendGoneError) throw new NotFoundError(error.message);
    throw error;
  }
}

/** The audit's view of a connect: never the key. */
const auditedResult = (result: ResendConnectResult) => (result.connected ? { connected: true, webhook: result.webhook, keyHint: result.account.keyHint } : { connected: false, failure: result.failure });

export function resendRoutes(deps: ResendRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    tagRoutes(app, 'staff');
    const manage = app.rbac.require(deps.manageGrant);
    const { service } = deps;
    const refuseOff = () => {
      refuseUnlessAllowed(app.trialPolicy, 'mailboxes', 'Mailboxes are off on this server.');
      if (deps.way().reason === 'network-off') throw new ConflictError('Resend needs the internet, and network features are off on this server.', 'CONFLICT', { reason: 'network-off' });
    };

    app.get('/mail/resend', { preHandler: manage, config: { audit: audited('rbac') }, schema: { response: { 200: getReply } } }, async (request) => {
      userOf(request);
      const way = deps.way();
      const [account, reachable, readers] = await Promise.all([service.get(), service.reachable(), service.readers()]);
      return { data: { account, available: way.available, reason: way.reason, reachable, readers: [...readers] } };
    });

    app.post('/mail/resend', { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: z.object({ key }).strict(), response: { 200: connectReply } } }, async (request) => {
      const by = userOf(request);
      refuseOff();
      const result = await answering(() => service.connect(request.body.key, by));
      await app.rbac.audit(request, { category: 'settings', action: result.connected ? 'mail.resend.connected' : 'mail.resend.connect-failed', changes: { after: auditedResult(result) } });
      return { data: result };
    });

    app.put('/mail/resend/key', { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: z.object({ revision, key }).strict(), response: { 200: connectReply } } }, async (request) => {
      userOf(request);
      refuseOff();
      const result = await answering(() => service.replaceKey(request.body.revision, request.body.key));
      await app.rbac.audit(request, { category: 'settings', action: result.connected ? 'mail.resend.key-replaced' : 'mail.resend.key-refused', changes: { after: auditedResult(result) } });
      return { data: result };
    });

    app.put(
      '/mail/resend/address',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: z.object({ revision, address: z.string().min(3).max(254).nullable() }).strict(), response: { 200: z.object({ data: accountView }) } } },
      async (request) => {
        userOf(request);
        const before = await answering(() => service.get());
        const account = await answering(() => service.setAddress(request.body.revision, request.body.address));
        await app.rbac.audit(request, { category: 'settings', action: 'mail.resend.address', changes: { before: { address: before?.address ?? null }, after: { address: account.address } } });
        return { data: account };
      },
    );

    app.put(
      '/mail/resend/reader',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: z.object({ revision, reader: z.string().min(1).max(64).nullable() }).strict(), response: { 200: z.object({ data: accountView }) } } },
      async (request) => {
        userOf(request);
        const before = await answering(() => service.get());
        const account = await answering(() => service.setReader(request.body.revision, request.body.reader));
        await app.rbac.audit(request, { category: 'settings', action: 'mail.resend.reader', changes: { before: { reader: before?.reader ?? null }, after: { reader: account.reader } } });
        return { data: account };
      },
    );

    app.post(
      '/mail/resend/webhook',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { response: { 200: z.object({ data: z.object({ account: accountView, webhook: webhookState }) }) } } },
      async (request) => {
        userOf(request);
        refuseOff();
        const result = await answering(() => service.registerWebhook());
        await app.rbac.audit(request, { category: 'settings', action: 'mail.resend.webhook', changes: { after: { webhook: result.webhook } } });
        return { data: result };
      },
    );

    app.delete('/mail/resend', { preHandler: manage, config: { audit: audited('rbac') }, schema: { response: { 200: z.object({ data: z.object({ webhookDeleted: z.boolean() }) }) } } }, async (request) => {
      userOf(request);
      const { removed, webhookDeleted } = await answering(() => service.remove());
      await app.rbac.audit(request, { category: 'settings', action: 'mail.resend.removed', changes: { before: { id: removed.id, address: removed.address, keyHint: removed.keyHint }, after: { webhookDeleted } } });
      return { data: { webhookDeleted } };
    });
  };
}
