// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Mailboxes: the mailboxes this server reads mail from.
 *
 *   GET    /mailboxes                         every mailbox, the ways to connect one, whether this server sends mail, the apps that read mail
 *   POST   /mailboxes                         connect one: every step is run, and it is saved only when all pass
 *   GET    /mailboxes/:id                     one mailbox, with its last 24 hours
 *   PATCH  /mailboxes/:id                     change its server, port, sign-in or password (the same steps again)
 *   PUT    /mailboxes/:id/reader              which app reads it, or none
 *   POST   /mailboxes/:id/start-from-now      reading begins after the newest message; what waits stays in the mailbox
 *   POST   /mailboxes/:id/bring-in            reading goes on from where it stopped
 *   POST   /mailboxes/:id/test                "Send a test": two mails, one to a plus-address
 *   DELETE /mailboxes/:id                     stop reading it; nothing in the mailbox is changed
 *   PUT    /mailboxes/apps/:provider          the owner's own app at Microsoft or Google; its secret is never sent back
 *   POST   /mailboxes/sign-in                 start a Microsoft or Google sign-in: the provider's page to open
 *   GET    /mailboxes/sign-in/:id             how that sign-in stands, for the person who started it
 *   GET    /mailboxes/sign-in/callback        where the provider sends the browser back (no session: see `sign-in.ts`)
 *   POST   /settings/email/sign-in            start a sign-in that the server's own mail goes out through (`send-grant.ts`)
 *   GET    /settings/email/sign-in/:id        how that sign-in stands, for the person who started it
 *
 * Under `system:settings:manage`, the grant the mail server's own settings
 * are under: a mailbox's password is a server-wide secret. Every call is a
 * signed-in person's, never an API key's, and audited without the password,
 * which no reply ever carries. On the trial profile, connecting and reading
 * are off, and the list says why.
 */
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { strangerDoor } from '../../routes/x-door/stranger.js';
import { tagRoutes } from '../../security/route-audience.js';
import { refuseUnlessAllowed } from '../../trial/refuse.js';
import { API_FAILURES } from './api-http.js';
import { IMAP_FAILURES, IMAP_PORTS, IMAP_STEPS } from './imap-client.js';
import { MAILBOX_AUDIENCES, MAILBOX_PROVIDERS } from './providers.js';
import { SignInError, SIGN_IN_OUTCOMES, type MailboxSignIn } from './sign-in.js';
import { MailboxConflictError, MAILBOX_FAILURES, MAILBOX_HOLDS, MAILBOX_PAUSES, MAILBOX_SENDER_CHECKS } from './store.js';
import { MAILBOX_WAYS, MailboxInputError, MailboxStateError, type MailboxConnectResult, type MailboxService } from './service.js';
import { MailboxSendingOffError } from './test-mail.js';
import type { MailSendGrant } from './send-grant.js';
import { refuseLockedChange } from '../../trial/operator-lock.js';

export interface MailboxRoutesDeps {
  service: MailboxService;
  signIn: MailboxSignIn;
  sendGrant?: MailSendGrant | undefined;
  /** Microsoft and Google are on the internet: with network features off no sign-in to send starts. */
  networkFeatures?: boolean | undefined;
  /** `PERMISSIONS.settingsManage`. */
  manageGrant: string;
}

const failureCode = z.enum(MAILBOX_FAILURES as unknown as [string, ...string[]]);
const readFailure = z.enum([...new Set([...IMAP_FAILURES, ...API_FAILURES])] as unknown as [string, ...string[]]);
const provider = z.enum(MAILBOX_PROVIDERS);
const step = z.enum(IMAP_STEPS);

