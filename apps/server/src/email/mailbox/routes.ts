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

import { audited } from '../../audit/coverage.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { tagRoutes } from '../../security/route-audience.js';
import { refuseUnlessAllowed } from '../../trial/refuse.js';
import { IMAP_FAILURES, IMAP_PORTS, IMAP_STEPS } from './imap-client.js';
import { MailboxConflictError, MAILBOX_HOLDS, MAILBOX_PAUSES } from './store.js';
import { MAILBOX_WAYS, MailboxInputError, MailboxStateError, type MailboxConnectResult, type MailboxService } from './service.js';
import { MailboxSendingOffError } from './test-mail.js';

export interface MailboxRoutesDeps {
  service: MailboxService;
  /** `PERMISSIONS.settingsManage`. */
  manageGrant: string;
}

const failureCode = z.enum([...IMAP_FAILURES, 'numbering-changed']);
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
    /** Always true: a password is saved, and never shown. */
    passwordSaved: z.literal(true),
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
    baselineAt: z.number(),
    createdAt: z.number(),
  })
  .strict();

const wayView = z.object({ way: z.enum(MAILBOX_WAYS), available: z.boolean(), reason: z.enum(['network-off', 'trial-mode', 'hosted-mode', 'later']).nullable() });

const listReply = z.object({
  data: z.object({
    mailboxes: z.array(mailboxView),
    ways: z.array(wayView),
    /** Whether this server sends mail, which "Send a test" needs. */
    sending: z.boolean(),
    readers: z.array(z.object({ key: z.string(), name: z.string() })),
  }),
});

const connectReply = z.object({
  data: z.object({
    connected: z.boolean(),
    mailbox: mailboxView.nullable(),
    /** The steps that passed, in order. */
    passed: z.array(step),
    failure: z.object({ step, code: z.enum(IMAP_FAILURES), detail: z.string().nullable() }).nullable(),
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
      const [mailboxes, ways, sending, readers] = await Promise.all([service.list(), service.ways(), service.sending(), service.readers()]);
      return { data: { mailboxes, ways, sending, readers: [...readers] } };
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

    app.delete('/mailboxes/:id', { preHandler: manage, config: { audit: audited('rbac') }, schema: { params, response: { 204: z.null() } } }, async (request, reply) => {
      userOf(request);
      const removed = await answering(() => service.remove(request.params.id));
      await app.rbac.audit(request, { category: 'settings', action: 'mail.mailbox.removed', changes: { before: { id: removed.id, address: removed.address, host: removed.host } } });
      return reply.code(204).send(null);
    });
  };
}
