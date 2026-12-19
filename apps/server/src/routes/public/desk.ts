// SPDX-License-Identifier: MIT
/**
 * A SUPPORT DESK'S CUSTOMER SIDE: the requests a customer reads and answers,
 * the web form, and the help centre's search.
 *
 * Each route runs the public gate first, as every public route does, and then
 * finds its desk from the key: the desk whose ticket table one of the key's
 * entries reads (the help routes: whose article table one does). A key that
 * reaches no desk is answered as for a request that is not there. Who asks
 * is the key's own sign-in, never a column a caller names:
 *
 *  - a CUSTOMER: a verified session on the key's identity, when that is the
 *    desk's customer table. They read and answer every request of theirs the
 *    desk shows in the portal (`portal_open`), merged ones left out.
 *  - a LINK: a session opened by a ticket's own link (the key's identity is
 *    the ticket table, by its link code). It reads and answers that request
 *    alone, and ends when the desk stops the link or makes a new one.
 *  - a GUEST: nobody. A guest only sends the web form, and only after a human
 *    check; their request is worked once they press the link it mails them.
 *
 * What is read is the desk's own: the state a customer sees (`customer_state`,
 * never the staff's), the public thread (never a note), the agent's shown
 * name. The routes:
 *
 *   GET  /public/desk/requests                   the asker's requests
 *   GET  /public/desk/requests/:code             one, with its public thread
 *   POST /public/desk/requests/:code/reply       a message from the customer
 *   POST /public/desk/requests/:code/solve       "This solved it"
 *   POST /public/desk/requests/:code/reopen      "Reopen", inside the window
 *   POST /public/desk/requests                   the web form
 *   POST /public/desk/requests/confirm-again     a guest's confirm mail, again
 *   POST /public/desk/requests/withdraw          a guest's "Wrong address?"
 *   POST /public/desk/files?name=                one file for the next form or reply
 *   GET  /public/desk/requests/:code/files/:id   a file of the thread
 *   GET  /public/desk/help/search?q=             articles that hold every word
 *   GET  /public/desk/help/popular               the most read articles
 *   GET  /public/desk/help/files/:id             a public article's file
 *
 * A FILE a customer sends goes up first, one a request, the body being the
 * file (`web-files.ts`): judged as a mail's file is, by its bytes and its
 * size, and handed to the owner's malware scanner; a guest proves a person
 * sent each one (`x-adminium-proof`, purpose `upload`). The form or the reply
 * then names the ids it was answered (`files`), at most twenty, and they
 * become the message's files when it is written. A file is downloaded through
 * the request it belongs to, by the one who may read that request, and only
 * a file of a message the thread shows: a picture the server wrote again may
 * be shown, everything else is a download. An article's file is anyone's who
 * may read the article: public, and published by now.
 *
 * A refusal says which of a closed set of reasons it is (`params.reason`):
 * nothing about another person's request, and nothing the desk keeps.
 */
import { createHmac } from 'node:crypto';
import type { Readable } from 'node:stream';

