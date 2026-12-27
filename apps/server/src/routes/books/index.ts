// SPDX-License-Identifier: MIT
/**
 * The books' desk (`books/desk.ts`): what goes to the business's bookkeeping
 * service, and every word a person has to say before and after.
 *
 *   books.read     everything that is shown. An invoice's entry holds its
 *                  customer's name and amounts, whatever tables the role reads.
 *   books.manage   matching, switching, sending, leaving out, going on
 *
 * Without `books.read` these routes are not there (404). A person acts here,
 * never an API key, and every act is in the audit log with their name. The
 * account itself is connected at `/add-ons/:key/connect/…`.
 *
 * No answer holds a sign-in, a mark of ours, or a word of the service's own
 * about a failure.
 */
import { ACCOUNTING_FILE_CUSTOMER_FIELDS } from '@adminium/add-on-contracts';
import { BOOKS_GEARS, OUTSIDE_PERSON_HOLDS, OUTSIDE_SEND_STATES, type BooksFile, type OutsideHold, type OutsideSend } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { BOOKS_LISTS, BooksRefused, type BooksPerson } from '../../books/desk.js';
import { BOOKS_WHYS, BOOKS_WORD, type ProvedRow } from '../../books/sources.js';
import type { BooksWords } from '../../books/words.js';
import type { Books } from '../../books/wiring.js';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { PERMISSIONS } from '../../rbac/permissions.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const word = z.string().regex(BOOKS_WORD);
const outsideId = z.string().min(1).max(191);
const customerField = z.enum(ACCOUNTING_FILE_CUSTOMER_FIELDS);
const reason = z.string().trim().min(1).max(500);
const byId = z.object({ id: z.string().min(1).max(36) });
const ok = z.object({ ok: z.literal(true) });
const words = z.object({ key: z.string(), app: z.string().nullable() });
const about = z.object({ number: z.string(), day: z.string(), currency: z.string(), total: z.number(), tax: z.number().nullable() });

const stateReply = z.object({
  /** This server's public address and its machine's name: they tell it from a copy of itself. */
  server: z.object({ address: z.string().nullable(), name: z.string() }),
  accounts: z.array(z.object({ id: z.string(), key: z.string(), name: z.string(), address: z.string().nullable(), signedIn: z.boolean() })),
  /** The installed add-ons that can reach a bookkeeping service. */
  addOns: z.array(z.string()),
  /** Add-ons that write a file for an adviser, and whose books their settings name. */
  files: z.array(z.object({ key: z.string(), name: z.string(), company: z.object({ id: z.string(), name: z.string() }).nullable(), problems: z.array(z.object({ setting: z.string(), code: z.string() })), /** What of a customer its format needs. */ customer: z.array(customerField) })),
  company: z
    .object({
      id: z.string(),
      name: z.string(),
      open: z.boolean(),
      accountId: z.string().nullable(),
      byFile: z.boolean(),
      /** What of a customer the owner agreed to put into its files. */
      customer: z.array(customerField),
      startDay: z.string(),
      hold: z.string().nullable(),
      holdSince: z.number().nullable(),
      /** The number of the document in the books that is the reason. */
      holdAbout: z.string().nullable(),
      holdWaits: z.boolean(),
      trouble: z.string().nullable(),
      troubleSince: z.number().nullable(),
      last: z.object({ kind: z.string(), number: z.string(), day: z.string(), sentAt: z.number().nullable() }).nullable(),
      lookedAt: z.number().nullable(),
      counts: z.object({ waiting: z.number(), 'needs-you': z.number(), 'on-its-way': z.number(), sent: z.number(), changed: z.number(), 'left-out': z.number() }),
      rules: z.array(z.object({ rule: z.string(), words, gear: z.enum(BOOKS_GEARS), sinceDay: z.string().nullable(), waits: z.array(z.string()) })),
      questions: z.array(
        z.object({ question: z.string(), words, options: z.array(z.string()), about: z.string().nullable(), answer: z.string().nullable(), needed: z.string().nullable(), saidBy: z.string().nullable(), saidAt: z.number().nullable() }),
      ),
    })
    .nullable(),
});