const mailboxView = z
  .object({
    id: z.string(),
    revision: z.number(),
    way: z.enum(MAILBOX_WAYS),
    address: z.string(),
    host: z.string(),
    port: z.number(),
    username: z.string(),
    /** Always true: a password or a sign-in is saved, and never shown. */
    passwordSaved: z.literal(true),
    /** Microsoft: a shared mailbox, read with `username`'s sign-in. */
    shared: z.boolean(),
    /** When the provider ends the sign-in by itself; null when it did not say. */
    signInEndsAt: z.number().nullable(),
    /** The app that reads it; null: none, and its mail stays in the mailbox. */
    reader: z.string().nullable(),
    health: z.enum(['off', 'needs-person', 'failing', 'waiting-for-app', 'held-back', 'catching-up', 'healthy']),
    paused: z.object({ reason: z.enum(MAILBOX_PAUSES), at: z.number(), count: z.number().nullable() }).nullable(),
    error: z.object({ code: failureCode, step: step.nullable(), detail: z.string().nullable(), at: z.number() }).nullable(),
    failingSince: z.number().nullable(),
    checkedAt: z.number().nullable(),
    okAt: z.number().nullable(),
    lastMessageAt: z.number().nullable(),
    backlog: z.number(),
    heldBack: z.enum(MAILBOX_HOLDS).nullable(),
    plusAddressing: z.enum(['unknown', 'yes', 'no']),
    test: z.object({ state: z.enum(['waiting', 'passed', 'plus-failed', 'not-arrived']), sentAt: z.number(), plainAt: z.number().nullable(), plusAt: z.number().nullable() }).nullable(),
    /** Whose checks its mail's senders are judged by: what the last test mail showed over IMAP, the provider's own otherwise. */
    senderCheck: z.object({ state: z.enum([...MAILBOX_SENDER_CHECKS, 'provider']), server: z.string().nullable(), at: z.number().nullable() }).nullable(),
    baselineAt: z.number(),
    createdAt: z.number(),
  })
  .strict();

const appView = z.object({
  provider,
  saved: z.boolean(),
  clientId: z.string().nullable(),
  audience: z.enum(MAILBOX_AUDIENCES).nullable(),
  tenant: z.string().nullable(),
  /** True once saved: a secret is kept, and never shown again. */
  secretSaved: z.boolean(),
  updatedAt: z.number().nullable(),
});
const callbackProblem = z.enum(['not-set', 'not-https', 'raw-ip', 'local-name']);

const wayView = z.object({ way: z.enum(MAILBOX_WAYS), available: z.boolean(), reason: z.enum(['network-off', 'trial-mode', 'hosted-mode', 'later']).nullable() });

const listReply = z.object({
  data: z.object({
    mailboxes: z.array(mailboxView),
    ways: z.array(wayView),
    /** Whether this server sends mail, which "Send a test" needs. */
    sending: z.boolean(),
    readers: z.array(z.object({ key: z.string(), name: z.string() })),
    /** The owner's apps at Microsoft and Google: never a secret. */
    apps: z.array(appView),
    /** The address to register at the providers, and per provider why it cannot work, or null. */
    callback: z.object({
      uri: z.string().nullable(),
      problems: z.object({ microsoft: callbackProblem.nullable(), google: callbackProblem.nullable() }),
    }),
  }),
});

const connectReply = z.object({
  data: z.object({
    connected: z.boolean(),
    mailbox: mailboxView.nullable(),
    /** The steps that passed, in order. */
    passed: z.array(step),
    failure: z.object({ step, code: readFailure, detail: z.string().nullable() }).nullable(),
  }),
});

const port = z.number().int().refine((value) => (IMAP_PORTS as readonly number[]).includes(value), { message: 'A mailbox is read on port 993 or 143.' });
const connectBody = z
  .object({
    address: z.string().min(3).max(254),
    host: z.string().min(1).max(253),
    port,
    username: z.string().max(254).optional(),
    password: z.string().min(1).max(1024),
  })
  .strict();
const changeBody = z
  .object({ revision: z.number().int(), host: z.string().min(1).max(253), port, username: z.string().max(254).optional(), password: z.string().max(1024).optional() })
  .strict();
const revisionBody = z.object({ revision: z.number().int() }).strict();
const readerBody = z.object({ revision: z.number().int(), reader: z.string().min(1).max(64).nullable() }).strict();
const params = z.object({ id: z.string().min(1).max(64) });
const providerParams = z.object({ provider });
const appBody = z
  .object({ clientId: z.string().min(1).max(255), clientSecret: z.string().max(1024).optional(), audience: z.enum(['work', 'personal']).optional(), tenant: z.string().max(128).nullable().optional() })
  .strict();
const signInBody = z
  .object({ provider, address: z.string().min(3).max(254).optional(), shared: z.boolean().optional(), mailboxId: z.string().min(1).max(64).optional() })
  .strict()
  .refine((body) => (body.address === undefined) !== (body.mailboxId === undefined), { message: 'Name an address for a new mailbox, or the mailbox to sign in again.' });