import { LOCALES } from '@adminium/i18n';
import { auditEntityKeyPart, filesRepo, MAIL_FILE_KIND, publicProofsRepo, SHIPPING_LABEL_FILE_KIND, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import type { DeskAsker, DeskCustomerDoor, DeskFormOutcome } from '../../desk/customer.js';
import type { DeskHelp } from '../../desk/help.js';
import { DESK_RETRY_KEY_MOST } from '../../desk/intake.js';
import { DESK_FILE_COLUMN, DESK_WEB_FILE_MAX_BYTES, DESK_WEB_FILES_MOST, deskFileBinding, deskWebFileTypes } from '../../desk/web-files.js';
import { MAIL_PREVIEW_TYPES } from '../../email/inbound/attachments/store.js';
import { mimesForKeys } from '../../files/sniff.js';
import type { FileStore } from '../../files/store.js';
import { privateFileHeaders } from '../../public-api/private-file.js';
import { type PublicUploads, UPLOAD_REFUSAL_STATUS, type UploadRefusal } from '../../public-uploads/store.js';
import { deskReaderKey } from '../../desk/mail/inbound.js';
import type { DeskTarget } from '../../desk/mail/rows.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import { hasVisitorReach } from '../../public-api/keys.js';
import { rateAddress, type PublicLimit } from '../../public-api/limiter.js';
import { checkProof } from '../../public-api/proof.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';
import { UPLOAD_BODY_SLACK, publicUploadReply } from './uploads.js';

type Ok = { key: ResolvedKey; session: PublicSessionContext | null };

export interface DeskPublicDeps {
  meta: MetaDb;
  door: DeskCustomerDoor;
  help: DeskHelp;
  /** A desk's tables, by its reader key. */
  target(readerKey: string): Promise<DeskTarget | null>;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  gate(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit): Promise<Ok | null>;
  fail(reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>): FastifyReply;
  preflight(request: FastifyRequest, reply: FastifyReply): Promise<null>;
  auditWrite(request: FastifyRequest, ok: Ok, action: string, changes: Record<string, unknown>): Promise<void>;
  /** The proof key (`proofKey(secret)`): a guest's form costs a human check. */
  proofKey: Buffer;
  /** The install and zone the request came through, where a customer surface served it: its counted views are its own. */
  surfaceOf(request: FastifyRequest): { installId: string | null } | undefined;
  /** Whether views are counted now, at all. */
  counting(): Promise<boolean>;
  /** The door a stranger's file comes in by (`public-uploads/store.ts`): without it the desk takes no files. */
  uploads?: Pick<PublicUploads, 'take'> | undefined;
  /** Where stored files are read from: without it no file is downloaded. */
  storage?: Pick<FileStore, 'open'> | undefined;
  /** How a mail's file is served (`MailFiles.servedAs`): null for one no row has made its own. */
  mailFileServed?: ((fileId: string) => Promise<'preview' | 'download' | null>) | undefined;
  now?: (() => number) | undefined;
}

/** A browser-made key a form or a reply is sent again with: long enough that nobody else holds it, and no longer than a message keeps it. */
const retryKey = z.string().regex(new RegExp(`^[A-Za-z0-9_-]{16,${String(DESK_RETRY_KEY_MOST)}}$`));
const requestCode = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const language = z.enum(LOCALES.map((locale) => locale.tag) as [string, ...string[]]);

/** The files a form or a reply sends: the ids `POST /public/desk/files` answered. */
const sentFiles = z.array(z.string().regex(/^[A-Za-z0-9_-]{32}$/)).max(DESK_WEB_FILES_MOST);

export const deskCodeParams = z.object({ code: requestCode }).strict();
export const deskFileParams = z.object({ code: requestCode, id: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/) }).strict();
export const deskHelpFileParams = z.object({ id: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/) }).strict();
export const deskUploadQuery = z.object({ name: z.string().max(1024).optional() }).strict();

export const deskReplyBody = z.object({ body: z.string().trim().min(1).max(20_000), retryKey, files: sentFiles.optional() }).strict();

export const deskFormBody = z
  .object({
    subject: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(20_000),
    name: z.string().trim().max(200).optional(),
    /** A guest's address; a signed-in customer's own is used instead. */
    email: z.string().trim().max(320).optional(),
    topicId: z.string().min(1).max(64).optional(),
    /** The app's own ticket columns the form shows, at most eight. */
    columns: z.record(z.string().max(63), z.union([z.string().max(2_000), z.number(), z.boolean(), z.null()])).optional(),
    language: language.optional(),
    retryKey,
    files: sentFiles.optional(),
  })
  .strict();

export const deskRetryBody = z.object({ retryKey }).strict();

export const deskHelpSearchQuery = z.object({ q: z.string().max(200), language: language.optional() }).strict();
export const deskHelpPopularQuery = z.object({ language: language.optional() }).strict();

const requestLine = z.object({
  code: z.string().nullable(),
  subject: z.string(),
  state: z.string(),
  topicId: z.string().nullable(),
  productId: z.string().nullable(),
  language: z.string().nullable(),
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  solvedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  followsUp: z.string().nullable(),
  reopenUntil: z.string().nullable(),
  canSolve: z.boolean(),
  replyFollowsUp: z.boolean(),
});

