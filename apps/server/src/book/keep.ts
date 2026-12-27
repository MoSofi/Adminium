// SPDX-License-Identifier: MIT
/**
 * WHAT ADMINIUM DOES FOR THE BOOKINGS BY ITSELF, once a minute for a
 * connection, and at once after a write it hears of (`keepWatch`):
 *
 *  1. a class called off gives everything back to everybody who was on it,
 *     whoever had cancelled late, was marked missed or came; one whose payment
 *     is on its way waits for the next minute;
 *  2. a membership that ended, or pauses, over a class booked ahead: that
 *     booking is cancelled as in time. One only behind with a payment is not;
 *  3. the same for a pack whose sale was given back or withdrawn;
 *  4. a late cancel whose place somebody else has taken for good is given
 *     back: once the other one is paid, and can no longer be cancelled free;
 *  5. until when a person's marks stop them booking is written on the person;
 *  6. how many classes of a sale's packs have been used is written on it;
 *  7. how many spots a class's room has to stand on that day is written on the
 *     class, where its rule names a column for it;
 *  8. the waiting lists move on (`list.ts`): each class's at once when a place
 *     frees, a spot back in order too, and every one that has something to do
 *     once a minute.
 *
 * Every step is looked up from the rows as they stand, so one lost on the way
 * (a crash, an event never heard) is found by the next look, and one done
 * twice changes nothing. Each write is a save of its own, under the locks the
 * door takes for the same change.
 */
