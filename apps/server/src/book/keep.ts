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
 *  7. the waiting lists move on (`list.ts`): each class's at once when a place
 *     frees, and every one that has something to do once a minute.
 *
 * Every step is looked up from the rows as they stand, so one lost on the way
 * (a crash, an event never heard) is found by the next look, and one done
 * twice changes nothing. Each write is a save of its own, under the locks the
 * door takes for the same change.
 */
import { bookLimit, type Book } from '@adminium/manifest';
import { membershipsRepo, type EnqueueJobInput, type Membership, type MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import { rehashSampleRow } from '../apps/sample-data.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { EffectiveTable } from '../connections/effective-schema.js';
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import { placesLock } from '../crud/capacity/judge.js';
import { isWriteConflict } from '../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { PaymentInFlight } from '../crud/states.js';
import type { RecordWriteService, WriteContext, WriteTarget } from '../crud/write-service.js';
import { AppError, isConnectionWideError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import { rowsOf } from '../public-api/enrol.js';
import { blockOf, DAY_MS } from './calendar.js';
import { cancelNow } from './cancel.js';
import { bookAt, standsNow, type BookAt } from './at.js';
import { marksOf, wayOf } from './facts.js';
import { bookHome, knowsOf } from './home.js';
import { lineOf } from './line.js';
import { anybodyWaits, moveOn, turnIn, type Pass } from './list.js';
import { doorContext, targetOf } from './place.js';
import { tellBooked } from './tell.js';

export const BOOK_KEEP_JOB = 'app.bookings';
export const BOOK_LIST_JOB = 'app.booking-list';
export const BOOK_KEEP_SCHEDULE_NAME = 'app-bookings';
export const BOOK_KEEP_JITTER_MS = 10_000;

/** How many rows one look changes, a connection. */
const MOST = 500;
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
  listed: number;
  refused: number;
}

const CONTEXT: WriteContext = { origin: 'automation', hops: 0, actor: { id: null, label: 'Bookings', kind: 'system' }, request: null };
const ms = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;
const empty = (value: unknown): boolean => value === null || value === undefined || value === '';
const day = (at: number): string => new Date(at).toISOString().slice(0, 10);

/** Rows left alone until a moment, by what was tried on them: kept in memory, a restart asks once more. */
const LEFT = new Map<string, number>();

/** Bookings joined with their class: every condition is on indexed or bounded columns. */
async function bookingsWhere(at: BookAt, db: Db, where: (b: (column: string) => ReturnType<typeof sql.ref>, s: (column: string) => ReturnType<typeof sql.ref>) => ReturnType<typeof sql>[], order: 'asc' | 'desc' = 'asc'): Promise<Row[]> {
  const b = (column: string) => sql.ref(`b.${column}`);
  const s = (column: string) => sql.ref(`s.${column}`);
  return (
    await sql<Row>`select b.* from ${sql.table(at.table.id)} as b
      inner join ${sql.table(at.sessions.table.id)} as s on ${b(at.rule.session.column)} = ${s(at.sessions.key)}
      where ${sql.join(where(b, s), sql` and `)}
      order by ${b(at.key)} ${sql.raw(order)} limit ${sql.lit(MOST)}`.execute(db)
  ).rows;
}

/** One minute's look at every booking table of a connection. */
export async function keepBookings(deps: KeepDeps, connectionId: string, now: number = Date.now()): Promise<KeepTick> {
  const tick: KeepTick = { closed: 0, ended: 0, refilled: 0, blocks: 0, used: 0, listed: 0, refused: 0 };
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
  private async write(what: string, table: ResolvedTable, before: Row, values: Row, how: { from?: string; locks?: Parameters<RecordWriteService['update']>[0]['locks']; only?: Row; declared?: WriteContext['declared'] } = {}): Promise<boolean> {
    const { at, db, deps } = this;
    const pk = Object.fromEntries(table.primaryKey.map((column) => [column, before[column]]));
    const name = `${what}|${at.connectionId}|${table.id}|${JSON.stringify(pk)}`;
    if ((LEFT.get(name) ?? 0) > this.now) return false;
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
        announce: async () => undefined,
      });
      if (outcome.count === 0 || outcome.after === null) return false;
      await tellBooked(deps, at, { by: 'job' }, { table, action: 'update', before, after: outcome.after, postings: outcome.postings });
      await rehashSampleRow(deps.meta, { ...target, table }, pk).catch(() => undefined);
      return true;
    } catch (error) {
      if (isConnectionWideError(error)) throw error;
      // It passes: the next minute looks again.
      if (error instanceof PaymentInFlight || isWriteConflict(error) || (error instanceof AppError && PASSES.has(error.code))) return false;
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
    const rows = await bookingsWhere(this.at, this.db, (b, s) => [
      sql`${s(closed.column)} in (${sql.join([...closed.in])})`,
      sql`${s(rule.session.starts)} >= ${day(this.now - CLOSED_DAYS * DAY_MS)}`,
      sql`${b(rule.returned.column)} not in (${sql.join([...rule.returned.in])})`,
    ]);
    for (const row of rows) {
      const from = String(row[rule.state.column]);
      if (await this.write('close', this.at.table, row, { [rule.state.column]: to }, { declared: { from, to }, only: { [rule.state.column]: from } })) this.tick.closed += 1;
    }
  }

  /** A booking ahead whose holding is gone: cancelled as in time; past its free moment, late with nothing kept against the person. */
  private async cancelFor(what: string, row: Row, session: Row): Promise<void> {
    const { rule } = this.at;
    const from = String(row[rule.state.column]);
    const { is } = cancelNow(this.at, row, session, this.now);
    if (is !== 'free' && is !== 'late') return;
    if (is === 'late' && rule.excused === undefined) return;
    const to = is === 'free' ? rule.state.cancelled : rule.state.late;
    const values = { [rule.state.column]: to, ...(is === 'late' ? { [rule.excused!.column]: true } : {}) };
    if (await this.write(what, this.at.table, row, values, { declared: { from, to }, only: { [rule.state.column]: from } })) this.tick.ended += 1;
  }

  private async sessionsOf(rows: readonly Row[]): Promise<Map<string, Row>> {
    const keys = [...new Set(rows.map((row) => row[this.at.rule.session.column]))];
    if (keys.length === 0) return new Map();
    return new Map((await rowsOf(this.store, this.at.sessions.table, [{ column: this.at.sessions.key, op: 'in', value: keys as never }], MOST)).map((row) => [String(row[this.at.sessions.key]), row]));
  }

  /** The coming bookings paid one way, with their classes. */
  private async ahead(way: 'membership' | 'pack'): Promise<{ row: Row; session: Row; startsAt: number }[]> {
    const { rule } = this.at;
    const value = rule.way.values[way];
    if (value === undefined) return [];
    const rows = await bookingsWhere(this.at, this.db, (b, s) => [sql`${s(rule.session.starts)} >= ${day(this.now)}`, sql`${b(rule.way.column)} = ${value}`, sql`${b(rule.state.column)} = ${rule.state.booked}`]);
    const sessions = await this.sessionsOf(rows);
    return rows.flatMap((row) => {
      const session = sessions.get(String(row[rule.session.column]));
      const startsAt = session === undefined ? null : ms(session[rule.session.starts]);
      return session === undefined || startsAt === null || startsAt <= this.now ? [] : [{ row, session, startsAt }];
    });
  }

  /** 2. */
  async endMemberships(): Promise<void> {
    const { rule, members } = this.at;
    if (rule.membership === undefined || members === null) return;
    const ahead = await this.ahead('membership');
    if (ahead.length === 0) return;
    const home = await bookHome(this.deps.meta, this.at, this.db);
    if (home === null) return;
    const repo = membershipsRepo(this.deps.meta);
    const known = new Map<string, Membership[]>();
    for (const { row, session, startsAt } of ahead) {
      const member = row[rule.membership.column];
      if (empty(member)) continue;
      const key = String(member);
      if (!known.has(key)) known.set(key, await repo.forMember({ connectionId: this.at.connectionId, appKey: home.appKey, membersTable: members.table.id }, key));
      const held = known.get(key)!;
      if (held.length > 0 && held.every((one) => goneBy(one, startsAt))) await this.cancelFor('membership', row, session);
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
    const rows = new Map((await rowsOf(this.store, lines, [{ column: key, op: 'in', value: [...new Set(mine.map((pack) => pack.sale!.row))] as never }], MOST)).map((row) => [String(row[key]), row]));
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
    const keys = [...new Set([...lines].map((line) => line[sold.order.column]).filter((value) => !empty(value)))];
    if (keys.length === 0) return new Map();
    return new Map((await rowsOf(this.store, table, [{ column: key, op: 'in', value: keys as never }], MOST)).map((row) => [String(row[key]), row]));
  }

  /** 3. */
  async endPacks(): Promise<void> {
    const sold = this.at.rule.pack?.sold;
    if (sold === undefined) return;
    const ahead = await this.ahead('pack');
    const used = await this.packsUsed(ahead.map((one) => one.row));
    const lines = await this.salesOf([...used.values()]);
    const orders = await this.ordersOf(lines.values());
    for (const { row, session } of ahead) {
      const line = lines.get(used.get(String(row[this.at.key])) ?? '');
      const order = line === undefined ? undefined : orders.get(String(line[sold.order.column]));
      if (order !== undefined && this.gone(order)) await this.cancelFor('pack', row, session);
    }
  }

  private gone(order: Row): boolean {
    const { gone } = this.at.rule.pack!.sold!.order;
    return gone.in.some((value) => String(value) === String(order[gone.column]));
  }

  /** 4. */
  async giveFilledBack(): Promise<void> {
    const { rule } = this.at;
    const fillers = await bookingsWhere(this.at, this.db, (b, s) => [
      sql`${b(rule.fills)} is not null`,
      sql`${s(rule.session.starts)} >= ${day(this.now - FILLED_DAYS * DAY_MS)}`,
      sql`${b(rule.fills)} in (select l.${sql.ref(this.at.key)} from ${sql.table(this.at.table.id)} as l where l.${sql.ref(rule.state.column)} = ${rule.state.late} and l.${sql.ref(rule.stands)} = 1)`,
    ]);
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
    await this.refundFilled();
  }

  /** A single class filled again: its price goes back. Asked for as long as money may still be held, so a refund lost on the way is found. */
  private async refundFilled(): Promise<void> {
    const { rule } = this.at;
    const single = rule.way.values.single;
    if (single === undefined || this.deps.refund === undefined) return;
    const rows = await bookingsWhere(this.at, this.db, (b, s) => [
      sql`${b(rule.state.column)} = ${rule.state.late}`,
      sql`${b(rule.way.column)} = ${single}`,
      sql`${b(rule.returned.column)} in (${sql.join([...rule.returned.in])})`,
      sql`${s(rule.session.starts)} >= ${day(this.now - PAID_DAYS * DAY_MS)}`,
    ]);
    for (const row of rows) await this.deps.refund({ connectionId: this.at.connectionId, table: this.at.table, row });
  }

  /** 7. Every class ahead that somebody waits for: offers that ended, lists that close, places that freed unheard. */
  async moveLists(): Promise<void> {
    const line = lineOf(this.at);
    if (line === null) return;
    const { rule } = line;
    const { session } = this.at.rule;
    const ahead = (
      await sql<{ session: unknown }>`select distinct l.${sql.ref(rule.session)} as session from ${sql.table(line.table.id)} as l
        inner join ${sql.table(this.at.sessions.table.id)} as s on l.${sql.ref(rule.session)} = s.${sql.ref(this.at.sessions.key)}
        where l.${sql.ref(rule.state.column)} in (${rule.state.waiting}, ${rule.state.offered}) and s.${sql.ref(session.starts)} >= ${day(this.now - DAY_MS)} limit ${sql.lit(MOST)}`.execute(this.db)
    ).rows;
    // Somebody passed over is asked again when a place frees; a place that stays free, every ten minutes.
    const fresh = new Date(this.now).getUTCMinutes() % 10 !== 0;
    for (const one of ahead) {
      try {
        const pass = await moveClass(this.deps, this.at, this.db, String(one.session), { fresh });
        this.tick.listed += pass.booked + pass.offered + pass.ended;
      } catch (error) {
        if (isConnectionWideError(error)) throw error;
        // A fault is nobody's turn lost: the next look asks the same person.
        if (!(isWriteConflict(error) || (error instanceof AppError && PASSES.has(error.code)))) this.deps.log?.warn({ connectionId: this.at.connectionId, table: this.at.table.id, session: String(one.session), err: error }, 'bookings: a waiting list could not move on; looked at again in a minute');
      }
    }
  }

  /** 5. */
  async writeBlocks(): Promise<void> {
    const { marks } = this.at.rule;
    if (marks === undefined) return;
    const { people } = this.at;
    const table = this.at.view.table(marks.table);
    const recent = (
      await sql<{ person: unknown }>`select distinct ${sql.ref(marks.person)} as person from ${sql.table(table.id)} where ${sql.ref(marks.at)} >= ${day(this.now - MARK_DAYS * DAY_MS)} limit ${sql.lit(MOST)}`.execute(this.db)
    ).rows.map((row) => row.person);
    const stopped = (
      await sql<{ person: unknown }>`select ${sql.ref(people.key)} as person from ${sql.table(people.table.id)} where ${sql.ref(marks.until)} >= ${day(this.now)} limit ${sql.lit(MOST)}`.execute(this.db)
    ).rows.map((row) => row.person);
    for (const key of new Set([...recent, ...stopped].map(String))) {
      const found = await marksOf(this.at, this.db, key, null);
      if (found === null) return;
      const until = blockOf(found.marks, found.rule)?.until ?? null;
      const [person] = await rowsOf(this.store, people.table, [{ column: people.key, op: 'eq', value: key as never }], 1);
      if (person === undefined) continue;
      const was = ms(person[marks.until]);
      // One that is over is left as it was: nobody reads it.
      const wanted = until !== null && until > this.now ? until : null;
      if ((wanted === null && (was === null || was <= this.now)) || (wanted !== null && was !== null && Math.abs(was - wanted) < 1000)) continue;
      if (await this.write('block', people.table, person, { [marks.until]: wanted === null ? null : new Date(wanted).toISOString() })) this.tick.blocks += 1;
    }
  }

  /** 6. */
  async writeUsed(): Promise<void> {
    const { rule } = this.at;
    const sold = rule.pack?.sold;
    const column = sold?.order.used;
    const pack = rule.way.values.pack;
    if (sold === undefined || column === undefined || pack === undefined) return;
    const recent = await bookingsWhere(
      this.at,
      this.db,
      (b, s) => [sql`${b(rule.way.column)} = ${pack}`, sql`${s(rule.session.starts)} >= ${day(this.now - USED_DAYS * DAY_MS)}`, sql`${s(rule.session.starts)} < ${day(this.now + DAY_MS)}`],
      'desc',
    );
    const touched = await this.salesOf([...new Set((await this.packsUsed(recent)).values())]);
    const orders = await this.ordersOf(touched.values());
    for (const [key, order] of orders) {
      // Given back already: what was used is settled, and the refund with it.
      if (this.gone(order)) continue;
      const used = await this.usedOf(key);
      if (used === null || Number(order[column] ?? 0) === used) continue;
      if (await this.write('used', this.at.view.table(sold.order.table), order, { [column]: used })) this.tick.used += 1;
    }
  }

  /** How many classes that have begun an order's packs were used for: a late cancel and a missed class are used too. */
  async usedOf(order: string): Promise<number | null> {
    const { rule } = this.at;
    const sold = rule.pack!.sold!;
    const codes = this.at.table.table.adjust?.codes;
    const knows = await this.knows();
    if (codes === undefined || knows.packs === null) return null;
    const lines = this.at.view.table(sold.table);
    const lineKey = lines.primaryKey[0] ?? 'id';
    const own = await rowsOf(this.store, lines, [{ column: sold.order.column, op: 'eq', value: order as never }], 200);
    const packs = own.length === 0 ? [] : await knows.packs.held(this.db, { keys: [], sold: { table: knows.refOf(sold.table), rows: own.map((row) => String(row[lineKey])) } });
    if (packs.length === 0) return 0;
    const rows = (
      await sql<Row>`select b.*, s.${sql.ref(rule.session.starts)} as book_starts from ${sql.table(this.at.table.id)} as b
        inner join ${sql.table(this.at.view.table(codes.table).id)} as c on c.${sql.ref(codes.via)} = b.${sql.ref(this.at.key)}
        inner join ${sql.table(this.at.sessions.table.id)} as s on b.${sql.ref(rule.session.column)} = s.${sql.ref(this.at.sessions.key)}
        where c.${sql.ref(codes.voucher)} in (${sql.join(packs.map((one) => Number(one.id)))})${codes.removed === undefined ? sql`` : sql` and c.${sql.ref(codes.removed)} is null`}`.execute(this.db)
    ).rows;
    return new Set(rows.filter((row) => wayOf(this.at, row) === 'pack' && standsNow(this.at, row) && (ms(row['book_starts']) ?? Infinity) <= this.now).map((row) => String(row[this.at.key]))).size;
  }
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
  const end = membership.endsOn ?? (runsOut ? (membership.paidThrough ?? membership.trialEndsAt) : null);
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

/** What waits in the queue goes before these looks: a mail never stands behind a hundred classes. */
const AFTER_MAIL = -1;

const listPayload = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(256), session: z.string().min(1).max(200) }).strict();
/** One look a class and second: an event while a look runs is a look of its own, never lost in it. */
const askList = (connectionId: string, table: string, session: string, at: number = Date.now()): EnqueueJobInput => ({
  kind: BOOK_LIST_JOB,
  payload: { connectionId, table, session },
  dedupeKey: `${BOOK_LIST_JOB}:${connectionId}:${session}:${String(Math.floor(at / 1000))}`,
  maxAttempts: 3,
  priority: AFTER_MAIL,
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

const ask = (connectionId: string): EnqueueJobInput => ({ kind: BOOK_KEEP_JOB, payload: { connectionId }, dedupeKey: `${BOOK_KEEP_JOB}:${connectionId}`, maxAttempts: 1, priority: AFTER_MAIL });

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
 * more or whose payment came, a class with another size, time or state, an
 * offer given up. A booking made, somebody marked as there, or a figure of the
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
    const read = [size, session.starts, session.ends, session.online, session.cancelUntil, ...session.where.map((one) => one.column), list.on, list.cutoff];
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

/** Hears a class, a booking, a mark or a sale change, and looks at once instead of within the minute. Never throws. */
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
        const heard = view?.model.tables.some((table) => {
          const rule = table.book;
          if (rule === undefined) return false;
          const classes = view.model.relations.find((one) => one.through === null && one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === rule.session.column)?.to.tableId;
          const session = rule.list === undefined ? null : freedIn(event, table, classes, rule);
          if (session !== null) lists.push({ table: table.id, session });
          return [table.id, classes, rule.marks?.table, rule.pack?.sold?.order.table].includes(event.table.id);
        });
        if (heard === true) await deps.enqueue(ask(event.connectionId));
        for (const { table, session } of lists) {
          const { db, dialect } = await deps.manager.data(event.connectionId);
          const at = bookAt({ connectionId: event.connectionId, view: view!, dialect, zone: 'UTC', table: view!.table(table) });
          // Nobody waits: nothing to look at.
          if (at !== null && (await anybodyWaits(at, db, session))) await deps.enqueue(askList(event.connectionId, table, session));
        }
      } catch {
        // The minute's own look finds it.
      }
    },
  };
}