const signInReply = z.object({ data: z.object({ id: z.string(), authorizeUrl: z.string() }) });
const sendSignInBody = z.object({ provider, address: z.string().min(3).max(254).optional() }).strict();
const signInStatus = z.object({
  data: z.object({
    state: z.enum(['waiting', 'ended']),
    outcome: z.enum(SIGN_IN_OUTCOMES).nullable(),
    signedInAs: z.string().nullable(),
    mailboxId: z.string().nullable(),
    signInEndsAt: z.number().nullable(),
  }),
});
const callbackQuery = z.object({ code: z.string().max(4096).optional(), state: z.string().max(256).optional(), error: z.string().max(256).optional() }).passthrough();

const dayReply = z.object({
  data: z.object({
    mailbox: mailboxView,
    hours: z.array(z.object({ at: z.number(), received: z.number(), done: z.number(), ignored: z.number(), failed: z.number(), waiting: z.number() })),
    recent: z.array(z.object({ at: z.number(), state: z.enum(['done', 'ignored', 'failed', 'waiting', 'erased']), reason: z.string().nullable(), tooLarge: z.boolean() })),
  }),
});

function userOf(request: FastifyRequest): string {
  if (request.apiKeyPrincipal != null) throw new ForbiddenError('Mailboxes are managed by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
  const user = (request as unknown as { user?: { id?: string } }).user;
  if (user?.id === undefined) throw new UnauthorizedError();
  return user.id;
}

/** The service's own refusals, as the API's. */
async function answering<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof MailboxInputError) throw new ValidationFailedError(error.message, { field: error.field });
    if (error instanceof MailboxConflictError) throw new ConflictError(error.message);
    if (error instanceof MailboxSendingOffError) throw new ConflictError('This server sends no mail yet. Set up sending in Email settings first.', 'CONFLICT', { reason: 'sending-off' });
    if (error instanceof SignInError) {
      if (error.reason === 'gone') throw new NotFoundError(error.message);
      if (error.reason === 'no-app' || error.reason === 'no-callback' || error.reason === 'wrong-kind') throw new ConflictError(error.message, 'CONFLICT', { reason: error.reason });
      throw new ValidationFailedError(error.message, { field: error.reason === 'not-shared' ? 'shared' : error.reason === 'client-id' ? 'clientId' : error.reason === 'secret' ? 'clientSecret' : error.reason });
    }
    if (error instanceof MailboxStateError) {
      if (error.reason === 'gone') throw new NotFoundError(error.message);
      if (error.reason === 'unknown-reader') throw new ValidationFailedError(error.message, { field: 'reader' });
      throw new ConflictError(error.message, 'CONFLICT', { reason: error.reason });
    }
    throw error;
  }
}

/** The audit's view of a connect: never the password, and never the server's words. */
const auditedResult = (result: MailboxConnectResult) => ({ connected: result.connected, failure: result.failure === null ? null : { step: result.failure.step, code: result.failure.code } });