import { bookLimit, type Book } from '@adminium/manifest';
import { membershipsRepo, type EnqueueJobInput, type Membership, type MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import { sql, type Kysely, type RawBuilder } from 'kysely';
import { z } from 'zod';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { EffectiveTable } from '../connections/effective-schema.js';
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import { placesLock } from '../crud/capacity/judge.js';
import { holdingNames } from '../crud/capacity/locks.js';
import { isWriteConflict, writeConflict } from '../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { PaymentInFlight } from '../crud/states.js';
import type { RecordWriteService, WriteContext, WriteTarget } from '../crud/write-service.js';
import { AppError, isConnectionWideError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import { everyRow, holdsAll, rowsAmong, rowsOf } from '../public-api/enrol.js';
import { blockOf, DAY_MS } from './calendar.js';
import { cappedByNotice } from '../memberships/states.js';
import { cancelNow } from './cancel.js';
import { bookAt, standsNow, type BookAt } from './at.js';
import { marksOf, wayOf, type BookKnows } from './facts.js';
import { bookHome, knowsOf, type BookHome } from './home.js';
import type { HeldSale } from './held-sale.js';
import { lineOf, type Line } from './line.js';
import { anybodyWaits, LIST_CONTEXT, moveOn, turnIn, type Pass } from './list.js';
import { doorContext, personLock, saleLock, targetOf } from './place.js';
import { roomsIn, spotsOf, usableOf, whole } from './spots.js';
import { tellBooked } from './tell.js';
import { VisitorMap } from '../demo/per-visitor.js';

export const BOOK_KEEP_JOB = 'app.bookings';
export const BOOK_LIST_JOB = 'app.booking-list';
export const BOOK_KEEP_SCHEDULE_NAME = 'app-bookings';
export const BOOK_KEEP_JITTER_MS = 10_000;

/** How many rows are read at a time: the next lot begins after the last, until none is left. */
const PAGE = 500;
/** How far back a class called off, a filled place and a pack's use are looked for. */
const CLOSED_DAYS = 60;
const FILLED_DAYS = 3;
const PAID_DAYS = 30;
/** As long as a sale can be withdrawn from, and a day. */
const USED_DAYS = 15;
/** How long a row that was refused is left alone. */
const LEAVE_ALONE_MS = 3_600_000;
const PASSES = new Set(['WRITE_CONFLICT', 'CAPACITY_BUSY', 'NUMBER_BUSY', 'BOOKING_BUSY']);

type Db = Kysely<SourceDatabase>;

export interface KeepDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data' | 'connections'>;
  writes: RecordWriteService;
  app?: FastifyInstance | undefined;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  zoneOf: (connectionId: string) => Promise<string>;
  /** Gives back what was paid online for a booking (`payments/refund-moves.ts`); asked again, it gives nothing twice. */
  refund?: ((input: { connectionId: string; table: ResolvedTable; row: Row }) => Promise<void>) | undefined;
  /** Whether the app takes a booking's price online now: whoever holds nothing may be offered a place only then. */
  paysOnline?: ((input: { connectionId: string; appKey: string; tableId: string }) => Promise<boolean>) | undefined;
  enqueue?: ((input: EnqueueJobInput) => Promise<unknown>) | undefined;
  log?: { warn(data: Record<string, unknown>, message: string): void } | undefined;
}

export interface KeepTick {
  closed: number;
  ended: number;
  refilled: number;
  blocks: number;
  used: number;
  usable: number;
  listed: number;
  refused: number;
}

const CONTEXT = LIST_CONTEXT;
const ms = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;
const empty = (value: unknown): boolean => value === null || value === undefined || value === '';
const day = (at: number): string => new Date(at).toISOString().slice(0, 10);

/** Rows left alone until a moment, by what was tried on them: kept in memory, a restart asks once more. */
const LEFT = new VisitorMap<string, number>();

type Where = (b: (column: string) => ReturnType<typeof sql.ref>, s: (column: string) => ReturnType<typeof sql.ref>) => ReturnType<typeof sql>[];
/** Bookings joined with their class, a lot at a time until none is left; every condition is on indexed or bounded columns. */
async function* bookingsWhere(at: BookAt, db: Db, where: Where): AsyncGenerator<Row[]> {
  const b = (column: string) => sql.ref(`b.${column}`);
  const s = (column: string) => sql.ref(`s.${column}`);
  let last: unknown = null;
  for (;;) {
    const { rows } = await sql<Row>`select b.* from ${sql.table(at.table.id)} as b
      inner join ${sql.table(at.sessions.table.id)} as s on ${b(at.rule.session.column)} = ${s(at.sessions.key)}
      where ${sql.join([...where(b, s), ...(last === null ? [] : [sql`${b(at.key)} > ${last}`])], sql` and `)}
      order by ${b(at.key)} limit ${sql.lit(PAGE)}`.execute(db);
    if (rows.length > 0) yield rows;
    if (rows.length < PAGE) return;
    last = rows.at(-1)![at.key];
  }
}

/** The different values of a query's one column (`key`), in order, a lot at a time until none is left. */
async function valuesOf(db: Db, lot: (after: RawBuilder<unknown>) => RawBuilder<unknown>, column: ReturnType<typeof sql.ref>): Promise<unknown[]> {
  const out: unknown[] = [];
  for (;;) {
    const last = out.at(-1);
    const rows = (await lot(last === undefined ? sql`` : sql` and ${column} > ${last}`).execute(db)).rows as { value: unknown }[];
    out.push(...rows.map((row) => row.value));
    if (rows.length < PAGE) return out;
  }
}

/** The classes ahead that somebody waits for or was offered a place in; `rooms`: those in one of them alone. */
async function waitedClasses(at: BookAt, line: Line, db: Db, now: number, rooms?: readonly unknown[]): Promise<unknown[]> {
  const { rule } = line;
  const column = sql.ref(`l.${rule.session}`);
  const inRooms = rooms === undefined ? sql`` : sql` and s.${sql.ref(at.rule.spot!.session)} in (${sql.join([...rooms])})`;
  return valuesOf(
    db,
    (after) => sql`select distinct ${column} as value from ${sql.table(line.table.id)} as l
      inner join ${sql.table(at.sessions.table.id)} as s on ${column} = s.${sql.ref(at.sessions.key)}
      where l.${sql.ref(rule.state.column)} in (${rule.state.waiting}, ${rule.state.offered}) and s.${sql.ref(at.rule.session.starts)} >= ${day(now - DAY_MS)}${inRooms}${after} order by ${column} limit ${sql.lit(PAGE)}`,
    column,
  );
}

/** One minute's look at every booking table of a connection. */
export async function keepBookings(deps: KeepDeps, connectionId: string, now: number = Date.now()): Promise<KeepTick> {
  const tick: KeepTick = { closed: 0, ended: 0, refilled: 0, blocks: 0, used: 0, usable: 0, listed: 0, refused: 0 };
  const view = await deps.viewFor(connectionId);
  if (view === null) return tick;
  const tables = view.model.tables.filter((table) => table.book !== undefined);
  if (tables.length === 0) return tick;
  for (const [key, until] of LEFT) if (until <= now) LEFT.delete(key);
  const { db, dialect } = await deps.manager.data(connectionId);
  const zone = await deps.zoneOf(connectionId);
  for (const table of tables) {
    const at = bookAt({ connectionId, view, dialect, zone, table: view.table(table.id) });
    if (at === null) continue;
    const look = new Look(deps, at, db, now, tick);
    await look.closeCalledOff();
    await look.endMemberships();
    await look.endPacks();
    await look.giveFilledBack();
    await look.writeBlocks();
    await look.writeUsed();
    await look.writeUsable();
    await look.moveLists();
  }
  return tick;
}

class Look {
  private readonly store: { db: never; view: SnapshotView; dialect: BookAt['dialect'] };
  constructor(
    private readonly deps: KeepDeps,
    private readonly at: BookAt,
    private readonly db: Db,
    private readonly now: number,
    private readonly tick: KeepTick,
  ) {
    this.store = { db: db as never, view: at.view, dialect: at.dialect };
  }

  /** One write of one row, told as any is; what it is refused by leaves the row alone for an hour, unless it passes. */
  private async write(what: string, table: ResolvedTable, before: Row, values: Row, how: { from?: string; locks?: Parameters<RecordWriteService['update']>[0]['locks']; only?: Row; declared?: WriteContext['declared']; inside?: (trx: Db) => Promise<void>; /** Asked again at once if refused: somebody waits for it. */ again?: boolean } = {}): Promise<boolean> {
    const { at, db, deps } = this;
    const pk = Object.fromEntries(table.primaryKey.map((column) => [column, before[column]]));
    const name = `${what}|${at.connectionId}|${table.id}|${JSON.stringify(pk)}`;
    if (how.again !== true && (LEFT.get(name) ?? 0) > this.now) return false;
    const target: WriteTarget = { ...targetOf(at, db), table };
    const only = Object.entries(how.only ?? {});
    try {
      const outcome = await deps.writes.update({
        target,
        pk,
        before,
        values,
        context: { ...doorContext(at, CONTEXT, 'job', null), ...(how.declared === undefined ? {} : { declared: how.declared }) },
        ...(how.locks === undefined ? {} : { locks: how.locks }),
        refine: (query) => (only.length === 0 ? query : query.where((eb) => eb.and(only.map(([column, value]) => eb(eb.ref(column as never), value === null ? 'is' : '=', value as never))))),
        skipIfNone: true,
        ...(how.inside === undefined ? {} : { inside: how.inside }),
        announce: async () => undefined,
      });
      if (outcome.count === 0 || outcome.after === null) return false;
      await tellBooked(deps, at, { by: 'job' }, { table, action: 'update', before: outcome.before ?? before, after: outcome.after, postings: outcome.postings });
      return true;
    } catch (error) {
      if (isConnectionWideError(error)) throw error;
      // It passes: the next minute looks again.
      if (error instanceof PaymentInFlight || isWriteConflict(error) || (error instanceof AppError && PASSES.has(error.code))) return false;
      if (how.again === true) return false;
      this.tick.refused += 1;
      LEFT.set(name, this.now + LEAVE_ALONE_MS);
      deps.log?.warn({ connectionId: at.connectionId, table: table.id, pk, what, code: (error as { code?: unknown } | null)?.code ?? null, err: error }, 'bookings: a row could not be kept; left alone for an hour');
      return false;
    }
  }

  /** 1. */
  async closeCalledOff(): Promise<void> {
    const { rule } = this.at;
    const { closed } = rule.session;
    const to = rule.state.closed;
    if (closed === undefined || to === undefined) return;
    const called = bookingsWhere(this.at, this.db, (b, s) => [
      sql`${s(closed.column)} in (${sql.join([...closed.in])})`,
      sql`${s(rule.session.starts)} >= ${day(this.now - CLOSED_DAYS * DAY_MS)}`,
      sql`${b(rule.returned.column)} not in (${sql.join([...rule.returned.in])})`,
    ]);
    for await (const rows of called) {
      for (const row of rows) {
        const from = String(row[rule.state.column]);
        if (await this.write('close', this.at.table, row, { [rule.state.column]: to }, { declared: { from, to }, only: { [rule.state.column]: from } })) this.tick.closed += 1;
      }
    }
  }

  /** A booking ahead whose holding is gone: cancelled as in time; past its free moment, late, with everything given back and nothing kept against the person: nothing is left to take back. */
  private async cancelFor(what: string, row: Row, session: Row, again = false): Promise<void> {
    const { rule } = this.at;
    const from = String(row[rule.state.column]);
    const { is } = cancelNow(this.at, row, session, this.now);
    if (is !== 'free' && is !== 'late') return;
    const to = is === 'free' ? rule.state.cancelled : rule.state.late;
    const values = { [rule.state.column]: to, ...(is === 'late' ? { [rule.refilled]: true, ...(rule.excused === undefined ? {} : { [rule.excused.column]: true }) } : {}) };
    if (await this.write(what, this.at.table, row, values, { declared: { from, to }, only: { [rule.state.column]: from }, again })) this.tick.ended += 1;
  }

  private async sessionsOf(rows: readonly Row[]): Promise<Map<string, Row>> {
    const { table, key } = this.at.sessions;
    return new Map((await rowsAmong(this.store, table, key, rows.map((row) => row[this.at.rule.session.column]))).map((row) => [String(row[key]), row]));
  }

  /** The coming bookings paid one way, with their classes, a lot at a time. */
  private async *ahead(way: 'membership' | 'pack'): AsyncGenerator<{ row: Row; session: Row; startsAt: number }[]> {
    const { rule } = this.at;
    const value = rule.way.values[way];
    if (value === undefined) return;
    for await (const rows of bookingsWhere(this.at, this.db, (b, s) => [sql`${s(rule.session.starts)} >= ${day(this.now)}`, sql`${b(rule.way.column)} = ${value}`, sql`${b(rule.state.column)} = ${rule.state.booked}`])) {
      const sessions = await this.sessionsOf(rows);
      yield rows.flatMap((row) => {
        const session = sessions.get(String(row[rule.session.column]));
        const startsAt = session === undefined ? null : ms(session[rule.session.starts]);
        return session === undefined || startsAt === null || startsAt <= this.now ? [] : [{ row, session, startsAt }];
      });
    }
  }

  /** 2. */
  async endMemberships(): Promise<void> {
    const { rule, members } = this.at;
    if (rule.membership === undefined || members === null) return;
    let home: BookHome | null = null;
    for await (const ahead of this.ahead('membership')) {
      home ??= await bookHome(this.deps.meta, this.at, this.db);
      if (home === null) return;
      const column = rule.membership.column;
      const keys = [...new Set(ahead.filter(({ row }) => !empty(row[column])).map(({ row }) => String(row[column])))];
      const known = await membershipsRepo(this.deps.meta).forMembers({ connectionId: this.at.connectionId, appKey: home.appKey, membersTable: members.table.id }, keys);
      for (const { row, session, startsAt } of ahead) {
        const held = known.get(String(row[column])) ?? [];
        if (held.length > 0 && held.every((one) => goneBy(one, startsAt))) await this.cancelFor('membership', row, session);
      }
    }
  }

  /** The packs some bookings used, by booking key. */
  private async packsUsed(rows: readonly Row[]): Promise<Map<string, string>> {
    const codes = this.at.table.table.adjust?.codes;
    if (codes === undefined || rows.length === 0) return new Map();
    const table = this.at.view.table(codes.table).id;
    const found = (
      await sql<{ booking: unknown; pack: unknown }>`select ${sql.ref(codes.via)} as booking, ${sql.ref(codes.voucher)} as pack from ${sql.table(table)}
        where ${sql.ref(codes.via)} in (${sql.join(rows.map((row) => row[this.at.key]))}) and ${sql.ref(codes.voucher)} is not null${codes.removed === undefined ? sql`` : sql` and ${sql.ref(codes.removed)} is null`}`.execute(this.db)
    ).rows;
    return new Map(found.map((one) => [String(one.booking), String(one.pack)]));
  }

  /** The sale each pack came from, by pack key; its line, by the line's key. */
  private async salesOf(packs: readonly string[]): Promise<Map<string, Row>> {
    const sold = this.at.rule.pack?.sold;
    if (sold === undefined || packs.length === 0) return new Map();
    const knows = await this.knows();
    if (knows.packs === null) return new Map();
    const held = await knows.packs.held(this.db, { keys: [], ids: [...new Set(packs)] });
    const lines = this.at.view.table(sold.table);
    const key = lines.primaryKey[0] ?? 'id';
    const mine = held.filter((pack) => pack.sale?.table === knows.refOf(sold.table));
    if (mine.length === 0) return new Map();
    const rows = new Map((await rowsAmong(this.store, lines, key, mine.map((pack) => pack.sale!.row))).map((row) => [String(row[key]), row]));
    return new Map(mine.flatMap((pack) => (rows.has(pack.sale!.row) ? [[pack.id, rows.get(pack.sale!.row)!] as const] : [])));
  }

  private known: Awaited<ReturnType<typeof knowsOf>> | null = null;
  private async knows() {
    return (this.known ??= await knowsOf(this.deps, this.at, this.db, null, CONTEXT));
  }

  private async ordersOf(lines: Iterable<Row>): Promise<Map<string, Row>> {
    const sold = this.at.rule.pack!.sold!;
    const table = this.at.view.table(sold.order.table);
    const key = table.primaryKey[0] ?? 'id';
    const keys = [...lines].map((line) => line[sold.order.column]).filter((value) => !empty(value));
    return new Map((await rowsAmong(this.store, table, key, keys)).map((row) => [String(row[key]), row]));
  }

  /** 3. */
  async endPacks(): Promise<void> {
    const sold = this.at.rule.pack?.sold;
    if (sold === undefined) return;
    for await (const ahead of this.ahead('pack')) {
      const used = await this.packsUsed(ahead.map((one) => one.row));
      const lines = await this.salesOf([...used.values()]);
      const orders = await this.ordersOf(lines.values());
      for (const { row, session } of ahead) {
        const line = lines.get(used.get(String(row[this.at.key])) ?? '');
        const order = line === undefined ? undefined : orders.get(String(line[sold.order.column]));
        if (order !== undefined && this.gone(order)) await this.cancelFor('pack', row, session);
      }
    }
  }

  private gone(order: Row): boolean {
    const { gone } = this.at.rule.pack!.sold!.order;
    return gone.in.some((value) => String(value) === String(order[gone.column]));
  }

  /** 4. */
  async giveFilledBack(): Promise<void> {
    const { rule } = this.at;
    const all = bookingsWhere(this.at, this.db, (b, s) => [
      sql`${b(rule.fills)} is not null`,
      sql`${s(rule.session.starts)} >= ${day(this.now - FILLED_DAYS * DAY_MS)}`,
      sql`${b(rule.fills)} in (select l.${sql.ref(this.at.key)} from ${sql.table(this.at.table.id)} as l where l.${sql.ref(rule.state.column)} = ${rule.state.late} and l.${sql.ref(rule.stands)} = 1)`,
    ]);
    for await (const fillers of all) {
      const sessions = await this.sessionsOf(fillers);
      for (const filler of fillers) {
        const session = sessions.get(String(filler[rule.session.column]));
        // Only one that stands, is paid, and is past taking its place back for nothing.
        if (session === undefined || !standsNow(this.at, filler) || String(filler[rule.state.column]) === rule.state.held) continue;
        if (cancelNow(this.at, filler, session, this.now).is === 'free') continue;
        const [late] = await rowsOf(this.store, this.at.table, [{ column: this.at.key, op: 'eq', value: filler[rule.fills] as never }], 1);
        if (late === undefined || String(late[rule.state.column]) !== rule.state.late || !standsNow(this.at, late)) continue;
        const lock = placesLock(targetOf(this.at, this.db), rule.session.column, String(late[rule.session.column]));
        // (Under the class's lock: the person may be taking it back at this moment.)
        if (await this.write('refill', this.at.table, late, { [rule.refilled]: true }, { only: { [rule.state.column]: rule.state.late, [rule.stands]: 1 }, ...(lock === null ? {} : { locks: [lock] }) })) this.tick.refilled += 1;
      }
    }
    await this.refundFilled();
  }

  /** A single class filled again: its price goes back. Asked for as long as money may still be held, so a refund lost on the way is found. */
  private async refundFilled(): Promise<void> {
    const { rule } = this.at;
    const single = rule.way.values.single;
    if (single === undefined || this.deps.refund === undefined) return;
    const filled = bookingsWhere(this.at, this.db, (b, s) => [
      sql`${b(rule.state.column)} = ${rule.state.late}`,
      sql`${b(rule.way.column)} = ${single}`,
      sql`${b(rule.returned.column)} in (${sql.join([...rule.returned.in])})`,
      sql`${s(rule.session.starts)} >= ${day(this.now - PAID_DAYS * DAY_MS)}`,
    ]);
    for await (const rows of filled) for (const row of rows) await this.deps.refund!({ connectionId: this.at.connectionId, table: this.at.table, row });
  }

  /** 7. Every class ahead, against the spots of its room as they are now. */
  async writeUsable(): Promise<void> {
    const { rule, sessions } = this.at;
    const column = rule.spot?.usable;
    if (column === undefined) return;
    const [key, starts] = [sql.ref(sessions.key), sql.ref(rule.session.starts)];
    let last: unknown = null;
    for (;;) {
      const { rows } = await sql<Row>`select * from ${sql.table(sessions.table.id)} where ${starts} >= ${day(this.now)}${last === null ? sql`` : sql` and ${key} > ${last}`} order by ${key} limit ${sql.lit(PAGE)}`.execute(this.db);
      const ahead = rows.filter((row) => (ms(row[rule.session.starts]) ?? 0) > this.now && holdsAll(row, rule.session.where));
      const spots = await spotsOf(this.at, this.db, ahead);
      for (const [i, row] of ahead.entries()) {
        const found = spots[i] ?? null;
        const wanted = found === null ? null : usableOf(found);
        if (whole(row[column]) !== wanted && (await this.write('usable', sessions.table, row, { [column]: wanted }))) this.tick.usable += 1;
      }
      if (rows.length < PAGE) return;
      last = rows.at(-1)![sessions.key];
    }
  }

  /** 8. Every class ahead that somebody waits for: offers that ended, lists that close, places that freed unheard. */
  async moveLists(): Promise<void> {
    const line = lineOf(this.at);
    if (line === null) return;
    const ahead = await waitedClasses(this.at, line, this.db, this.now);
    // Somebody passed over is asked again when a place frees; a place that stays free, every ten minutes.
    const fresh = new Date(this.now).getUTCMinutes() % 10 !== 0;
    for (const one of ahead.map(String)) {
      try {
        const pass = await moveClass(this.deps, this.at, this.db, one, { fresh });
        this.tick.listed += pass.booked + pass.offered + pass.ended;
      } catch (error) {
        if (isConnectionWideError(error)) throw error;
        // A fault is nobody's turn lost: the next look asks the same person.
        if (!(isWriteConflict(error) || (error instanceof AppError && PASSES.has(error.code)))) this.deps.log?.warn({ connectionId: this.at.connectionId, table: this.at.table.id, session: one, err: error }, 'bookings: a waiting list could not move on; looked at again in a minute');
      }
    }
  }

  /** 5. */
  async writeBlocks(): Promise<void> {
    const { marks } = this.at.rule;
    if (marks === undefined) return;
    const { people } = this.at;
    const table = this.at.view.table(marks.table);
    const [marked, person] = [sql.ref(marks.person), sql.ref(people.key)];
    const recent = await valuesOf(this.db, (after) => sql`select distinct ${marked} as value from ${sql.table(table.id)} where ${sql.ref(marks.at)} >= ${day(this.now - MARK_DAYS * DAY_MS)}${after} order by ${marked} limit ${sql.lit(PAGE)}`, marked);
    const stopped = await valuesOf(this.db, (after) => sql`select ${person} as value from ${sql.table(people.table.id)} where ${sql.ref(marks.until)} >= ${day(this.now)}${after} order by ${person} limit ${sql.lit(PAGE)}`, person);
    for (const key of new Set([...recent, ...stopped].map(String))) {
      const found = await marksOf(this.at, this.db, key, null);
      if (found === null) return;
      const until = blockOf(found.marks, found.rule)?.until ?? null;
      const [row] = await rowsOf(this.store, people.table, [{ column: people.key, op: 'eq', value: key as never }], 1);
      if (row === undefined) continue;
      const was = ms(row[marks.until]);
      // One that is over is left as it was: nobody reads it.
      const wanted = until !== null && until > this.now ? until : null;
      if ((wanted === null && (was === null || was <= this.now)) || (wanted !== null && was !== null && Math.abs(was - wanted) < 1000)) continue;
      if (await this.write('block', people.table, row, { [marks.until]: wanted === null ? null : new Date(wanted).toISOString() })) this.tick.blocks += 1;
    }
  }

  /** 6. */
  async writeUsed(): Promise<void> {
    const { rule } = this.at;
    const sold = rule.pack?.sold;
    const column = sold?.order.used;
    const pack = rule.way.values.pack;
    if (sold === undefined || column === undefined || pack === undefined) return;
    // (Somebody let in is counted before the class begins too.)
    const seen = new Set<string>();
    for await (const recent of bookingsWhere(this.at, this.db, (b, s) => [sql`${b(rule.way.column)} = ${pack}`, sql`${s(rule.session.starts)} >= ${day(this.now - USED_DAYS * DAY_MS)}`, sql`(${s(rule.session.starts)} < ${day(this.now + DAY_MS)}${rule.state.came === undefined ? sql`` : sql` or ${b(rule.state.column)} = ${rule.state.came}`})`])) {
      const lines = await this.salesOf([...new Set((await this.packsUsed(recent)).values())]);
      for (const [key, order] of await this.ordersOf(lines.values())) {
        // Given back already: what was used is settled, and the refund with it.
        if (seen.has(key) || this.gone(order)) continue;
        seen.add(key);
        if (Number(order[column] ?? 0) !== (await usedOf(this.at, this.db, await this.knows(), key, this.now)) && (await this.settleUsed(order))) this.tick.used += 1;
      }
    }
  }

  /** Cancels what is booked ahead with an order's packs; answers how many it found: none is left once it found none. */
  async clearAhead(order: string): Promise<number> {
    const { rule } = this.at;
    const rows = (await usesOf(this.at, this.db, await this.knows(), order)) ?? [];
    const ahead = rows.filter((row) => String(row[rule.state.column]) === rule.state.booked && startOf(row) > this.now);
    const sessions = await this.sessionsOf(ahead);
    for (const { book_starts: _starts, ...row } of ahead) {
      const session = sessions.get(String((row as Row)[rule.session.column]));
      if (session !== undefined) await this.cancelFor('withdraw', row, session, true);
    }
    return ahead.length;
  }

  /** One order's figure as it is now; false: it could not be settled. */
  async settleSaleNow(table: ResolvedTable, key: string): Promise<boolean> {
    const knows = await this.knows();
    const read = async (): Promise<Row | undefined> => (await rowsOf(this.store, table, [{ column: table.primaryKey[0] ?? 'id', op: 'eq', value: key as never }], 1))[0];
    const order = await read();
    if (order === undefined || knows.packs === null || this.at.rule.pack!.sold!.order.used === undefined) return true;
    await this.settleUsed(order);
    const after = await read();
    return after !== undefined && Number(after[this.at.rule.pack!.sold!.order.used!] ?? 0) === (await usedOf(this.at, this.db, knows, key, Date.now()));
  }

  /** How often a figure is worked out anew when it moved between being read and being written. */
  private static readonly ROUNDS = 4;

  /**
   * How many classes of an order's packs are used, written on it: worked out
   * again under the turn every booking with one of them takes, so a class
   * booked or begun at this moment is in it or comes after it.
   */
  async settleUsed(order: Row): Promise<boolean> {
    const sold = this.at.rule.pack!.sold!;
    const table = this.at.view.table(sold.order.table);
    const key = String(order[table.primaryKey[0] ?? 'id']);
    const column = sold.order.used!;
    const lines = await everyRow(this.store, this.at.view.table(sold.table), [{ column: sold.order.column, op: 'eq', value: key as never }]);
    const locks = [...new Set([order[sold.order.buyer], ...lines.map((line) => line[sold.for])].filter((one) => !empty(one)).map(String))].map((one) => personLock(this.at, one));
    for (let round = 1; round <= Look.ROUNDS; round += 1) {
      const knows = await this.knows();
      const used = await usedOf(this.at, this.db, knows, key, Date.now());
      if (used === null) return false;
      const inside = async (trx: Db): Promise<void> => {
        if ((await usedOf(this.at, trx, knows, key, Date.now())) !== used) throw writeConflict();
      };
      if (await this.write('used', table, order, { [column]: used }, { locks, inside })) return true;
    }
    return false;
  }
}

/**
 * How many classes an order's packs were used for: every one that has begun,
 * a late cancel and a missed class too, and every one the person was let in
 * to, whenever it begins.
 */
async function usedOf(at: BookAt, db: Db, knows: BookKnows, order: string, now: number): Promise<number | null> {
  const rows = await usesOf(at, db, knows, order);
  const came = at.rule.state.came;
  return rows === null ? null : rows.filter((row) => (came !== undefined && String(row[at.rule.state.column]) === came) || startOf(row) <= now).length;
}

const startOf = (row: Row): number => ms(row['book_starts']) ?? Infinity;

/** The bookings that keep a use of an order's packs, each once, with when its class begins; null: the add-on cannot be asked. */
async function usesOf(at: BookAt, db: Db, knows: BookKnows, order: string): Promise<Row[] | null> {
  const { rule } = at;
  const sold = rule.pack!.sold!;
  const codes = at.table.table.adjust?.codes;
  if (codes === undefined || knows.packs === null) return null;
  const lines = at.view.table(sold.table);
  const own = await everyRow({ db: db as never, view: at.view, dialect: at.dialect }, lines, [{ column: sold.order.column, op: 'eq', value: order as never }]);
  const packs = own.length === 0 ? [] : await knows.packs.held(db, { keys: [], sold: { table: knows.refOf(sold.table), rows: own.map((row) => String(row[lines.primaryKey[0] ?? 'id'])) } });
  if (packs.length === 0) return [];
  const rows = (
    await sql<Row>`select b.*, s.${sql.ref(rule.session.starts)} as book_starts from ${sql.table(at.table.id)} as b
      inner join ${sql.table(at.view.table(codes.table).id)} as c on c.${sql.ref(codes.via)} = b.${sql.ref(at.key)}
      inner join ${sql.table(at.sessions.table.id)} as s on b.${sql.ref(rule.session.column)} = s.${sql.ref(at.sessions.key)}
      where c.${sql.ref(codes.voucher)} in (${sql.join(packs.map((one) => Number(one.id)))})${codes.removed === undefined ? sql`` : sql` and c.${sql.ref(codes.removed)} is null`}`.execute(db)
  ).rows;
  return [...new Map(rows.filter((row) => wayOf(at, row) === 'pack' && standsNow(at, row)).map((row) => [String(row[at.key]), row])).values()];
}

/** How often the bookings ahead are looked for again when one moved, or its class began, meanwhile. */
const CLEAR_ROUNDS = 6;

/**
 * A WITHDRAWAL FROM A SALE OF PACKS, held from its first look to its last save
 * (`run`). From here on nobody books with a pack of it or takes a late cancel
 * of one back: they wait their turn, and then there is no pack. What is booked
 * ahead is cancelled before anything is counted. Whoever is let in at that very
 * moment holds the booking's own row: they are first, and counted, or find it
 * cancelled. When `run` fails the pack is whole again; what was cancelled stays so.
 *
 * One withdrawal at a time for a business: each keeps a connection while it
 * waits for others. A sale without packs is held alike, with nothing to settle
 * or clear: a second ask tells a withdrawal under way from one left halfway.
 */
export async function holdSale<T>(deps: KeepDeps, input: { connectionId: string; view: SnapshotView; db: Db; dialect: BookAt['dialect']; zone: string; table: ResolvedTable; key: string }, run: (sale: HeldSale | null) => Promise<T>): Promise<T> {
  const ats = input.view.model.tables.flatMap((table) => {
    if (table.book?.pack?.sold?.order.table !== input.table.id) return [];
    const at = bookAt({ connectionId: input.connectionId, view: input.view, dialect: input.dialect, zone: input.zone, table: input.view.table(table.id) });
    return at === null ? [] : [at];
  });
  const tick: KeepTick = { closed: 0, ended: 0, refilled: 0, blocks: 0, used: 0, usable: 0, listed: 0, refused: 0 };
  const looks = () => ats.map((at) => new Look(deps, at, input.db, Date.now(), tick));
  const sale: HeldSale = {
    async settle() {
      for (const look of looks()) if (!(await look.settleSaleNow(input.table, input.key))) throw writeConflict();
    },
    async clear() {
      for (let round = 1; ; round += 1) {
        let left = 0;
        for (const look of looks()) left += await look.clearAhead(input.key);
        if (left === 0) return;
        if (round === CLEAR_ROUNDS) throw writeConflict();
        // One refused in the last instant before its class begins has begun a moment later.
        if (round > 1) await new Promise((resolve) => setTimeout(resolve, 30 * round));
      }
    },
  };
  const one = { name: `!book|withdrawing|${input.connectionId}`, busy: 'CAPACITY_BUSY' as const };
  return holdingNames({ db: input.db, dialect: input.dialect }, [one, ...ats.map((at) => saleLock(at, input.key))], () => run(sale));
}

/** The longest a mark can matter: so many days counted, and so many stopped, at most. */
const MARK_DAYS = 400;

/**
 * Whether a membership is known to give nothing at a class booked with it: it
 * ended, its end is set before then, or the class is in its pause. One behind
 * with a payment, or in doubt, is not: that is for the person to settle. What
 * comes after a pause stands.
 */
export function goneBy(membership: Membership, moment: number): boolean {
  if (membership.status === 'ended') return true;
  if (membership.pauseFrom !== null && moment >= membership.pauseFrom && (membership.pauseUntil === null || moment < membership.pauseUntil)) return true;
  const runsOut = membership.status === 'cancelling' || membership.cancelAtPeriodEnd || (membership.status === 'trialing' && membership.way === 'trial');
  // (A later end asked for: it renews until then.)
  const end = cappedByNotice(membership, membership.endsOn ?? (runsOut ? (membership.paidThrough ?? membership.trialEndsAt) : null));
  return end !== null && moment >= end;
}

/** One class's list moved on by Adminium itself, with what the app's memberships and payments say now; the end of an offer made is looked at when it comes. */
async function moveClass(deps: KeepDeps, at: BookAt, db: Db, session: string, opts: { fresh?: boolean } = {}): Promise<Pass> {
  // A look that costs little first: most classes with a list have no place to give.
  const turn = await turnIn(at, db, session, opts);
  if (!turn) return { booked: 0, offered: 0, passed: 0, ended: 0, next: null };
  const home = await bookHome(deps.meta, at, db);
  const paysOnline = home !== null && (await deps.paysOnline?.({ connectionId: at.connectionId, appKey: home.appKey, tableId: at.table.id })) === true;
  const knows = await knowsOf(deps, at, db, home, CONTEXT, { paysOnline });
  const pass = await moveOn(deps, { at, db, knows, home, context: CONTEXT }, session, opts);
  if (pass.next !== null) await deps.enqueue?.({ ...askList(at.connectionId, at.table.id, session, pass.next), runAt: pass.next + 500 });
  return pass;
}

/**
 * These looks go before what waits in the queue. There are few: one a minute
 * for a connection, and one for a class somebody waits for as its place frees;
 * each is short. Behind three hundred mails a class called off, a pack's used
 * classes and a freed place would wait for minutes.
 */
const BEFORE_MAIL = 1;

const listPayload = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(256), session: z.string().min(1).max(200) }).strict();
/** One look a class and second: an event while a look runs is a look of its own, never lost in it. */
const askList = (connectionId: string, table: string, session: string, at: number = Date.now()): EnqueueJobInput => ({
  kind: BOOK_LIST_JOB,
  payload: { connectionId, table, session },
  dedupeKey: `${BOOK_LIST_JOB}:${connectionId}:${session}:${String(Math.floor(at / 1000))}`,
  maxAttempts: 3,
  priority: BEFORE_MAIL,
});

