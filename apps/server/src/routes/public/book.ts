// SPDX-License-Identifier: MIT
/**
 * THE BOOKING DOOR ON AN APP'S PAGE (`publicAccess[].book`): a signed-in
 * person books a place in a class by what they hold, sees that before they
 * do, and gives the place up again — for themself, or, with
 * `x-adminium-public-for`, for a child they follow.
 *
 *   GET  /public/book/:ref/mine              what they booked, and what pays for each
 *   GET  /public/book/:ref/me                whether they may buy for themself, and whether an intro offer is for them
 *   GET  /public/book/:ref/waiting           what they wait for: where they stand, what would pay, a place offered
 *   GET  /public/book/:ref/:session          the class for this person: what they hold, best first
 *   POST /public/book/:ref/:session          book it
 *   POST /public/book/:ref/:session/cancel   give it up
 *   POST /public/book/:ref/:session/wait     wait for a full class; DELETE: no longer
 *
 * `:ref` is the person's own read of their bookings; `:session` a class's key.
 * A booking is named by its class, never by its own key: a person has one
 * standing booking a class, so nothing of somebody else's can be asked for.
 *
 * Only a session that proved a mailbox. Whose membership or pack pays, whether
 * a cancel is late, how many places are left: Adminium says each, from its own
 * records, inside the save. A holding that is not theirs is answered as one
 * that does not exist, and a class that is not booked online as no class.
 */
import type { MetaDb } from '@adminium/meta';
import { BOOK_WAYS } from '@adminium/manifest';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import { cancelPlace } from '../../book/cancel.js';
import { bookAt, standsNow, takesPlace, type BookAt } from '../../book/at.js';
import { minorOf, wayOf, type BookKnows } from '../../book/facts.js';
import { bookHome, isGuardian, knowsOf, type BookHome } from '../../book/home.js';
import { bookPlace, BookRefused, lookAt, type DoorReason } from '../../book/place.js';
import { bookingView, namesOf, newcomerOf, sheetOf } from '../../book/sheet.js';
import { firstInLine, joinList, leaveList, lineView, LIST_CONTEXT, paysOnList, WaitRefused, type WaitReason } from '../../book/list.js';
import { lineOf } from '../../book/line.js';
import type { SourceDatabase } from '../../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { readInstant } from '../../crud/moments.js';
import type { RecordWriteService, WriteContext } from '../../crud/write-service.js';
import { AppError } from '../../errors.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import { everyRow, holdsAll, rowsAmong, rowsOf } from '../../public-api/enrol.js';
import type { PublicLimit } from '../../public-api/limiter.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import type { CompiledResource } from '../../public-api/scope.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';
import { CLIENT_KEY_FORMAT, clientKeyHash } from './tree.js';

type Ok = { key: ResolvedKey; session: PublicSessionContext | null };

/** Where the request books, and for whom, settled by the door's own session. */
export interface BookPlaceOf {
  found: { resource: CompiledResource; view: SnapshotView; table: ResolvedTable; db: Kysely<SourceDatabase>; dialect: Dialect };
  person: string;
  caller: string;
  context: WriteContext;
  rehearsing: boolean;
  paysOnline(): Promise<boolean>;
  /** The same for everybody: a rehearsal left out. */
  paysLive(): Promise<boolean>;
  /** Whether the site shows whoever asks this class at all: one shown to families alone is none for somebody in no family. */
  shows(table: ResolvedTable, key: string): Promise<boolean>;
  payUrl(row: Row): Promise<string | null>;
  /** The rows just booked, before anybody hears of them. */
  entered(rows: readonly { table: ResolvedTable; row: Row }[]): Promise<void>;
  /** A turn on the waiting list just taken by somebody rehearsing: a sample row of theirs from the start. */
  rehearsed(table: ResolvedTable, row: Row): Promise<void>;
  /** A booking as the entry reads it. */
  shown(row: Row): Record<string, unknown>;
}

export interface BookPublicDeps {
  meta: MetaDb;
  writes: RecordWriteService;
  gate(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit): Promise<Ok | null>;
  fail(reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>): FastifyReply;
  preflight(request: FastifyRequest, reply: FastifyReply): Promise<null>;
  /** What a retry key is hashed under. */
  keySecret: Buffer;
  /** The entry, the person and whoever books; null once it has replied. */
  place(request: FastifyRequest, reply: FastifyReply, ok: Ok, ref: string): Promise<BookPlaceOf | null>;
}