const entryOut = z.object({
  id: z.string(),
  kind: z.string(),
  number: z.string(),
  day: z.string(),
  asDay: z.string().nullable(),
  currency: z.string(),
  /** Whole minor units. */
  total: z.number(),
  tax: z.number().nullable(),
  state: z.enum(OUTSIDE_SEND_STATES),
  code: z.string().nullable(),
  part: z.string().nullable(),
  ref: z.string().nullable(),
  /** There is a document in the books for it. */
  there: z.boolean(),
  /** A create was asked for, and nobody knows yet whether it arrived. */
  unknown: z.boolean(),
  how: z.enum(['put', 'found', 'hand', 'file']).nullable(),
  sentAt: z.number().nullable(),
  drift: z.string().nullable(),
  reason: z.string().nullable(),
  updatedAt: z.number(),
  /** Why it is not in the books, and what comes next, in the reader's language. Null: it is there. */
  say: z.string().nullable(),
});
const outOf = (send: OutsideSend, words: BooksWords): z.infer<typeof entryOut> => ({
  id: send.id,
  kind: send.kind,
  number: send.number,
  day: send.day,
  asDay: send.asDay,
  currency: send.currency,
  total: send.total,
  tax: send.tax,
  state: send.state,
  code: send.code,
  part: send.part,
  ref: send.ref,
  there: send.remoteId !== null,
  unknown: send.putAt !== null,
  how: send.how,
  sentAt: send.sentAt,
  drift: send.drift,
  reason: send.reason,
  updatedAt: send.updatedAt,
  say: words.entry(send),
});

const row = z.object({ connectionId: z.string().min(1).max(36), tableName: z.string().min(1).max(191), rowKey: z.string().min(1).max(191) });
const document = z.object({
  number: z.string(),
  day: z.string(),
  due: z.string().nullable(),
  currency: z.string(),
  decimals: z.number(),
  party: z.string().nullable(),
  lines: z.array(z.object({ text: z.string(), account: z.string(), taxCode: z.string().nullable(), net: z.number(), tax: z.number() })),
  money: z.array(z.object({ account: z.string(), amount: z.number() })),
  net: z.number(),
  tax: z.number(),
  total: z.number(),
});
const entryReply = z.object({
  entry: entryOut,
  approvedBy: z.string().nullable(),
  settledBy: z.string().nullable(),
  rows: z.array(row.extend({ aspect: z.string() })),
  /** What would go right now. Null: nothing can be decided about it any more. */
  now: z
    .discriminatedUnion('ok', [
      z.object({ ok: z.literal(true), seen: z.string(), about, document: document.nullable(), never: z.string().nullable(), lookOnly: z.boolean() }),
      z.object({ ok: z.literal(false), why: z.enum(['stuck', 'gone', 'off', 'later']), seen: z.string().nullable(), about: about.nullable(), code: z.string().nullable(), part: z.string().nullable(), ref: z.string().nullable(), rows: z.array(row.extend({ label: z.string() })), /** The same in words: what is wrong, with which order, and what to do. */ say: z.string().nullable() }),
    ])
    .nullable(),
});