const payloadSchema = z.object({ connectionId: z.string().min(1).max(64) }).strict();

export function registerBookKeepHandler(registry: JobRegistry, deps: KeepDeps): void {
  registry.registerJobHandler(BOOK_KEEP_JOB, payloadSchema, async (payload) => ({ ...(await keepBookings(deps, payload.connectionId)) }), { internal: true });
  registry.registerJobHandler(
    BOOK_LIST_JOB,
    listPayload,
    async (payload) => {
      const view = await deps.viewFor(payload.connectionId);
      const table = view?.model.tables.find((one) => one.id === payload.table && one.book?.list !== undefined);
      if (view === null || table === undefined) return {};
      const { db, dialect } = await deps.manager.data(payload.connectionId);
      const at = bookAt({ connectionId: payload.connectionId, view, dialect, zone: await deps.zoneOf(payload.connectionId), table: view.table(table.id) });
      return at === null ? {} : { ...(await moveClass(deps, at, db, payload.session)) };
    },
    { internal: true },
  );
}

const ask = (connectionId: string): EnqueueJobInput => ({ kind: BOOK_KEEP_JOB, payload: { connectionId }, dedupeKey: `${BOOK_KEEP_JOB}:${connectionId}`, maxAttempts: 1, priority: BEFORE_MAIL });