const errors = { 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply };
const refParams = z.object({ ref: z.string().min(1).max(200) }).strict();
const bookParams = z.object({ ref: z.string().min(1).max(200), session: z.string().min(1).max(200) }).strict();
export const bookBody = z
  .object({
    /** What pays; absent: the best of what they hold, never a price. */
    way: z.enum(BOOK_WAYS).optional(),
    /** Which membership or pack, by the key the sheet gave. */
    id: z.string().min(1).max(64).optional(),
    spot: z.string().min(1).max(64).optional(),
    /** Made by the page for this one ask: sent again, it answers the first. */
    key: z.string().regex(CLIENT_KEY_FORMAT),
    /** The price shown: a different one books nothing. */
    total: z.string().regex(/^\d{1,12}(\.\d{1,4})?$/).optional(),
  })
  .strict();
export const cancelBody = z.object({ accept: z.enum(['free', 'late']), reasonToShow: z.literal(true).optional() }).strict();

const lossView = z.object({ kind: z.enum(['credit', 'count', 'price']).nullable(), mark: z.boolean(), fee: z.string().nullable() });
const paramsView = z.record(z.string(), z.unknown());
const wayEnum = z.enum(BOOK_WAYS);
const bookingViewReply = z.object({
  id: z.string(),
  state: z.string(),
  way: wayEnum.nullable(),
  name: z.string().nullable(),
  spot: z.string().nullable(),
  freeUntil: z.string(),
  late: z.boolean(),
  loses: lossView,
});
export const waitView = z.object({
  state: z.enum(['waiting', 'offered']),
  position: z.number(),
  since: z.string().nullable(),
  offer: z.object({ until: z.string(), at: z.string().nullable(), spot: z.string().nullable() }).nullable(),
  ended: z.enum(['late', 'taken']).nullable(),
  passed: z.string().nullable(),
});
const usesView = z.object({ way: z.string(), name: z.string().nullable() }).nullable();
const lineReply = z.object({ on: z.boolean(), waiting: z.number(), until: z.string().nullable(), me: waitView.nullable(), uses: usesView });
export const sheetReply = z.object({
  data: z.object({
    session: z.string(),
    state: z.enum(['open', 'soon', 'full', 'started', 'closed']),
    opensAt: z.string().nullable(),
    refusal: z.object({ reason: z.string(), params: paramsView }).nullable(),
    booking: bookingViewReply.nullable(),
    back: z.object({ way: wayEnum.nullable() }).nullable(),
    ways: z.array(
      z.object({
        way: wayEnum,
        id: z.string().nullable(),
        name: z.string().optional(),
        canBook: z.boolean(),
        reason: z.string().optional(),
        params: paramsView.optional(),
        left: z.number().optional(),
        of: z.number().nullable().optional(),
        until: z.string().nullable().optional(),
        used: z.object({ per: z.enum(['week', 'month']), count: z.number(), of: z.number().nullable(), resets: z.string().nullable() }).optional(),
        price: z.string().nullable().optional(),
        from: z.string().optional(),
      }),
    ),
    rules: z.object({ signed: z.boolean() }),
    spots: z.object({ taken: z.array(z.string()), out: z.array(z.object({ id: z.string(), until: z.string().nullable() })) }).nullable(),
    cancel: z.object({ freeUntil: z.string(), fee: z.string().nullable() }),
    list: lineReply.nullable(),
    newcomer: z.boolean().nullable(),
    buys: z.enum(['yes', 'no', 'ask-born']),
  }),
});
const meReply = z.object({ data: z.object({ newcomer: z.boolean().nullable(), buys: z.enum(['yes', 'no', 'ask-born']) }) });
const waitedReply = z.object({ data: z.object({ joined: z.boolean(), list: lineReply.nullable() }) });
const waitingReply = z.object({ data: z.array(waitView.extend({ session: z.string(), startsAt: z.string(), until: z.string().nullable(), uses: usesView })) });
const bookedReply = z.object({
  data: z.object({
    booking: z.record(z.string(), z.unknown()),
    created: z.boolean(),
    used: z.object({ way: wayEnum.nullable(), name: z.string().nullable() }),
    payUrl: z.string().optional(),
  }),
});
export const cancelledReply = z.object({
  data: z.object({
    booking: z.record(z.string(), z.unknown()),
    late: z.boolean(),
    gaveBack: z.object({ kind: z.enum(['credit', 'count', 'price']), by: z.enum(['adminium', 'studio']) }).nullable(),
    loses: lossView,
  }),
});
const mineReply = z.object({ data: z.array(bookingViewReply.extend({ session: z.string(), startsAt: z.string() })) });

