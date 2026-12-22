// SPDX-License-Identifier: MIT
/**
 * THE DESK'S BOOKING DOOR (`table.book`): staff book a place for somebody by
 * what that person holds, through the same judge and the same save as the
 * person's own door.
 *
 *   GET  /data/:connectionId/:table/book?session=&person=|email=   what they hold for this class
 *   POST /data/:connectionId/:table/book                           book it
 *   POST /data/:connectionId/:table/book/cancel                    give it up, excuse it, or call it off
 *   POST /data/:connectionId/:table/book/spot                      another spot
 *   GET  /data/:connectionId/:table/book/list?session=             who waits, in line, and what each would be booked by
 *   POST /data/:connectionId/:table/book/wait, …/book/leave        put somebody on the list, or take them off
 *
 * The right is the table's CREATE, for each of them: a role that only marks who
 * came (an instructor's update) neither books, cancels, excuses nor moves
 * anybody here. The class must be one the caller reaches.
 *
 * WHO is one the caller reaches, or named by their exact address: a key out of
 * reach is refused, or a loop over keys would list the studio's people.
 *
 * What differs from a page: every place, not only those booked online; no
 * waiting for booking to open; until the class is over, somebody walking in
 * being let in as they are booked; and `override`, each with a reason kept on
 * the booking. Whose holding pays is no different: staff spend nobody's pack
 * for somebody else.
 */