export function mailboxRoutes(deps: MailboxRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    tagRoutes(app, 'staff');
    const manage = app.rbac.require(deps.manageGrant);
    const { service } = deps;
    const refuseOff = () => refuseUnlessAllowed(app.trialPolicy, 'mailboxes', 'Mailboxes are off on this server.');

    app.get('/mailboxes', { preHandler: manage, config: { audit: audited('rbac') }, schema: { response: { 200: listReply } } }, async (request) => {
      userOf(request);
      const [mailboxes, ways, sending, readers, apps, callback] = await Promise.all([service.list(), service.ways(), service.sending(), service.readers(), deps.signIn.apps(), deps.signIn.callback()]);
      return { data: { mailboxes, ways, sending, readers: [...readers], apps, callback } };
    });

    app.post('/mailboxes', { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: connectBody, response: { 200: connectReply } } }, async (request) => {
      const by = userOf(request);
      refuseOff();
      const result = await answering(() => service.connect(request.body, by));
      await app.rbac.audit(request, { category: 'settings', action: result.connected ? 'mail.mailbox.connected' : 'mail.mailbox.connect-failed', changes: { after: { address: request.body.address, host: request.body.host, port: request.body.port, id: result.mailbox?.id ?? null, ...auditedResult(result) } } });
      return { data: result };
    });

    app.get('/mailboxes/:id', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params, response: { 200: dayReply } } }, async (request) => {
      userOf(request);
      const mailbox = await answering(() => service.get(request.params.id));
      const day = await service.day(request.params.id);
      return { data: { mailbox, ...day } };
    });

    app.patch('/mailboxes/:id', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params, body: changeBody, response: { 200: connectReply } } }, async (request) => {
      userOf(request);
      refuseOff();
      const before = await answering(() => service.get(request.params.id));
      const { revision, ...input } = request.body;
      const result = await answering(() => service.change(request.params.id, revision, input));
      await app.rbac.audit(request, {
        category: 'settings',
        action: result.connected ? 'mail.mailbox.changed' : 'mail.mailbox.change-failed',
        changes: { before: { host: before.host, port: before.port, username: before.username }, after: { host: input.host, port: input.port, username: input.username ?? null, password: input.password === undefined || input.password.length === 0 ? 'kept' : 'replaced', ...auditedResult(result) } },
      });
      return { data: result };
    });

    app.put('/mailboxes/:id/reader', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params, body: readerBody, response: { 200: z.object({ data: mailboxView }) } } }, async (request) => {
      userOf(request);
      const before = await answering(() => service.get(request.params.id));
      const mailbox = await answering(() => service.setReader(request.params.id, request.body.revision, request.body.reader));
      await app.rbac.audit(request, { category: 'settings', action: 'mail.mailbox.reader', changes: { before: { id: before.id, reader: before.reader }, after: { id: mailbox.id, reader: mailbox.reader } } });
      return { data: mailbox };
    });

    app.post('/mailboxes/:id/start-from-now', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params, body: revisionBody, response: { 200: connectReply } } }, async (request) => {
      userOf(request);
      refuseOff();
      const result = await answering(() => service.startFromNow(request.params.id, request.body.revision));
      await app.rbac.audit(request, { category: 'settings', action: 'mail.mailbox.started-from-now', changes: { after: { id: request.params.id, ...auditedResult(result) } } });
      return { data: result };
    });

    app.post('/mailboxes/:id/bring-in', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params, body: revisionBody, response: { 200: connectReply } } }, async (request) => {
      userOf(request);
      refuseOff();
      const result = await answering(() => service.bringIn(request.params.id, request.body.revision));
      await app.rbac.audit(request, { category: 'settings', action: 'mail.mailbox.brought-in', changes: { after: { id: request.params.id, ...auditedResult(result) } } });
      return { data: result };
    });

    app.post('/mailboxes/:id/test', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params, response: { 200: z.object({ data: mailboxView }) } } }, async (request) => {
      const by = userOf(request);
      refuseOff();
      let mailbox;
      try {
        mailbox = await answering(() => service.sendTest(request.params.id, by));
      } catch (error) {
        if (error instanceof AppError) throw error;
        // The mail server refused or could not be reached: said plainly, never with its own words.
        throw new AppError(502, 'MAIL_SEND_FAILED', 'This server’s mail settings could not send the test. Check them in Email settings.');
      }
      await app.rbac.audit(request, { category: 'settings', action: 'mail.mailbox.tested', changes: { after: { id: mailbox.id } } });
      return { data: mailbox };
    });

    app.put('/mailboxes/apps/:provider', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params: providerParams, body: appBody, response: { 200: z.object({ data: appView }) } } }, async (request) => {
      const by = userOf(request);
      refuseOff();
      const saved = await answering(() => deps.signIn.saveApp(request.params.provider, request.body, by));
      await app.rbac.audit(request, {
        category: 'settings',
        action: 'mail.mailbox.app-saved',
        changes: { after: { provider: saved.provider, clientId: saved.clientId, audience: saved.audience, tenant: saved.tenant, secret: request.body.clientSecret === undefined || request.body.clientSecret.length === 0 ? 'kept' : 'replaced' } },
      });
      return { data: saved };
    });

    app.post('/mailboxes/sign-in', { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: signInBody, response: { 200: signInReply } } }, async (request) => {
      const by = userOf(request);
      refuseOff();
      const started = await answering(() => deps.signIn.start(request.body, by));
      await app.rbac.audit(request, { category: 'settings', action: 'mail.mailbox.sign-in-started', changes: { after: { provider: request.body.provider, address: request.body.address ?? null, mailbox: request.body.mailboxId ?? null, shared: request.body.shared === true } } });
      return { data: started };
    });

    app.get(
      '/mailboxes/sign-in/:id',
      { preHandler: manage, config: { audit: auditExempt('reads how a sign-in this person started stands: it changes nothing') }, schema: { params, response: { 200: signInStatus } } },
      async (request) => {
        const by = userOf(request);
        const status = await deps.signIn.status(request.params.id, by);
        if (status === null) throw new NotFoundError('No such sign-in.');
        return { data: status };
      },
    );

    app.post('/settings/email/sign-in', { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: sendSignInBody, response: { 200: signInReply } } }, async (request) => {
      const by = userOf(request);
      // On a trial all mail goes through the operator's relay: no mail server of one's own, signed in or not.
      refuseLockedChange(app.trialPolicy, 'email.smtp', request.body.provider);
      if (deps.sendGrant === undefined || deps.networkFeatures === false) throw new ConflictError('Signing in to send mail needs network features on.', 'CONFLICT', { reason: 'network-off' });
      const started = await answering(() => deps.signIn.start({ provider: request.body.provider, address: request.body.address, purpose: 'send' }, by));
      await app.rbac.audit(request, { category: 'settings', action: 'settings.email.sign-in-started', changes: { after: { provider: request.body.provider } } });
      return { data: started };
    });

    app.get(
      '/settings/email/sign-in/:id',
      { preHandler: manage, config: { audit: auditExempt('reads how a sign-in this person started stands: it changes nothing') }, schema: { params, response: { 200: signInStatus } } },
      async (request) => {
        const by = userOf(request);
        const status = await deps.signIn.status(request.params.id, by);
        if (status === null) throw new NotFoundError('No such sign-in.');
        return { data: status };
      },
    );

    app.delete('/mailboxes/:id', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params, response: { 204: z.null() } } }, async (request, reply) => {
      userOf(request);
      const removed = await answering(() => service.remove(request.params.id));
      await app.rbac.audit(request, { category: 'settings', action: 'mail.mailbox.removed', changes: { before: { id: removed.id, address: removed.address, host: removed.host } } });
      return reply.code(204).send(null);
    });
  };
}