/** What each refusal says, for a page with no words of its own; it shows `params.reason` in the reader's language. */
export const BOOK_REFUSALS: Readonly<Record<DoorReason | WaitReason, string>> = {
  'list-off': 'This class has no waiting list.',
  'list-over': 'The waiting list has closed.',
  'list-most': 'You are waiting for enough classes already.',
  'not-full': 'There is a place: book it.',
  'not-waiting': 'You are not on this list.',
  closed: 'This class cannot be booked.',
  started: 'This class has started.',
  person: 'Ask at the desk.',
  booked: 'You are booked on this class already.',
  rules: 'Sign the house rules first.',
  blocked: 'You cannot book right now.',
  owes: 'There is something to pay first.',
  age: 'This class is for another age.',
  'age-unknown': 'Tell us your date of birth first.',
  overlap: 'You are in another class at that time.',
  opens: 'Booking has not opened yet.',
  nothing: 'You hold nothing that pays for this class.',
  'no-membership': 'You have no such membership.',
  starts: 'Your membership has not started yet.',
  ends: 'Your membership ends before this class.',
  cover: 'Your membership does not cover this class.',
  week: 'You have used your classes for that week.',
  month: 'You have used your classes for that month.',
  'no-pack': 'You have no such pack.',
  'pack-cover': 'This pack is not for this class.',
  'pack-from': 'This pack cannot be used yet.',
  'pack-ends': 'This pack ends before the class.',
  'used-up': 'This pack is used up.',
  pack: 'This pack cannot be used here.',
  'not-sold': 'This class is not sold singly.',
  minor: 'A parent or guardian pays for this.',
  'pays-off': 'Paying online is not possible right now.',
  held: 'Pay for the places you hold first.',
  'not-free': 'This class is not free.',
  ask: 'Ask at the desk.',
  full: 'This class is full.',
  'spot-needed': 'Pick a spot.',
  spot: 'That spot is not there.',
  'spot-taken': 'That spot has just been taken.',
  late: 'It is too late to cancel for free.',
  key: 'This was sent for another booking. Start again.',
  'not-booked': 'You are not booked on this class.',
  paying: 'Your payment is on its way. Try again in a moment.',
  total: 'The price has changed.',
  override: 'That cannot be set aside.',
};