import { BOOK_OVERRIDES, BOOK_WAYS, type BookOverride } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import { cancelPlace } from '../../book/cancel.js';
import { bookAt, type BookAt } from '../../book/at.js';
import { marksOf, minorOf, wayOf } from '../../book/facts.js';
import { blockOf } from '../../book/calendar.js';
import { bookHome, childrenOf, guardiansOf, isGuardian, knowsOf, type BookHome } from '../../book/home.js';
import { bookPlace, BookRefused, doorContext, lookAt, targetOf } from '../../book/place.js';
import { lineOf } from '../../book/line.js';
import { joinList, leaveList, lineFor, WaitRefused } from '../../book/list.js';
import { namesOf, sheetOf } from '../../book/sheet.js';
import { tellBooked } from '../../book/tell.js';
import type { SourceDatabase } from '../../connections/manager.js';
import { placesLock } from '../../crud/capacity/judge.js';
import { isUniqueViolation } from '../../crud/decided-columns.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { requestWriteContext, type RecordWriteService, type WriteTarget } from '../../crud/write-service.js';
import { AppError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { normaliseAddress, plausibleAddress } from '../../public-api/claim-code.js';
import { holdsAll, rowsOf } from '../../public-api/enrol.js';
import { BOOK_REFUSALS, cancelledReply, sheetReply, waitView } from '../public/book.js';
import { CLIENT_KEY_FORMAT, clientKeyHash } from '../public/tree.js';
import { dataTableParams } from './schema.js';

interface BookContext {
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  db: Kysely<SourceDatabase>;
  target: WriteTarget;
}

export interface BookStaffDeps<Context extends BookContext> {
  meta: MetaDb;
  writes: RecordWriteService;
  contextFor(request: FastifyRequest, action: 'create'): Promise<Context>;
  /** A row of a table the caller reads, by its key, when they reach it. */
  reached(request: FastifyRequest, ctx: Context, table: ResolvedTable, key: string): Promise<Row | null>;
  /** Whether the caller reads a table's personal columns: what finding somebody by an address is. */
  readsAddresses(request: FastifyRequest, ctx: Context, table: ResolvedTable): Promise<boolean>;
  /** A row as this caller reads the table. */
  shown(ctx: Context, row: Row): Row;
  zoneOf(connectionId: string): Promise<string>;
  /** What a retry key is hashed under; null: the server was given no secret. */
  keySecret: Buffer | null;
}

const key = z.string().min(1).max(200);
const whoShape = { person: key.optional(), email: z.string().max(320).optional() };
const sheetQuery = z.object({ session: key, ...whoShape, payer: key.optional() }).strict();
const placeBody = z
  .object({
    session: key,
    ...whoShape,
    /** Who stands behind the booking: the person, or a guardian of theirs. Absent: the person, or a child's own guardian. */
    payer: key.optional(),
    way: z.enum(BOOK_WAYS).optional(),
    id: z.string().min(1).max(64).optional(),
    spot: z.string().min(1).max(64).optional(),
    key: z.string().regex(CLIENT_KEY_FORMAT),
    /** The place is held until a pay link is paid; else a price is booked with something to pay. */
    payByLink: z.literal(true).optional(),
    override: z.object({ what: z.array(z.enum(BOOK_OVERRIDES)).min(1).max(BOOK_OVERRIDES.length), reason: z.string().trim().min(1).max(200) }).strict().optional(),
  })
  .strict();
const cancelBody = z.object({ session: key, person: key, excused: z.literal(true).optional(), asStudio: z.literal(true).optional() }).strict();
const listQuery = z.object({ session: key }).strict();
const waitBody = z.object({ session: key, ...whoShape, payer: key.optional() }).strict();
const leaveBody = z.object({ session: key, person: key }).strict();
const spotBody = z.object({ session: key, person: key, spot: z.string().min(1).max(64) }).strict();

const rowReply = z.record(z.string(), z.unknown());
const placeReply = z.object({ data: z.object({ booking: rowReply, created: z.boolean(), used: z.object({ way: z.enum(BOOK_WAYS).nullable(), name: z.string().nullable() }), warnings: z.array(z.enum(['rules'])) }) });
const staffSheetReply = z.object({
  data: sheetReply.shape.data.extend({
    person: z.string(),
    /** Who may stand behind the booking: the person, and their guardians, by key and name. */
    payers: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
    /** Whom they follow: a parent's address is typed for a child who has none. */
    children: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
    /** Booking is stopped until, by these marks: setting them aside lifts it. */
    block: z.object({ until: z.string(), marks: z.array(z.string()) }).nullable(),
    may: z.array(z.enum(BOOK_OVERRIDES)),
  }),
});

const refusedAs = (error: unknown): never => {
  if (error instanceof BookRefused || error instanceof WaitRefused) throw new AppError(409, 'BOOK_REFUSED', BOOK_REFUSALS[error.reason], { reason: error.reason, ...error.params });
  throw error;
};

export function bookStaffRoutes<Context extends BookContext>(instance: FastifyInstance, deps: BookStaffDeps<Context>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  const { meta, writes } = deps;

  const hereOf = async (request: FastifyRequest): Promise<{ ctx: Context; at: BookAt; home: BookHome | null }> => {
    const ctx = await deps.contextFor(request, 'create');
    const at = bookAt({ connectionId: ctx.connectionId, view: ctx.view, dialect: ctx.target.dialect, zone: await deps.zoneOf(ctx.connectionId), table: ctx.table });
    if (at === null) throw new NotFoundError('Nothing is booked in this table.', { table: ctx.table.id });
    return { ctx, at, home: await bookHome(meta, at, ctx.db) };
  };
  const classOf = async (request: FastifyRequest, ctx: Context, at: BookAt, session: string): Promise<Row> => {
    const row = await deps.reached(request, ctx, at.sessions.table, session);
    if (row === null) throw new NotFoundError('Record not found.', { session });
    return row;
  };
  const personOf = async (request: FastifyRequest, ctx: Context, at: BookAt, named: { person?: string | undefined; email?: string | undefined }): Promise<string> => {
    if ((named.person === undefined) === (named.email === undefined)) throw new ValidationFailedError('Name the person, or their exact address.', { fields: { person: { code: 'required' } } });
    if (named.person !== undefined) {
      if ((await deps.reached(request, ctx, at.people.table, named.person)) === null) throw new NotFoundError('Record not found.', { person: named.person });
      return named.person;
    }
    const address = at.table.table.adjust?.order.customer?.address;
    const email = named.email!;
    if (address === undefined || !plausibleAddress(email) || !(await deps.readsAddresses(request, ctx, at.people.table))) throw new NotFoundError('Nobody has that address.');
    const rows = (await ctx.db
      .selectFrom(at.people.table.id as never)
      .selectAll()
      .where(sql`lower(trim(${sql.ref(address)}))`, '=', normaliseAddress(email) as never)
      .limit(2)
      .execute()) as Row[];
    if (rows.length !== 1) throw new NotFoundError('Nobody has that address.');
    return String(rows[0]![at.people.key]);
  };
  /** Of the list's row, what the rule names: its table may be read by other rules than the bookings'. */
  const listRow = (at: BookAt, row: Row): Row => {
    const line = lineOf(at)!;
    return Object.fromEntries([line.key, line.rule.session, line.rule.person, line.rule.state.column, line.rule.joined, line.rule.until].map((column) => [column, row[column] ?? null]));
  };
  const peopleOf = async (ctx: Context, at: BookAt, keys: readonly string[], most = 21): Promise<Row[]> =>
    keys.length === 0 ? [] : rowsOf({ db: ctx.db as never, view: at.view, dialect: at.dialect }, at.people.table, [{ column: at.people.key, op: 'in', value: [...new Set(keys)] as never }], most);
  const namedAs = (at: BookAt, row: Row): { id: string; name: string | null } => {
    const name = at.rule.person.name === undefined ? null : row[at.rule.person.name];
    return { id: String(row[at.people.key]), name: name === null || name === undefined ? null : String(name) };
  };
  /** Who may stand behind a booking, the likeliest first: somebody of age for themself; a child's guardians before the child. */
  const payersOf = async (ctx: Context, at: BookAt, home: BookHome | null, person: string): Promise<{ id: string; name: string | null }[]> => {
    const rows = await peopleOf(ctx, at, [person, ...(await guardiansOf(at, ctx.db, home, person))]);
    const views = rows.map((row) => namedAs(at, row));
    // One the business has blocked books for nobody: named last.
    const blocked = new Set(rows.filter((row) => !holdsAll(row, at.rule.person.where)).map((row) => String(row[at.people.key])));
    const own = rows.find((row) => String(row[at.people.key]) === person);
    const child = own !== undefined && minorOf(home?.minor ?? null, own, Date.now(), at.zone) === true;
    return views.sort((a, b) => Number(blocked.has(a.id)) - Number(blocked.has(b.id)) || Number(a.id === person ? child : !child) - Number(b.id === person ? child : !child) || a.id.localeCompare(b.id));
  };
  const payerFor = async (ctx: Context, at: BookAt, home: BookHome | null, person: string, asked: string | undefined): Promise<string> => {
    const payers = await payersOf(ctx, at, home, person);
    if (asked === undefined) return payers[0]?.id ?? person;
    if (!payers.some((one) => one.id === asked)) throw new ValidationFailedError('Only the person or a guardian of theirs stands behind a booking.', { fields: { payer: { code: 'not-allowed' } } });
    return asked;
  };

  app.get(
    '/data/:connectionId/:table/book',
    { config: { audit: auditExempt('Reads what a person holds that pays for a class.') }, schema: { params: dataTableParams, querystring: sheetQuery, response: { 200: staffSheetReply } } },
    async (request) => {
      const { ctx, at, home } = await hereOf(request);
      const { session, person: named, email, payer } = request.query;
      await classOf(request, ctx, at, session);
      const person = await personOf(request, ctx, at, { person: named, email });
      const caller = await payerFor(ctx, at, home, person, payer);
      const context = requestWriteContext(request, 'dashboard');
      const knows = await knowsOf({ meta, writes }, at, ctx.db, home, context);
      const looked = await lookAt(at, ctx.db, knows, { session, person, caller }, 'desk');
      if (looked === null) throw new NotFoundError('Record not found.', { session });
      const marks = await marksOf(at, ctx.db, person, null);
      const block = marks === null ? null : blockOf(marks.marks, marks.rule);
      const children = (await peopleOf(ctx, at, await childrenOf(at, ctx.db, home, person))).map((row) => namedAs(at, row));
      return { data: { ...(await sheetOf(at, ctx.db, knows, looked.read, { by: 'desk' }, () => Promise.resolve(true))), person, payers: await payersOf(ctx, at, home, person), children, block: block === null || block.until <= Date.now() ? null : { until: new Date(block.until).toISOString(), marks: block.marks }, may: [...(at.rule.desk?.may ?? [])] } };
    },
  );

  app.post(
    '/data/:connectionId/:table/book',
    { config: { audit: audited('rbac') }, schema: { params: dataTableParams, body: placeBody, response: { 200: placeReply } } },
    async (request) => {
      const { ctx, at, home } = await hereOf(request);
      const { session, person: named, email, payer, way, id, spot, key: sent, payByLink, override } = request.body;
      await classOf(request, ctx, at, session);
      const person = await personOf(request, ctx, at, { person: named, email });
      const caller = await payerFor(ctx, at, home, person, payer);
      const context = requestWriteContext(request, 'dashboard');
      const knows = await knowsOf({ meta, writes }, at, ctx.db, home, context);
      if (deps.keySecret === null) throw new ValidationFailedError('This server keeps no retry keys.', {});
      try {
        const placed = await bookPlace(
          { writes, meta, app: instance },
          {
            at,
            db: ctx.db,
            knows,
            who: { session, person, caller },
            ask: { by: 'desk', want: way === undefined ? { way: 'best' } : { way, ...(id === undefined ? {} : { id }) }, ...(spot === undefined ? {} : { spot }), override: new Set<BookOverride>(override?.what ?? []), ...(payByLink === true ? { payByLink: true } : {}) },
            context,
            teller: { by: 'desk', request },
            key: clientKeyHash(deps.keySecret, at.connectionId, at.table.id, `desk:${sent}`),
            reason: override?.reason,
            ...(caller === person ? {} : { mayBookFor: (trx) => isGuardian(at, trx, home, caller, person) }),
          },
        );
        const names = await namesOf(at, ctx.db, knows, [placed.row], person);
        return {
          data: {
            booking: deps.shown(ctx, placed.row),
            created: placed.created,
            used: { way: wayOf(at, placed.row), name: names.get(String(placed.row[at.key])) ?? null },
            // Not signed yet: said, and never a reason to turn somebody away at the desk.
            warnings: placed.read !== null && !placed.read.facts.signed ? (['rules'] as const).slice() : [],
          },
        };
      } catch (error) {
        return refusedAs(error);
      }
    },
  );

  app.post(
    '/data/:connectionId/:table/book/cancel',
    { config: { audit: audited('rbac') }, schema: { params: dataTableParams, body: cancelBody, response: { 200: z.object({ data: cancelledReply.shape.data.extend({ booking: rowReply }) }) } } },
    async (request) => {
      const { ctx, at } = await hereOf(request);
      const { session, person, excused, asStudio } = request.body;
      await classOf(request, ctx, at, session);
      try {
        const done = await cancelPlace(
          { writes, meta, app: instance },
          // Staff see which it is before they press, and say so to the person: late is agreed to here.
          { at, db: ctx.db, session, person, accept: 'late', excused, asStudio, context: requestWriteContext(request, 'dashboard'), teller: { by: 'desk', request }, by: 'desk' },
        );
        return { data: { booking: deps.shown(ctx, done.row), late: done.late, gaveBack: done.gaveBack, loses: done.loses } };
      } catch (error) {
        return refusedAs(error);
      }
    },
  );

  app.get(
    '/data/:connectionId/:table/book/list',
    {
      config: { audit: auditExempt('Reads who waits for a class.') },
      schema: {
        params: dataTableParams,
        querystring: listQuery,
        response: { 200: z.object({ data: z.array(waitView.extend({ id: z.string(), person: z.object({ id: z.string(), name: z.string().nullable() }), books: z.boolean(), reason: z.string().nullable(), way: z.string().nullable(), holding: z.string().nullable() })) }) },
      },
    },
    async (request) => {
      const { ctx, at, home } = await hereOf(request);
      const session = await classOf(request, ctx, at, request.query.session);
      const context = requestWriteContext(request, 'dashboard');
      const knows = await knowsOf({ meta, writes }, at, ctx.db, home, context);
      const rows = await lineFor({ at, db: ctx.db, knows, home, context }, session, Date.now());
      // Everybody on it by name: somebody who only waits for the class is in no other list of the people this person works with.
      const people = new Map((await peopleOf(ctx, at, rows.map((row) => row.person), rows.length)).map((row) => [String(row[at.people.key]), namedAs(at, row)]));
      return { data: rows.map(({ view, person, ...row }) => ({ ...row, ...view, person: people.get(person) ?? { id: person, name: null } })) };
    },
  );

  app.post(
    '/data/:connectionId/:table/book/wait',
    { config: { audit: audited('rbac') }, schema: { params: dataTableParams, body: waitBody, response: { 200: z.object({ data: z.object({ joined: z.boolean(), row: rowReply }) }) } } },
    async (request) => {
      const { ctx, at, home } = await hereOf(request);
      const { session, person: named, email, payer } = request.body;
      await classOf(request, ctx, at, session);
      const person = await personOf(request, ctx, at, { person: named, email });
      const caller = await payerFor(ctx, at, home, person, payer);
      const context = requestWriteContext(request, 'dashboard');
      const knows = await knowsOf({ meta, writes }, at, ctx.db, home, context);
      try {
        const done = await joinList({ writes, meta, app: instance }, { at, db: ctx.db, knows, home, context }, { session, person, caller }, { by: 'desk', teller: { by: 'desk', request } });
        return { data: { joined: done.joined, row: listRow(at, done.row) } };
      } catch (error) {
        return refusedAs(error);
      }
    },
  );

  app.post(
    '/data/:connectionId/:table/book/leave',
    { config: { audit: audited('rbac') }, schema: { params: dataTableParams, body: leaveBody, response: { 200: z.object({ data: z.object({ row: rowReply }) }) } } },
    async (request) => {
      const { ctx, at, home } = await hereOf(request);
      const { session, person } = request.body;
      await classOf(request, ctx, at, session);
      const context = requestWriteContext(request, 'dashboard');
      const knows = await knowsOf({ meta, writes }, at, ctx.db, home, context);
      try {
        return { data: { row: listRow(at, await leaveList({ writes, meta, app: instance }, { at, db: ctx.db, knows, home, context }, { session, person }, { by: 'desk', teller: { by: 'desk', request } })) } };
      } catch (error) {
        return refusedAs(error);
      }
    },
  );

  app.post(
    '/data/:connectionId/:table/book/spot',
    { config: { audit: audited('rbac') }, schema: { params: dataTableParams, body: spotBody, response: { 200: z.object({ data: z.object({ booking: rowReply }) }) } } },
    async (request) => {
      const { ctx, at, home } = await hereOf(request);
      const { session, person, spot } = request.body;
      const { rule } = at;
      if (rule.spot === undefined) throw new NotFoundError('No spots are kept here.', { table: ctx.table.id });
      await classOf(request, ctx, at, session);
      const context = requestWriteContext(request, 'dashboard');
      const knows = await knowsOf({ meta, writes }, at, ctx.db, home, context);
      const looked = await lookAt(at, ctx.db, { ...knows, packs: null }, { session, person, caller: person }, 'desk');
      const own = looked?.read.own ?? null;
      const judge = (facts: { spots: readonly { key: string; usable: boolean }[] | null; taken: readonly { key: string; spot: string | null }[] }) => {
        if (facts.spots?.some((one) => one.key === spot && one.usable) !== true) throw new BookRefused('spot');
        if (facts.taken.some((one) => one.spot === spot && one.key !== String(own![at.key]))) throw new BookRefused('spot-taken');
      };
      try {
        if (looked === null || own === null || looked.read.facts.own?.takes !== true) throw new BookRefused('not-booked');
        judge(looked.read.facts);
        const lock = placesLock(targetOf(at, ctx.db), rule.session.column, session);
        const outcome = await writes.update({
          target: targetOf(at, ctx.db),
          pk: { [at.key]: own[at.key] },
          before: own,
          values: { [rule.spot.column]: spot },
          context: doorContext(at, context, 'desk', null),
          locks: lock === null ? [] : [lock],
          mapError: (error) => {
            if (isUniqueViolation(error)) throw new BookRefused('spot-taken');
            throw error;
          },
          announce: async () => undefined,
        });
        await tellBooked({ meta, app: instance }, at, { by: 'desk', request }, { table: at.table, action: 'update', before: own, after: outcome.after, postings: outcome.postings });
        return { data: { booking: deps.shown(ctx, outcome.after ?? own) } };
      } catch (error) {
        return refusedAs(error);
      }
    },
  );
}