export const deskRequestsReply = z.object({ data: z.array(requestLine) });
export const deskRequestReply = z.object({
  data: z.object({
    request: requestLine,
    messages: z.array(
      z.object({
        id: z.string(),
        side: z.enum(['customer', 'agent']),
        author: z.string().nullable(),
        body: z.string(),
        at: z.string().nullable(),
        files: z.array(z.object({ id: z.string(), name: z.string().nullable(), type: z.string().nullable(), size: z.number().nullable(), scanned: z.string().nullable() })),
      }),
    ),
  }),
});
export const deskRepliedReply = z.object({ data: z.object({ code: z.string().nullable(), followsUp: z.string().nullable(), created: z.boolean() }) });
export const deskMovedReply = z.object({ data: z.object({ state: z.string() }) });
export const deskFormReply = z.object({ data: z.object({ code: z.string().nullable(), created: z.boolean(), waitsForConfirm: z.boolean() }) });
export const deskWithdrawnReply = z.object({ data: z.object({ withdrawn: z.boolean() }) });
export const deskAcceptedReply = z.object({ data: z.object({}) });
const articleLine = z.object({ id: z.string(), title: z.string(), summary: z.string().nullable(), slug: z.string().nullable(), language: z.string().nullable() });
export const deskArticlesReply = z.object({ data: z.array(articleLine) });

const errors = { 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply };

/** What a form's refusal tells the page, as its status. */
const FORM_STATUS: Readonly<Record<Extract<DeskFormOutcome, { ok: false }>['reason'], number>> = { off: 403, mail: 503, topic: 400, column: 400, language: 400, address: 400, files: 400 };
const fileErrors = { 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply };

/** A desk this key reaches: its tables, and the entries of the key that read them. */
interface KeyDesk {
  target: DeskTarget & { key: string };
  /** The key reads the ticket table: the requests and the form. */
  tickets: boolean;
  /** The key reads the help centre's articles: the search. */
  articles: boolean;
}