export function registerBookPublic(app: FastifyInstance, deps: BookPublicDeps): void {
  const { fail, preflight, meta, writes } = deps;
  const notFound = (reply: FastifyReply) => {
    fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
    return null;
  };
  const refused = (reply: FastifyReply, error: unknown): FastifyReply => {
    if (error instanceof BookRefused || error instanceof WaitRefused) return fail(reply, 409, 'PUBLIC_BOOK_REFUSED', BOOK_REFUSALS[error.reason], { reason: error.reason, ...error.params });
    if (error instanceof AppError && (error.code === 'CAPACITY_BUSY' || error.code === 'WRITE_CONFLICT' || error.code === 'NUMBER_BUSY')) return fail(reply, 409, 'PUBLIC_SLOT_BUSY', 'Many people are booking right now. Try again in a moment.');
    throw error;
  };

  interface Here {
    ok: Ok;
    of: BookPlaceOf;
    at: BookAt;
    home: BookHome | null;
    knows: BookKnows;
  }
  const hereOf = async (request: FastifyRequest, reply: FastifyReply, ref: string, limit: PublicLimit): Promise<Here | null> => {
    const ok = await deps.gate(request, reply, limit);
    if (ok === null) return null;
    const of = await deps.place(request, reply, ok, ref);
    if (of === null) return null;
    const at = bookAt({ connectionId: ok.key.connectionId, view: of.found.view, dialect: of.found.dialect, zone: ok.key.scope.timezone, table: of.found.table });
    if (at === null) return notFound(reply);
    const home = await bookHome(meta, at, of.found.db);
    const knows = await knowsOf({ meta, writes }, at, of.found.db, home, of.context, { rehearsing: of.rehearsing, paysOnline: at.rule.single !== undefined && (await of.paysOnline()) });
    return { ok, of, at, home, knows };
  };
  /** What the list is moved on with before a press is judged: what is so for everybody, never what holds for whoever presses (a rehearsal of the checkout). */
  const listKnows = async ({ of, at, home }: Here): Promise<BookKnows> => knowsOf({ meta, writes }, at, of.found.db, home, LIST_CONTEXT, { paysOnline: at.rule.single !== undefined && (await of.paysLive()) });
  /** Whether a text could be a class's key at all: Postgres refuses "abc" for a number with an error of its own. */
  const couldBe = (at: BookAt, session: string): boolean => {
    const type = at.sessions.table.columns.get(at.sessions.key)?.logicalType;
    if (type === 'integer' || type === 'bigint') return /^\d{1,15}$/.test(session);
    return type !== 'uuid' || /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(session);
  };
  /** A class booked online: one that is not (a private) is no class here. */
  const publicClass = async (here: Here, session: string): Promise<boolean> => {
    const { at, of } = here;
    if (!couldBe(at, session)) return false;
    const [row] = await rowsOf({ db: of.found.db as never, view: at.view, dialect: at.dialect }, at.sessions.table, [{ column: at.sessions.key, op: 'eq', value: session as never }], 1);
    return row !== undefined && holdsAll(row, at.rule.session.public) && (await of.shows(at.sessions.table, session));
  };
  const who = (here: Here, session: string) => ({ session, person: here.of.person, caller: here.of.caller });

  for (const path of ['/public/book/:ref/mine', '/public/book/:ref/me', '/public/book/:ref/waiting', '/public/book/:ref/:session/wait', '/public/book/:ref/:session', '/public/book/:ref/:session/cancel']) app.options(path, { schema: { hide: true } }, preflight);

  app.get<{ Params: z.infer<typeof refParams> }>(
    '/public/book/:ref/mine',
    { config: { rateLimitBucket: 'public', audit: auditExempt("Reads the person's own coming bookings and what pays for each.") }, schema: { params: refParams, response: { 200: mineReply, ...errors } } },
    async (request, reply) => {
      const here = await hereOf(request, reply, request.params.ref, 'public-read');
      if (here === null) return reply;
      const { at, of, knows } = here;
      const store = { db: of.found.db as never, view: at.view, dialect: at.dialect };
      const rows = (await everyRow(store, at.table, [{ column: at.rule.person.column, op: 'eq', value: of.person as never }, { column: at.rule.state.column, op: 'in', value: [...at.limit.takes] as never }])).filter((row) => standsNow(at, row) && takesPlace(at, row));
      const sessions = new Map(
        (await rowsAmong(store, at.sessions.table, at.sessions.key, rows.map((row) => row[at.rule.session.column]))).map((row) => [String(row[at.sessions.key]), row]),
      );
      const now = Date.now();
      const coming = rows.flatMap((row) => {
        const session = sessions.get(String(row[at.rule.session.column]));
        const ends = session === undefined ? null : readInstant(session[at.rule.session.ends]);
        return session === undefined || ends === null || ends.getTime() < now ? [] : [{ row, session }];
      });
      const names = await namesOf(at, of.found.db, knows, coming.map((one) => one.row), of.person);
      return reply.send({
        data: coming
          .map(({ row, session }) => ({ ...bookingView(at, row, session, names, now), session: String(row[at.rule.session.column]), startsAt: readInstant(session[at.rule.session.starts])!.toISOString() }))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      });
    },
  );

  app.get<{ Params: z.infer<typeof bookParams> }>(
    '/public/book/:ref/:session',
    { config: { rateLimitBucket: 'public', audit: auditExempt('Reads what the person holds that pays for a class.') }, schema: { params: bookParams, response: { 200: sheetReply, ...errors } } },
    async (request, reply) => {
      const here = await hereOf(request, reply, request.params.ref, 'public-read');
      if (here === null) return reply;
      const { at, of, knows, home } = here;
      if (!(await publicClass(here, request.params.session))) return notFound(reply) ?? reply;
      const looked = await lookAt(at, of.found.db, knows, who(here, request.params.session), 'door');
      if (looked === null) return notFound(reply) ?? reply;
      // A payer is named to the person they bought for while they are their guardian, and to themself.
      const mayName = (payer: string) => (payer === of.caller ? Promise.resolve(false) : isGuardian(at, of.found.db, home, payer, of.person));
      return reply.send({ data: await sheetOf(at, of.found.db, knows, looked.read, { by: 'door' }, mayName) });
    },
  );

  app.post<{ Params: z.infer<typeof bookParams>; Body: z.infer<typeof bookBody> }>(
    '/public/book/:ref/:session',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: bookParams, body: bookBody, response: { 200: bookedReply, 201: bookedReply, ...errors } } },
    async (request, reply) => {
      const here = await hereOf(request, reply, request.params.ref, 'public-write');
      if (here === null) return reply;
      const { ok, at, of, knows, home } = here;
      if (!(await publicClass(here, request.params.session))) return notFound(reply) ?? reply;
      const { way, id, spot, key, total } = request.body;
      const db = of.found.db;
      try {
        const placed = await bookPlace(
          { writes, meta, app, first: (input) => firstInLine({ writes, meta, app }, { ...input, home, knows: () => listKnows(here) }, request.log) },
          {
            at,
            db,
            knows,
            who: who(here, request.params.session),
            ask: { by: 'door', want: way === undefined ? { way: 'best' } : { way, ...(id === undefined ? {} : { id }) }, ...(spot === undefined ? {} : { spot }) },
            context: of.context,
            teller: { by: 'door', keyId: ok.key.keyId },
            key: clientKeyHash(deps.keySecret, at.connectionId, at.table.id, key),
            total,
            entered: of.entered,
            ...(of.caller === of.person ? {} : { mayBookFor: (trx) => isGuardian(at, trx, home, of.caller, of.person) }),
          },
        );
        const held = at.rule.state.held !== undefined && String(placed.row[at.rule.state.column]) === at.rule.state.held;
        const payUrl = held ? await of.payUrl(placed.row) : null;
        const names = await namesOf(at, db, knows, [placed.row], of.person);
        return reply.status(placed.created ? 201 : 200).send({
          data: { booking: of.shown(placed.row), created: placed.created, used: { way: wayOf(at, placed.row), name: names.get(String(placed.row[at.key])) ?? null }, ...(payUrl === null ? {} : { payUrl }) },
        });
      } catch (error) {
        return refused(reply, error);
      }
    },
  );

  app.post<{ Params: z.infer<typeof bookParams>; Body: z.infer<typeof cancelBody> }>(
    '/public/book/:ref/:session/cancel',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: bookParams, body: cancelBody, response: { 200: cancelledReply, ...errors } } },
    async (request, reply) => {
      const here = await hereOf(request, reply, request.params.ref, 'public-write');
      if (here === null) return reply;
      const { ok, at, of } = here;
      if (!couldBe(at, request.params.session)) return notFound(reply) ?? reply;
      try {
        const done = await cancelPlace(
          { writes, meta, app },
          { at, db: of.found.db, session: request.params.session, person: of.person, accept: request.body.accept, reasonToShow: request.body.reasonToShow, context: of.context, teller: { by: 'door', keyId: ok.key.keyId }, by: 'door' },
        );
        return reply.send({ data: { booking: of.shown(done.row), late: done.late, gaveBack: done.gaveBack, loses: done.loses } });
      } catch (error) {
        return refused(reply, error);
      }
    },
  );

  /** The list of a class as the person stands on it, with what would pay. */
  const listOf = async (here: Here, session: string) => {
    const { at, of, knows } = here;
    const looked = await lookAt(at, of.found.db, knows, who(here, session), 'list');
    if (looked === null) return null;
    const line = await lineView(at, of.found.db, looked.read.session, of.person, Date.now());
    const pays = await paysOnList(at, of.found.db, knows, looked.read);
    return line === null ? null : { ...line, uses: pays.ok ? { way: pays.way!, name: pays.name } : null, startsAt: looked.read.facts.session.startsAt };
  };

  app.get<{ Params: z.infer<typeof refParams> }>(
    '/public/book/:ref/waiting',
    { config: { rateLimitBucket: 'public', audit: auditExempt('Reads the lists the person waits on.') }, schema: { params: refParams, response: { 200: waitingReply, ...errors } } },
    async (request, reply) => {
      const here = await hereOf(request, reply, request.params.ref, 'public-read');
      if (here === null) return reply;
      const { at, of } = here;
      const line = lineOf(at);
      const store = { db: of.found.db as never, view: at.view, dialect: at.dialect };
      const rows =
        line === null ? [] : await everyRow(store, line.table, [{ column: line.rule.person, op: 'eq', value: of.person as never }, { column: line.rule.state.column, op: 'in', value: [line.rule.state.waiting, line.rule.state.offered] as never }]);
      const data = [];
      for (const row of rows) {
        const session = String(row[line!.rule.session]);
        const list = await listOf(here, session);
        if (list?.me == null || list.startsAt <= Date.now()) continue;
        data.push({ ...list.me, session, startsAt: new Date(list.startsAt).toISOString(), until: list.until, uses: list.uses });
      }
      return reply.send({ data: data.sort((a, b) => a.startsAt.localeCompare(b.startsAt)) });
    },
  );

  app.get<{ Params: z.infer<typeof refParams> }>(
    '/public/book/:ref/me',
    { config: { rateLimitBucket: 'public', audit: auditExempt('Reads whether an offer is for the person.') }, schema: { params: refParams, response: { 200: meReply, ...errors } } },
    async (request, reply) => {
      const here = await hereOf(request, reply, request.params.ref, 'public-read');
      if (here === null) return reply;
      const { at, of, home } = here;
      const [caller] = await rowsOf({ db: of.found.db as never, view: at.view, dialect: at.dialect }, at.people.table, [{ column: at.people.key, op: 'eq', value: of.caller as never }], 1);
      const minor = caller === undefined ? null : minorOf(home?.minor ?? null, caller, Date.now(), at.zone);
      return reply.send({ data: { newcomer: await newcomerOf(at, of.found.db, of.person), buys: minor === null ? ('ask-born' as const) : minor ? ('no' as const) : ('yes' as const) } });
    },
  );

  const waited = async (here: Here, session: string, joined: boolean) => {
    const list = await listOf(here, session);
    if (list === null) return { data: { joined, list: null } };
    const { startsAt: _startsAt, ...view } = list;
    return { data: { joined, list: view } };
  };

  app.post<{ Params: z.infer<typeof bookParams> }>(
    '/public/book/:ref/:session/wait',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: bookParams, response: { 200: waitedReply, 201: waitedReply, ...errors } } },
    async (request, reply) => {
      const here = await hereOf(request, reply, request.params.ref, 'public-write');
      if (here === null) return reply;
      const { ok, at, of, knows, home } = here;
      const { session } = request.params;
      if (!(await publicClass(here, session))) return notFound(reply) ?? reply;
      try {
        const done = await joinList({ writes, meta, app }, { at, db: of.found.db, knows, home, context: of.context }, who(here, session), {
          by: 'door',
          teller: { by: 'door', keyId: ok.key.keyId },
          ...(of.rehearsing ? { entered: (row) => of.rehearsed(lineOf(at)!.table, row) } : {}),
          ...(of.caller === of.person ? {} : { mayWaitFor: (trx: Kysely<SourceDatabase>) => isGuardian(at, trx, home, of.caller, of.person) }),
        });
        return reply.status(done.joined ? 201 : 200).send(await waited(here, session, done.joined));
      } catch (error) {
        return refused(reply, error);
      }
    },
  );

  app.delete<{ Params: z.infer<typeof bookParams> }>(
    '/public/book/:ref/:session/wait',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: bookParams, response: { 200: waitedReply, ...errors } } },
    async (request, reply) => {
      const here = await hereOf(request, reply, request.params.ref, 'public-write');
      if (here === null) return reply;
      const { ok, at, of, knows, home } = here;
      const { session } = request.params;
      if (!couldBe(at, session)) return notFound(reply) ?? reply;
      try {
        await leaveList({ writes, meta, app }, { at, db: of.found.db, knows, home, context: of.context }, { session, person: of.person }, { by: 'door', teller: { by: 'door', keyId: ok.key.keyId } });
        return reply.send(await waited(here, session, false));
      } catch (error) {
        return refused(reply, error);
      }
    },
  );
}