/** Where the dashboard shows how a sign-in ended. */
function backTo(outcome: string, mailboxId: string | null, purpose: 'read' | 'send'): string {
  const query = new URLSearchParams({ signIn: outcome }).toString();
  if (purpose === 'send') return `/studio/settings?${query}#email`;
  return mailboxId === null ? `/settings/mailboxes?${query}` : `/settings/mailboxes/${encodeURIComponent(mailboxId)}?${query}`;
}

/**
 * The fixed address Microsoft and Google send the browser back to. Registered
 * under `/api/v1`, apart from the rest: it reads no session, because the
 * browser that comes back is often not the one that started (the desktop app
 * opens the system's). The sign-in itself is the proof (`sign-in.ts`).
 */
export function mailboxCallbackRoutes(deps: { signIn: MailboxSignIn }): FastifyPluginAsyncZod {
  return async (app) => {
    tagRoutes(app, 'staff');
    strangerDoor(app);
    app.get(
      '/mailboxes/sign-in/callback',
      {
        config: { rateLimitBucket: 'connect-door', audit: auditExempt('a provider sending the browser back: the sign-in writes its own audit row, as the person who started it') },
        // Kept out of the public spec: only a provider's redirect lands here.
        schema: { hide: true, querystring: callbackQuery },
      },
      async (request, reply) => {
        const { code, state, error } = request.query;
        let ended: { outcome: string; mailboxId: string | null; purpose: 'read' | 'send' };
        try {
          ended = await deps.signIn.complete({ state: state ?? null, code: code ?? null, error: error ?? null });
        } catch (failure) {
          request.log.warn({ err: failure }, 'a mailbox sign-in could not be finished');
          ended = { outcome: 'failed', mailboxId: null, purpose: 'read' };
        }
        void reply.header('cache-control', 'no-store').header('referrer-policy', 'no-referrer');
        return reply.redirect(backTo(ended.outcome, ended.mailboxId, ended.purpose), 303);
      },
    );
  };
}