const listQuery = z.object({
  list: z.enum(BOOKS_LISTS),
  /** The last entry of the page before: `<day>_<id>`. */
  after: z.string().regex(/^\d{4}-\d{2}-\d{2}_[A-Za-z0-9_-]{1,36}$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});


const fileOut = z.object({ id: z.string(), name: z.string(), from: z.string(), to: z.string(), kinds: z.array(z.string()), part: z.number(), lines: z.number(), madeAt: z.number(), handedAt: z.number().nullable() });
const fileOutOf = (file: BooksFile): z.infer<typeof fileOut> => ({ id: file.id, name: file.name, from: file.fromDay, to: file.toDay, kinds: file.kinds.split(','), part: file.part, lines: file.lineCount, madeAt: file.madeAt, handedAt: file.handedAt });

/** An order by its number, never by a person's name. The figures are sales by line, and money by `m.` and its way. */
const provedRow = z.object({ connectionId: z.string(), tableName: z.string(), rowKey: z.string(), label: z.string(), currency: z.string(), figures: z.record(z.string(), z.union([z.number(), z.array(z.number())])), why: z.enum(BOOKS_WHYS), entry: z.string().nullable(), /** Why, in words. */ say: z.string() });
const proofOut = z.object({ place: z.string(), app: z.string(), of: z.enum(['days', 'invoices']), currency: z.string().nullable(), orders: z.number(), equal: z.boolean(), differ: z.array(provedRow), waiting: z.array(provedRow), apart: z.array(provedRow), open: z.array(provedRow), tried: z.array(provedRow) });

export function booksRoutes({ desk, demo, attachDemo, wordsFor }: Pick<Books, 'desk' | 'demo' | 'attachDemo' | 'wordsFor'>): FastifyPluginAsyncZod {
  const wordsOf = (request: FastifyRequest) => wordsFor(request.user?.id ?? null);
  /** A refusal in the person's own words, with its code and what it is about beside them. */
  const asRefusal =
    (request: FastifyRequest) =>
    async (error: unknown): Promise<never> => {
      if (!(error instanceof BooksRefused)) throw error;
      const details = { reason: error.reason, ...error.detail };
      const said = (await wordsOf(request)).refused(error.reason, error.detail);
      if (error.how === 'missing') throw new NotFoundError(said, details);
      if (error.how === 'now') throw new ConflictError(said, 'CONFLICT', details);
      throw new ValidationFailedError(said, details);
    };

  /** A person who may see the books. Nobody else learns that there are any. */
  async function reader(request: FastifyRequest): Promise<void> {
    if (request.apiKeyPrincipal != null) throw new ForbiddenError('The books are for a signed-in person, never for an API key.', 'FORBIDDEN', { reason: 'api-key' });
    if (request.user?.id === undefined) throw new UnauthorizedError();
    if (!(await request.can(PERMISSIONS.booksRead))) throw new NotFoundError();
  }
  async function manager(request: FastifyRequest): Promise<BooksPerson> {
    await reader(request);
    if (!(await request.can(PERMISSIONS.booksManage))) throw new ForbiddenError('Your role may look at the books, and not change what goes there.');
    const { id, name, email } = request.user!;
    return { id, name: name || email };
  }

  return async (app) => {
    const write = { audit: audited('rbac') } as const;
    const record = (request: FastifyRequest, action: string, after: Record<string, unknown>) => app.rbac.audit(request, { category: 'add-on', action: `books.${action}`, changes: { after } });
    const entryOf = (send: OutsideSend) => ({ entry: send.id, kind: send.kind, number: send.number });

    app.get('/books', { preHandler: app.requireAuth, schema: { response: { 200: stateReply } } }, async (request) => {
      await reader(request);
      return desk.state();
    });

    // ─── The company ────────────────────────────────────────────────────────

    app.get('/books/accounts/:id/companies', { preHandler: app.requireAuth, schema: { params: byId, response: { 200: z.object({ companies: z.array(z.object({ id: z.string(), name: z.string(), country: z.string().nullable(), currency: z.string().nullable() })) }) } } }, async (request) => {
      await manager(request);
      return { companies: [...(await desk.companies(request.params.id).catch(asRefusal(request)))] };
    });

    app.post(
      '/books/company',
      { preHandler: app.requireAuth, config: write, schema: { body: z.union([z.object({ accountId: byId.shape.id, company: outsideId, name: z.string().min(1).max(256), startDay: day }).strict(), z.object({ addOn: z.string().min(1).max(64), company: outsideId, startDay: day, /** The list the person was shown. */ customer: z.array(customerField).max(5).default([]) }).strict()]), response: { 200: z.object({ id: z.string(), startDay: z.string() }) } } },
      async (request) => {
        const by = await manager(request);
        const channel = await ('addOn' in request.body ? desk.pinFile(request.body, by) : desk.pin(request.body, by)).catch(asRefusal(request));
        await record(request, 'company-opened', { company: channel.remoteName, startDay: channel.startDay });
        return { id: channel.id, startDay: channel.startDay };
      },
    );

    app.post('/books/company/:id/close', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ anyway: z.boolean().optional() }).strict().nullish(), response: { 200: ok } } }, async (request) => {
      await manager(request);
      await desk.close(request.params.id, request.body?.anyway === true).catch(asRefusal(request));
      await record(request, 'company-closed', { company: request.params.id });
      return { ok: true as const };
    });

    app.put('/books/company/:id/start-day', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ startDay: day }).strict(), response: { 200: ok } } }, async (request) => {
      await manager(request);
      await desk.startOn(request.params.id, request.body.startDay).catch(asRefusal(request));
      await record(request, 'start-day-set', { company: request.params.id, startDay: request.body.startDay });
      return { ok: true as const };
    });

    app.post('/books/company/:id/pause', { preHandler: app.requireAuth, config: write, schema: { params: byId, response: { 200: ok } } }, async (request) => {
      await manager(request);
      await desk.pause(request.params.id).catch(asRefusal(request));
      await record(request, 'paused', { company: request.params.id });
      return { ok: true as const };
    });

    app.post('/books/company/:id/go-on', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ hold: z.enum(OUTSIDE_PERSON_HOLDS) }).strict(), response: { 200: ok } } }, async (request) => {
      await manager(request);
      await desk.release(request.params.id, request.body.hold as OutsideHold).catch(asRefusal(request));
      await record(request, 'went-on', { company: request.params.id, hold: request.body.hold });
      return { ok: true as const };
    });

    // ─── What the owner says ────────────────────────────────────────────────

    app.get(
      '/books/company/:id/lists',
      {
        preHandler: app.requireAuth,
        schema: {
          params: byId,
          response: {
            200: z.object({
              accounts: z.array(z.object({ id: z.string(), code: z.string().nullable(), name: z.string(), use: z.string(), active: z.boolean() })),
              taxCodes: z.array(z.object({ id: z.string(), name: z.string(), rateBp: z.number().nullable(), active: z.boolean() })),
            }),
          },
        },
      },
      async (request) => {
        await manager(request);
        const { accounts, taxCodes } = await desk.lists(request.params.id).catch(asRefusal(request));
        return { accounts: [...accounts], taxCodes: [...taxCodes] };
      },
    );

    app.get(
      '/books/company/:id/lines',
      { preHandler: app.requireAuth, schema: { params: byId, response: { 200: z.object({ lines: z.array(z.object({ line: z.string(), group: z.string(), taxed: z.boolean(), rateBp: z.number().nullable(), words, account: z.string().nullable(), taxCode: z.string().nullable() })) }) } } },
      async (request) => {
        await reader(request);
        return { lines: await desk.lines(request.params.id).catch(asRefusal(request)) };
      },
    );

    app.put(
      '/books/company/:id/lines',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ lines: z.array(z.object({ line: word, account: outsideId.nullable(), taxCode: outsideId.nullable() }).strict()).min(1).max(200) }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        await desk.match(request.params.id, request.body.lines, by).catch(asRefusal(request));
        await record(request, 'matched', { company: request.params.id, lines: request.body.lines });
        return { ok: true as const };
      },
    );

    app.put(
      '/books/company/:id/switches/:rule',
      { preHandler: app.requireAuth, config: write, schema: { params: byId.extend({ rule: word }), body: z.object({ gear: z.enum(BOOKS_GEARS), sinceDay: day.optional() }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        const { id, rule } = request.params;
        await desk.turn(id, { rule, ...request.body }, by).catch(asRefusal(request));
        await record(request, 'switched', { company: id, rule, ...request.body });
        return { ok: true as const };
      },
    );

    app.put(
      '/books/company/:id/answers/:question',
      { preHandler: app.requireAuth, config: write, schema: { params: byId.extend({ question: word }), body: z.object({ answer: word, about: z.string().max(191).nullable() }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        const { id, question } = request.params;
        await desk.answer(id, { question, ...request.body }, by).catch(asRefusal(request));
        await record(request, 'answered', { company: id, question, ...request.body });
        return { ok: true as const };
      },
    );

    // ─── What goes ──────────────────────────────────────────────────────────

    app.get(
      '/books/company/:id/entries',
      { preHandler: app.requireAuth, schema: { params: byId, querystring: listQuery, response: { 200: z.object({ entries: z.array(entryOut), after: z.string().nullable() }) } } },
      async (request) => {
        await reader(request);
        const { list, after, limit } = request.query;
        const found = await desk.list(request.params.id, { list, after: after === undefined ? null : { day: after.slice(0, 10), id: after.slice(11) }, limit }).catch(asRefusal(request));
        const words = await wordsOf(request);
        const last = found.at(-1);
        return { entries: found.map((one) => outOf(one, words)), after: last === undefined || found.length < limit ? null : `${last.day}_${last.id}` };
      },
    );

    app.get(
      '/books/company/:id/proof',
      { preHandler: app.requireAuth, schema: { params: byId, querystring: z.object({ from: day, to: day }), response: { 200: z.object({ apps: z.array(proofOut) }) } } },
      async (request) => {
        await reader(request);
        const words = await wordsOf(request);
        const said = (rows: readonly ProvedRow[]) => rows.map((one) => ({ ...one, say: words.why(one.why) }));
        return { apps: (await desk.proof(request.params.id, request.query).catch(asRefusal(request))).map((one) => ({ ...one, differ: said(one.differ), waiting: said(one.waiting), apart: said(one.apart), open: said(one.open), tried: said(one.tried) })) };
      },
    );

    // ─── Files, for books that are read in by hand ──────────────────────────

    app.get('/books/company/:id/files', { preHandler: app.requireAuth, schema: { params: byId, response: { 200: z.object({ files: z.array(fileOut) }) } } }, async (request) => {
      await reader(request);
      return { files: (await desk.files(request.params.id).catch(asRefusal(request))).map(fileOutOf) };
    });

    app.post(
      '/books/company/:id/files',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/), anyway: z.boolean().optional() }).strict(), response: { 200: z.object({ files: z.array(z.string()), left: z.number() }) } } },
      async (request) => {
        const by = await manager(request);
        const { month, anyway } = request.body;
        const made = await desk.makeFiles(request.params.id, month, anyway === true, by).catch(asRefusal(request));
        await record(request, 'files-made', { company: request.params.id, month, ...made });
        return made;
      },
    );

    app.get('/books/files/:id', { preHandler: app.requireAuth, schema: { params: byId } }, async (request, reply) => {
      await reader(request);
      const file = await desk.file(request.params.id).catch(asRefusal(request));
      return reply.header('content-type', 'application/octet-stream').header('content-disposition', `attachment; filename="${file.name}"`).header('x-content-type-options', 'nosniff').header('cache-control', 'no-store').send(file.bytes);
    });

    app.post('/books/files/:id/handed', { preHandler: app.requireAuth, config: write, schema: { params: byId, response: { 200: ok } } }, async (request) => {
      const by = await manager(request);
      const file = await desk.handed(request.params.id, by).catch(asRefusal(request));
      await record(request, 'file-handed', { file: file.id, name: file.name });
      return { ok: true as const };
    });

    app.get('/books/entries/:id', { preHandler: app.requireAuth, schema: { params: byId, querystring: z.object({ asDay: day.optional() }), response: { 200: entryReply } } }, async (request) => {
      await reader(request);
      const { send, parts, approvedBy, settledBy, now } = await desk.entry(request.params.id, request.query.asDay).catch(asRefusal(request));
      const rows = parts.map(({ connectionId, tableName, rowKey, aspect }) => ({ connectionId, tableName, rowKey, aspect }));
      const words = await wordsOf(request);
      const entry = { entry: outOf(send, words), approvedBy, settledBy, rows };
      if (now === null) return { ...entry, now };
      if (now.ok) {
        const doc = now.document;
        return { ...entry, now: { ok: true as const, seen: now.seen ?? '', about: now.about, never: now.never, lookOnly: now.lookOnly, document: doc === null ? null : { ...doc, party: doc.party?.name ?? null, lines: [...doc.lines], money: [...doc.money] } } };
      }
      return { ...entry, now: now.why === 'stuck' ? { ...now, rows: [...now.rows], say: words.stuck(now, now.about.number, now.rows) } : { ...now, about: null, code: null, part: null, ref: null, rows: [], say: null } };
    });

    app.post(
      '/books/entries/:id/send',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ /** What the person was shown. */ seen: z.string().regex(/^[0-9a-f]{64}$/), asDay: day.nullable().optional() }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        const send = await desk.send(request.params.id, request.body.seen, by, request.body.asDay).catch(asRefusal(request));
        await record(request, 'approved', { ...entryOf(send), ...(request.body.asDay == null ? {} : { asDay: request.body.asDay }) });
        return { ok: true as const };
      },
    );

    app.post('/books/entries/:id/leave-out', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ reason }).strict(), response: { 200: ok } } }, async (request) => {
      const by = await manager(request);
      const send = await desk.leaveOut(request.params.id, request.body.reason, by).catch(asRefusal(request));
      await record(request, 'left-out', { ...entryOf(send), reason: request.body.reason });
      return { ok: true as const };
    });

    app.post(
      '/books/entries/:id/without',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ rows: z.array(row.strict()).min(1).max(100), reason }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        const send = await desk.without(request.params.id, request.body.rows, request.body.reason, by).catch(asRefusal(request));
        await record(request, 'rows-taken-out', { ...entryOf(send), ...request.body });
        return { ok: true as const };
      },
    );

    for (const [path, verb, action] of [
      ['put-back', 'putBack', 'put-back'],
      ['real-sale', 'realSale', 'said-to-be-a-real-sale'],
      ['same', 'same', 'said-to-be-the-same'],
      ['look-again', 'lookAgain', 'looked-for-again'],
    ] as const) {
      app.post(`/books/entries/:id/${path}`, { preHandler: app.requireAuth, config: write, schema: { params: byId, response: { 200: ok } } }, async (request) => {
        const by = await manager(request);
        const send = await desk[verb](request.params.id, by).catch(asRefusal(request));
        await record(request, action, entryOf(send));
        return { ok: true as const };
      });
    }

    /*
     * THE DEMO BOOKS, only on a server that says it is a developer's or a test's.
     * Anywhere else this route does not exist. The same right as a real sign-in.
     */
    if (demo !== null) {
      app.post(
        '/books/demo',
        { preHandler: app.requireAuth, config: write, schema: { hide: true, body: z.object({ install: byId.shape.id, company: outsideId, name: z.string().min(1).max(256) }).strict(), response: { 200: z.object({ accountId: z.string() }) } } },
        async (request) => {
          await manager(request);
          if (!(await request.can(PERMISSIONS.manifestsManage))) throw new ForbiddenError();
          const { install, company, name } = request.body;
          const account = await attachDemo(install, { id: company, name });
          if (account === null) throw new NotFoundError();
          await record(request, 'demo-attached', { install, company });
          return { accountId: account.id };
        },
      );
    }
  };
}