/** Once a minute: a look for each connection that keeps bookings. */
export async function enqueueBookKeep(deps: Pick<KeepDeps, 'manager' | 'viewFor'> & { enqueue: (input: EnqueueJobInput) => Promise<unknown> }): Promise<number> {
  let queued = 0;
  for (const connection of await deps.manager.connections.list()) {
    if (connection.disabled) continue;
    const view = await deps.viewFor(connection.id).catch(() => null);
    if (view === null || !view.model.tables.some((table) => table.book !== undefined)) continue;
    await deps.enqueue(ask(connection.id));
    queued += 1;
  }
  return queued;
}

/**
 * The class a write may have freed a place in: a booking that takes none any
 * more or whose payment came, a class with another size, time, room or state,
 * an offer given up. A booking made, somebody marked as there, or a figure of the
 * class that followed its bookings frees nothing.
 */
export function freedIn(event: Pick<RecordWriteEvent, 'table' | 'action' | 'before' | 'after' | 'cause'>, bookings: EffectiveTable, classes: string | undefined, rule: Book): string | null {
  const { before, after } = event;
  const list = rule.list!;
  const { session } = rule;
  const of = (row: typeof after, column: string): string | null => (row === null || row === undefined || row[column] === null || row[column] === undefined ? null : String(row[column]));
  if (event.action !== 'update' || before === null || after === null) return null;
  if (event.table.id === classes) {
    if (event.cause === 'settled') return null;
    const size = bookLimit(bookings.capacityRules as unknown, session.column)?.size;
    const read = [size, session.starts, session.ends, session.online, session.cancelUntil, ...session.where.map((one) => one.column), list.on, list.cutoff, rule.spot?.session];
    return read.some((column) => column !== undefined && of(before, column) !== of(after, column)) ? of(after, event.table.primaryKey[0] ?? 'id') : null;
  }
  if (event.table.id === bookings.id) {
    const [was, is] = [of(before, rule.state.column), of(after, rule.state.column)];
    if (was === null || was === is) return null;
    const takes = bookLimit(bookings.capacityRules as unknown, session.column)?.takes ?? [];
    return was === rule.state.held || (takes.includes(was) && (is === null || !takes.includes(is))) ? of(before, session.column) : null;
  }
  if (event.table.id === list.table && of(before, list.state.column) === list.state.offered && of(after, list.state.column) !== list.state.offered) return of(before, list.session);
  return null;
}