export function registerDeskPublic(app: FastifyInstance, deps: DeskPublicDeps): void {
  const now = deps.now ?? Date.now;
  const proofs = publicProofsRepo(deps.meta);
  const { fail, preflight } = deps;

  /** The tables the key's entries read, by id. */
  function readsOf(key: ResolvedKey, view: SnapshotView): Set<string> {
    const read = new Set<string>();
    for (const resource of key.scope.byRef.values()) {
      try {
        read.add(view.table(resource.table).id);
      } catch {
        // An entry on a table gone from the snapshot reads nothing.
      }
    }
    return read;
  }

  /** The desk the key's entries reach, or null. */
  async function deskOf(key: ResolvedKey): Promise<KeyDesk | null> {
    const view = await deps.viewFor(key.connectionId);
    if (view === null) return null;
    const read = readsOf(key, view);
    for (const table of view.model.tables) {
      const word = table.desk;
      if (word === undefined) continue;
      const tickets = read.has(table.id);
      let articles = false;
      try {
        articles = word.help !== undefined && read.has(view.table(word.help.articles).id);
      } catch {
        articles = false;
      }
      if (!tickets && !articles) continue;
      const readerKey = deskReaderKey(key.connectionId, table.id);
      const target = await deps.target(readerKey);
      if (target !== null) return { target: { ...target, key: readerKey }, tickets, articles };
    }
    return null;
  }

  /** Who asks, by the key's own sign-in: a customer, a ticket's link, or nobody. */
  async function askerOf(ok: Ok, desk: KeyDesk): Promise<DeskAsker | null> {
    const session = ok.session;
    const identity = ok.key.scope.claim;
    if (session === null || identity === null || identity === undefined || session.grant.ref !== identity.ref) return null;
    const resource = ok.key.scope.byRef.get(identity.ref);
    if (resource === undefined) return null;
    const { target } = desk;
    let table;
    try {
      table = target.view.table(resource.table);
    } catch {
      return null;
    }
    if (!table.columns.has(session.grant.column)) return null;
    const rows = (await target.db
      .selectFrom(table.id as never)
      .select('id' as never)
      .where(target.db.dynamic.ref(session.grant.column), '=', session.grant.value as never)
      .limit(2)
      .execute()) as Row[];
    if (rows.length !== 1) return null;
    const id = String(rows[0]!['id']);
    // A ticket's own link: the gate asks on every request that it is still the link the ticket has.
    if (identity.strategy === 'token') return table.id === target.tickets.id && session.kind === 'token' ? { kind: 'link', ticketId: id } : null;
    // A customer who proved the mailbox: never one only found by what they typed.
    let customers: string;
    try {
      customers = target.view.table(target.rule.tables.customers).id;
    } catch {
      return null;
    }
    return table.id === customers && session.level === 'verified' ? { kind: 'customer', customerId: id } : null;
  }

  /** The gate, the desk and who asks; a reply that has answered otherwise. */
  async function open(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit, needs: 'tickets' | 'articles'): Promise<{ ok: Ok; desk: KeyDesk; asker: DeskAsker | null } | null> {
    const ok = await deps.gate(request, reply, limit);
    if (ok === null) return null;
    const desk = await deskOf(ok.key);
    if (desk === null || !desk[needs]) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'There is no support desk here.');
      return null;
    }
    return { ok, desk, asker: needs === 'tickets' ? await askerOf(ok, desk) : null };
  }

  const notTheirs = (reply: FastifyReply) => fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such request.');
  const signIn = (reply: FastifyReply) => fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Sign in to see your requests.');
  const refusedMove = (reply: FastifyReply, reason: 'gone' | 'state' | 'files') =>
    reason === 'gone'
      ? notTheirs(reply)
      : reason === 'files'
        ? fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'A file named is not one sent for this message, or no longer waits for it.', { reason: 'files' })
        : fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'This request cannot be changed that way now.', { reason: 'state' });
  const files = filesRepo(deps.meta);

  /**
   * A stored file, sent as the row that owns it allows: the file must be that
   * row's, of this connection, and in no bin. A mail's goes as its store says;
   * `download` keeps every other file from being drawn by the browser.
   */
  async function sendFile(reply: FastifyReply, ok: Ok, owner: { table: string; label: string }, fileId: string, download: (mime: string) => boolean): Promise<FastifyReply> {
    const none = () => fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such file.');
    if (deps.storage === undefined) return none();
    const file = await files.findById(fileId);
    if (
      file === null ||
      file.kind === SHIPPING_LABEL_FILE_KIND ||
      file.deletedAt !== null ||
      file.entityConnectionId !== ok.key.connectionId ||
      file.attachedAt === null ||
      file.entityTable !== auditEntityKeyPart(owner.table) ||
      file.entityId !== auditEntityKeyPart(owner.label)
    ) {
      return none();
    }
    const mail = file.kind === MAIL_FILE_KIND ? ((await deps.mailFileServed?.(file.id)) ?? null) : undefined;
    if (mail === null) return none();
    let opened;
    try {
      opened = await deps.storage.open(file);
    } catch {
      return none();
    }
    reply.headers({
      ...privateFileHeaders(file, { download: mail === 'download' || (mail === undefined && download(file.mime)) }),
      'content-length': String(opened.sizeBytes),
      ...(ok.session === null ? {} : { 'cache-control': 'no-store' }),
    });
    // The typed reply describes the error shapes only; the bytes leave through the raw send.
    return reply.send(opened.stream as unknown as never);
  }

  /** The pictures the server wrote again: the only files of a stranger a page may show. */
  const shownMimes = new Set(mimesForKeys([...MAIL_PREVIEW_TYPES]));

  /** A guest's human check: a signed-in person, a staff screen and a server key owe none. */
  async function proved(request: FastifyRequest, ok: Ok): Promise<boolean> {
    if (!hasVisitorReach(ok.key.kind) || ok.key.requiresStaff !== null) return true;
    const proof = checkProof(deps.proofKey, request.headers['x-adminium-proof'], { keyId: ok.key.keyId, purpose: 'write', now: now() });
    return proof.ok && (await proofs.spend({ id: proof.spendId, keyId: ok.key.keyId, purpose: 'write', expiresAt: proof.expiresAt }));
  }

  for (const path of [
    '/public/desk/requests',
    '/public/desk/requests/:code',
    '/public/desk/requests/:code/reply',
    '/public/desk/requests/:code/solve',
    '/public/desk/requests/:code/reopen',
    '/public/desk/requests/confirm-again',
    '/public/desk/requests/withdraw',
    '/public/desk/requests/:code/files/:id',
    '/public/desk/help/search',
    '/public/desk/help/popular',
    '/public/desk/help/files/:id',
  ]) {
    app.options(path, { schema: { hide: true } }, preflight);
  }

  app.get('/public/desk/requests', { config: { rateLimitBucket: 'public' }, schema: { response: { 200: deskRequestsReply, ...errors } } }, async (request, reply) => {
    const opened = await open(request, reply, 'public-read', 'tickets');
    if (opened === null) return reply;
    if (opened.asker === null) return signIn(reply);
    const lines = await deps.door.requests(opened.desk.target, opened.asker);
    return reply.send({ data: lines.map(({ id: _id, ...line }) => line) });
  });

  app.get<{ Params: z.infer<typeof deskCodeParams> }>(
    '/public/desk/requests/:code',
    { config: { rateLimitBucket: 'public' }, schema: { params: deskCodeParams, response: { 200: deskRequestReply, ...errors } } },
    async (request, reply) => {
      const opened = await open(request, reply, 'public-read', 'tickets');
      if (opened === null) return reply;
      if (opened.asker === null) return signIn(reply);
      const thread = await deps.door.request(opened.desk.target, opened.asker, request.params.code);
      if (thread === null) return notTheirs(reply);
      const { id: _id, ...line } = thread.request;
      return reply.send({
        data: { request: line, messages: thread.messages.map((message) => ({ ...message, files: message.files.map(({ id, name, type, size, scanned }) => ({ id, name, type, size, scanned })) })) },
      });
    },
  );

  app.post<{ Params: z.infer<typeof deskCodeParams>; Body: z.infer<typeof deskReplyBody> }>(
    '/public/desk/requests/:code/reply',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: deskCodeParams, body: deskReplyBody, response: { 200: deskRepliedReply, ...errors } } },
    async (request, reply) => {
      const opened = await open(request, reply, 'public-write', 'tickets');
      if (opened === null) return reply;
      if (opened.asker === null) return signIn(reply);
      const outcome = await deps.door.reply(opened.desk.target, opened.asker, request.params.code, request.body);
      if (!outcome.ok) return refusedMove(reply, outcome.reason);
      await deps.auditWrite(request, opened.ok, 'public.desk.reply', { followsUp: outcome.value.followsUp !== null, files: request.body.files?.length ?? 0 });
      return reply.send({ data: outcome.value });
    },
  );

  for (const verb of ['solve', 'reopen'] as const) {
    app.post<{ Params: z.infer<typeof deskCodeParams> }>(
      `/public/desk/requests/:code/${verb}`,
      { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: deskCodeParams, response: { 200: deskMovedReply, ...errors } } },
      async (request, reply) => {
        const opened = await open(request, reply, 'public-write', 'tickets');
        if (opened === null) return reply;
        if (opened.asker === null) return signIn(reply);
        const outcome = await deps.door[verb](opened.desk.target, opened.asker, request.params.code);
        if (!outcome.ok) return refusedMove(reply, outcome.reason);
        await deps.auditWrite(request, opened.ok, `public.desk.${verb}`, { state: outcome.value.state });
        return reply.send({ data: outcome.value });
      },
    );
  }

  app.post<{ Body: z.infer<typeof deskFormBody> }>(
    '/public/desk/requests',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: deskFormBody, response: { 200: deskFormReply, ...errors } } },
    async (request, reply) => {
      const opened = await open(request, reply, 'public-write', 'tickets');
      if (opened === null) return reply;
      const customerId = opened.asker?.kind === 'customer' ? opened.asker.customerId : null;
      // A guest proves a person sent it, before anything is read or written.
      if (customerId === null && !(await proved(request, opened.ok))) return fail(reply, 403, 'PUBLIC_PROOF_REQUIRED', 'Prove this is a person first.');
      const body = request.body;
      const outcome = await deps.door.form(
        opened.desk.target,
        {
          subject: body.subject,
          body: body.body,
          name: body.name ?? null,
          email: customerId === null ? (body.email ?? null) : null,
          topicId: body.topicId ?? null,
          columns: body.columns ?? {},
          language: body.language ?? null,
          retryKey: body.retryKey,
          files: body.files ?? [],
        },
        { customerId, keyId: opened.ok.key.keyId },
      );
      if (!outcome.ok) return fail(reply, FORM_STATUS[outcome.reason], outcome.reason === 'off' ? 'PUBLIC_SWITCHED_OFF' : 'PUBLIC_WRITE_REFUSED', 'This request could not be sent.', { reason: outcome.reason });
      await deps.auditWrite(request, opened.ok, 'public.desk.form', { guest: customerId === null, created: outcome.created, files: body.files?.length ?? 0 });
      return reply.send({ data: { code: outcome.waitsForConfirm ? null : outcome.code, created: outcome.created, waitsForConfirm: outcome.waitsForConfirm } });
    },
  );

  app.post<{ Body: z.infer<typeof deskRetryBody> }>(
    '/public/desk/requests/confirm-again',
    {
      config: { rateLimitBucket: 'public', audit: auditExempt('a guest asking for their confirm mail again: the mail is logged by the outbox, and nothing of the request changes') },
      schema: { body: deskRetryBody, response: { 202: deskAcceptedReply, ...errors } },
    },
    async (request, reply) => {
      // Its own rung, as every "email me again" is: a mailbox is never flooded.
      const opened = await open(request, reply, 'public-link', 'tickets');
      if (opened === null) return reply;
      // Whatever the key names, or nothing: the same answer, and only to the address on the request.
      await deps.door.confirmAgain(opened.desk.target, request.body.retryKey, opened.ok.key.keyId).catch((error: unknown) => request.log.warn({ err: error }, 'a confirm mail could not be sent again'));
      return reply.code(202).send({ data: {} });
    },
  );

  app.post<{ Body: z.infer<typeof deskRetryBody> }>(
    '/public/desk/requests/withdraw',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: deskRetryBody, response: { 200: deskWithdrawnReply, ...errors } } },
    async (request, reply) => {
      const opened = await open(request, reply, 'public-link', 'tickets');
      if (opened === null) return reply;
      const withdrawn = await deps.door.withdraw(opened.desk.target, request.body.retryKey);
      if (withdrawn) await deps.auditWrite(request, opened.ok, 'public.desk.withdraw', {});
      return reply.send({ data: { withdrawn } });
    },
  );

  app.get<{ Params: z.infer<typeof deskFileParams> }>(
    '/public/desk/requests/:code/files/:id',
    { config: { rateLimitBucket: 'public' }, schema: { params: deskFileParams, response: fileErrors } },
    async (request, reply) => {
      const opened = await open(request, reply, 'public-read', 'tickets');
      if (opened === null) return reply;
      if (opened.asker === null) return signIn(reply);
      const { target } = opened.desk;
      const found = await deps.door.file(target, opened.asker, request.params.code, request.params.id);
      if (found === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such file.');
      // A customer's file is a stranger's to the browser: shown only as a picture the server wrote again (one a scanner could not answer for never is).
      return sendFile(reply, opened.ok, { table: target.view.table(target.rule.tables.files).id, label: found.rowId }, found.fileId, (mime) => !shownMimes.has(mime));
    },
  );

  app.get<{ Params: z.infer<typeof deskHelpFileParams> }>(
    '/public/desk/help/files/:id',
    { config: { rateLimitBucket: 'public' }, schema: { params: deskHelpFileParams, response: fileErrors } },
    async (request, reply) => {
      const opened = await open(request, reply, 'public-read', 'articles');
      if (opened === null) return reply;
      const { target } = opened.desk;
      const found = await deps.help.file(target, { reads: readsOf(opened.ok.key, target.view), id: request.params.id });
      if (found === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such file.');
      // The owner's own file for anyone to read: opened as any upload of theirs is (a PDF inline only when asked).
      return sendFile(reply, opened.ok, { table: found.table.id, label: found.label }, found.fileId, () => false);
    },
  );

  /* A customer's file, one a request, for the next form or reply to name. */
  const uploads = deps.uploads;
  if (uploads !== undefined) {
    void app.register(async (door) => {
      // The body is the file: every type is handed over as the stream it is, inside this plugin only.
      door.removeAllContentTypeParsers();
      door.addContentTypeParser('*', (_request, payload, done) => done(null, payload));
      door.options('/public/desk/files', { schema: { hide: true } }, preflight);
      door.post<{ Querystring: z.infer<typeof deskUploadQuery> }>(
        '/public/desk/files',
        {
          bodyLimit: DESK_WEB_FILE_MAX_BYTES + UPLOAD_BODY_SLACK,
          config: { rateLimitBucket: 'public', audit: auditExempt('a customer sending a file for their next message: the upload row is the record, and the message that names it is audited') },
          schema: {
            querystring: deskUploadQuery,
            response: { 200: publicUploadReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 413: publicErrorReply, 415: publicErrorReply, 422: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply, 507: publicErrorReply },
          },
        },
        async (request, reply) => {
          const refused = (reason: UploadRefusal) => fail(reply, UPLOAD_REFUSAL_STATUS[reason], 'PUBLIC_UPLOAD_REFUSED', 'That file was not taken.', { reason });
          const opened = await open(request, reply, 'public-write', 'tickets');
          if (opened === null) return reply;
          const { target } = opened.desk;
          // The human check, before a byte is read: one proof per file, spent once. A customer or a request's link owes none.
          if (opened.asker === null && hasVisitorReach(opened.ok.key.kind) && opened.ok.key.requiresStaff === null) {
            const proof = checkProof(deps.proofKey, request.headers['x-adminium-proof'], { keyId: opened.ok.key.keyId, purpose: 'upload', now: now() });
            if (!proof.ok || !(await proofs.spend({ id: proof.spendId, keyId: opened.ok.key.keyId, purpose: 'upload', expiresAt: proof.expiresAt }))) return fail(reply, 403, 'PUBLIC_PROOF_REQUIRED', 'Prove this is a person first.');
          }
          const filesTable = target.view.table(target.rule.tables.files);
          const rule = filesTable.columns.get(DESK_FILE_COLUMN)?.file;
          const maxBytes = Math.min(DESK_WEB_FILE_MAX_BYTES, rule?.maxBytes ?? DESK_WEB_FILE_MAX_BYTES);
          // A body that says it is longer is refused before it is read; one that is not is cut off past the cap.
          const declared = Number(request.headers['content-length']);
          if (Number.isFinite(declared) && declared > maxBytes + UPLOAD_BODY_SLACK) {
            reply.header('connection', 'close');
            return refused('too-big');
          }
          const taken = await uploads.take({
            source: request.body as Readable,
            name: request.query.name ?? 'file',
            binding: deskFileBinding(target.connectionId, filesTable.id),
            ip: request.ip,
            kinds: [],
            types: deskWebFileTypes(rule?.accept),
            maxBytes,
          });
          if (!taken.ok) return refused(taken.code);
          return reply.send({ data: taken.upload });
        },
      );
    });
  }

  app.get<{ Querystring: z.infer<typeof deskHelpSearchQuery> }>(
    '/public/desk/help/search',
    { config: { rateLimitBucket: 'public' }, schema: { querystring: deskHelpSearchQuery, response: { 200: deskArticlesReply, ...errors } } },
    async (request, reply) => {
      const opened = await open(request, reply, 'public-read', 'articles');
      if (opened === null) return reply;
      // The visitor as a keyed digest of their network, never their address: their same search is a miss once a day.
      const who = createHmac('sha256', deps.proofKey).update(`desk-help\n${rateAddress(request.ip)}`).digest('hex');
      const found = await deps.help.search(opened.desk.target, { query: request.query.q, language: request.query.language ?? null, who });
      return reply.send({ data: found });
    },
  );

  app.get<{ Querystring: z.infer<typeof deskHelpPopularQuery> }>(
    '/public/desk/help/popular',
    { config: { rateLimitBucket: 'public' }, schema: { querystring: deskHelpPopularQuery, response: { 200: deskArticlesReply, ...errors } } },
    async (request, reply) => {
      const opened = await open(request, reply, 'public-read', 'articles');
      if (opened === null) return reply;
      const installId = deps.surfaceOf(request)?.installId ?? null;
      const found = await deps.help.popular(opened.desk.target, { installId, counting: await deps.counting(), language: request.query.language ?? null, zone: opened.ok.key.scope.timezone });
      return reply.send({ data: found });
    },
  );
}