/** Hears a class, a booking, a spot, a mark or a sale change, and looks at once instead of within the minute. Never throws. */
export function createBookKeepWatch(deps: Pick<KeepDeps, 'viewFor' | 'manager'> & { enqueue: (input: EnqueueJobInput) => Promise<unknown> }) {
  return {
    /** A membership ended, or a pause was booked (`memberships/changes.ts`): what was booked with it past then is looked at. Heard twice, it finds nothing the second time. */
    async onMembershipChange(change: { connectionId: string }): Promise<void> {
      const view = await deps.viewFor(change.connectionId);
      if (view?.model.tables.some((table) => table.book?.membership !== undefined) === true) await deps.enqueue(ask(change.connectionId));
    },
    async onRecordEvent(event: RecordWriteEvent): Promise<void> {
      try {
        const lists: { table: string; session: string }[] = [];
        const view = await deps.viewFor(event.connectionId);
        const atOf = async (table: string) => {
          const { db, dialect } = await deps.manager.data(event.connectionId);
          // (No day is read here, so no clock.)
          return { db, at: bookAt({ connectionId: event.connectionId, view: view!, dialect, zone: 'UTC', table: view!.table(table) }) };
        };
        const spots: string[] = [];
        const heard = view?.model.tables.some((table) => {
          const rule = table.book;
          if (rule === undefined) return false;
          const classes = view.model.relations.find((one) => one.through === null && one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === rule.session.column)?.to.tableId;
          const session = rule.list === undefined ? null : freedIn(event, table, classes, rule);
          if (session !== null) lists.push({ table: table.id, session });
          const ofSpots = rule.spot !== undefined && [rule.spot.table, rule.spot.out?.table, rule.spot.asked.table].includes(event.table.id);
          if (ofSpots && rule.list !== undefined) spots.push(table.id);
          return (ofSpots && rule.spot?.usable !== undefined) || [table.id, classes, rule.marks?.table, rule.pack?.sold?.order.table].includes(event.table.id);
        });
        if (heard === true) await deps.enqueue(ask(event.connectionId));
        for (const { table, session } of lists) {
          const { db, at } = await atOf(table);
          // Nobody waits: nothing to look at.
          if (at !== null && (await anybodyWaits(at, db, session))) await deps.enqueue(askList(event.connectionId, table, session));
        }
        // A spot is back: each class of its room that somebody waits for.
        for (const table of spots) {
          const { db, at } = await atOf(table);
          const line = at === null ? null : lineOf(at);
          const rooms = at === null || line === null ? [] : await roomsIn(at, db, event);
          if (rooms.length > 0) for (const session of await waitedClasses(at!, line!, db, Date.now(), rooms)) await deps.enqueue(askList(event.connectionId, table, String(session)));
        }
      } catch {
        // The minute's own look finds it.
      }
    },
  };
}
