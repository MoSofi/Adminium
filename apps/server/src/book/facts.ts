// SPDX-License-Identifier: MIT
/**
 * THE ROWS A BOOKING IS JUDGED BY (`judge.ts`), read on the handle given: the
 * pool for an answer, and the save's own transaction under its locks. Inside a
 * transaction nothing here reads the business's database any other way — on
 * SQLite a second read would wait for the first for ever.
 *
 * WHOSE A HOLDING IS is settled here, from records no browser writes:
 *  - a membership by its MEMBER, in Adminium's own record (`memberships/who.ts`);
 *  - a pack by the customer key the add-on keeps of its holder, and by the
 *    sale's own line, which says for whom alone it was bought. A pack sold
 *    for somebody is spent for them, by them or a guardian of theirs, whoever
 *    holds it; one sold for anybody else is not listed at all.
 */
import type { Dialect } from '@adminium/engine';
import { bookLimit, type Book, type BookWay } from '@adminium/manifest';
import type { Membership, MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { Reads } from '../crud/capacity/count.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import type { BookedPacks } from '../crud/write-service.js';
import { booleanOf } from '../crud/write-values.js';
import { isCurrent } from '../memberships/states.js';
import { coversMoment, heldNow, payerOf, scheduledFor } from '../memberships/who.js';
import { termStart } from '../memberships/terms.js';
import type { CustomerKeyOf } from '../public-api/customer-key.js';
import { conditionFilter, holdsAll, rowsOf, type EnrolCondition } from '../public-api/enrol.js';
import { ageOn, minorNow, type MinorSpec } from '../public-api/minors.js';
import type { RecordFilter } from '../crud/filters.js';
import { lineOf, openOffers } from './line.js';
import { addDays, blockOf, dayAt, dayStarts, monthFrom, weekOf, type Days, type Mark } from './calendar.js';
import type { BookFacts, HeldMembership, HeldPack, Limit, OwnBooking } from './judge.js';

type Db = Kysely<SourceDatabase>;

/** Where a table is booked: its rule, and its tables as they are in this database. */
export interface BookAt {
  connectionId: string;
  view: SnapshotView;
  dialect: Dialect;
  zone: string;
  table: ResolvedTable;
  rule: Book;
  /** The tables the bookings' own links name, each with its key column. */
  sessions: { table: ResolvedTable; key: string };
  people: { table: ResolvedTable; key: string };
  members: { table: ResolvedTable; key: string } | null;
  /** The bookings' key column. */
  key: string;
  /** How many places a class has, and the states that take one. */
  limit: { size: string; takes: ReadonlySet<string> };
}

/** What a booking is judged with that is no row of the business's. */
export interface BookKnows {
  meta: MetaDb;
  /** The app whose memberships count; null: none do. */
  appKey: string | null;
  /** How the app tells a minor; null: nobody is one. */
  minor: MinorSpec | null;
  /** The add-on that keeps packs, looked up outside any transaction; null: no pack pays. */
  packs: BookedPacks | null;
  customerKey: CustomerKeyOf | undefined;
  /** How the app's tables are named in the add-on's rows. */
  refOf: (tableId: string) => string;
  /** Whether a test membership counts: for the person rehearsing alone. */
  rehearsing: boolean;
  paysOnline: boolean;
}

export interface BookFor {
  session: string;
  person: string;
  /** Who books: the person, or a guardian of theirs. The caller has settled that already. */
  caller: string;
}

/** Which packs do not pay for this class, by the add-on's own answer: asked before the save, and handed to it. */
export type PackAnswers = ReadonlyMap<string, { reason: Exclude<HeldPack['reason'], null>; from: string | null }>;

/** What was read, for whoever writes or answers. */
export interface BookRead {
  facts: BookFacts;
  session: Row;
  person: Row;
  caller: Row;
  /** The person's standing booking of this class, whole. */
  own: Row | null;
  /** The customer key of each holder a listed pack has, by who they are. */
  holders: ReadonlyMap<string, string>;
}

/** The table a one-column link names, with the column it points at. */
function linked(view: SnapshotView, from: ResolvedTable, column: string): { table: ResolvedTable; key: string } | null {
  const relation = view.model?.relations?.find((r) => r.through === null && r.from.tableId === from.id && r.from.columns.length === 1 && r.from.columns[0] === column && r.to.columns.length === 1);
  if (relation === undefined) return null;
  const table = view.linkTable(relation.to.tableId);
  return table === null ? null : { table, key: relation.to.columns[0]! };
}

/** A table's booking rule with its tables found; null when it has none, or a table it needs is gone from the schema. */
export function bookAt(input: { connectionId: string; view: SnapshotView; dialect: Dialect; zone: string; table: ResolvedTable }): BookAt | null {
  const rule = input.table.table.book;
  if (rule === undefined || input.table.primaryKey.length !== 1) return null;
  const sessions = linked(input.view, input.table, rule.session.column);
  const people = linked(input.view, input.table, rule.person.column);
  const limit = bookLimit(input.table.table.capacityRules as unknown, rule.session.column);
  if (sessions === null || people === null || limit === null) return null;
  return {
    ...input,
    rule,
    sessions,
    people,
    members: rule.membership === undefined ? null : linked(input.view, input.table, rule.membership.column),
    key: input.table.primaryKey[0]!,
    limit: { size: limit.size, takes: new Set(limit.takes) },
  };
}

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';
const text = (value: unknown): string | null => (empty(value) ? null : String(value));
const ms = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;
const whole = (value: unknown): number | null => (empty(value) || !Number.isFinite(Number(value)) ? null : Math.trunc(Number(value)));
const eq = (column: string, value: unknown): RecordFilter => ({ column, op: 'eq', value: value as never });
const among = (column: string, list: readonly unknown[]): RecordFilter => ({ column, op: 'in', value: [...list] as never });

/** The most rows one list is read to: past it a class or a person is refused by what was read, never let in by what was not. */
const ROWS_MOST = 2000;

export const standsNow = (at: BookAt, row: Row): boolean => !at.rule.returned.in.some((value) => String(value) === String(row[at.rule.returned.column]));
export const takesPlace = (at: BookAt, row: Row): boolean => at.limit.takes.has(String(row[at.rule.state.column]));
export function wayOf(at: BookAt, row: Row): BookWay | null {
  const found = Object.entries(at.rule.way.values).find(([, value]) => String(value) === String(row[at.rule.way.column]));
  return found === undefined ? null : (found[0] as BookWay);
}

/** Bookings joined with their class's times, wide of the days asked: the caller judges each on the business's clock. */
async function withTimes(at: BookAt, db: Db, on: { column: string; values: readonly unknown[] }, days: Days): Promise<{ row: Row; startsAt: number; endsAt: number }[]> {
  if (on.values.length === 0) return [];
  const { session } = at.rule;
  const [b, s] = ['b', 's'];
  const rows = (
    await sql<Row>`select ${sql.ref(b)}.*, ${sql.ref(`${s}.${session.starts}`)} as book_starts, ${sql.ref(`${s}.${session.ends}`)} as book_ends
      from ${sql.table(at.table.id)} as ${sql.ref(b)} inner join ${sql.table(at.sessions.table.id)} as ${sql.ref(s)} on ${sql.ref(`${b}.${session.column}`)} = ${sql.ref(`${s}.${at.sessions.key}`)}
      where ${sql.ref(`${b}.${on.column}`)} in (${sql.join(on.values)})
        and ${sql.ref(`${s}.${session.starts}`)} >= ${addDays(days.from, -2)} and ${sql.ref(`${s}.${session.starts}`)} < ${addDays(days.to, 2)}
      limit ${sql.lit(ROWS_MOST)}`.execute(db)
  ).rows;
  return rows.flatMap((row) => {
    const [startsAt, endsAt] = [ms(row['book_starts']), ms(row['book_ends'])];
    return startsAt === null || endsAt === null ? [] : [{ row, startsAt, endsAt }];
  });
}

/** The marks that stand against a person, newest last; one booking's left out. */
export async function marksOf(at: BookAt, db: Db, person: string, without: string | null): Promise<{ marks: Mark[]; rule: { most: number; days: number; block: number } } | null> {
  const marks = at.rule.marks;
  if (marks === undefined) return null;
  const table = at.view.table(marks.table);
  const reads = new Reads(db);
  const [most, days, block] = [await reads.number(marks.most), await reads.number(marks.days), await reads.number(marks.block)];
  if (most === null || days === null || block === null) return null;
  const key = table.primaryKey[0] ?? 'id';
  const rows = await rowsOf({ db: db as never, view: at.view, dialect: at.dialect }, table, [eq(marks.person, person), ...marks.where.map(conditionFilter)], ROWS_MOST);
  return {
    rule: { most, days, block },
    marks: rows.flatMap((row) => {
      const made = ms(row[marks.at]);
      return made === null || (without !== null && String(row[marks.booking]) === without) ? [] : [{ key: String(row[key]), at: made }];
    }),
  };
}

/** Whether somebody is a minor now; null when it cannot be told (no date of birth). */
export function minorOf(spec: MinorSpec | null, row: Row, now: number, zone: string): boolean | null {
  if (spec === null) return false;
  const said = minorNow(spec, row, { now, timezone: zone });
  return said === 'unknown' ? null : said === 'minor';
}

/** The day a membership's own months are counted from. */
const beganOn = (membership: Membership, zone: string): string => dayAt(termStart(membership), zone);

async function membershipsFor(at: BookAt, db: Db, knows: BookKnows, who: BookFor, session: Row, startsAt: number, now: number): Promise<HeldMembership[]> {
  const rule = at.rule.membership;
  if (rule === undefined || at.members === null || knows.appKey === null) return [];
  const asked = { table: { connectionId: at.connectionId, appKey: knows.appKey, membersTable: at.members.table.id }, personKey: who.person, rehearsing: knows.rehearsing, now };
  // One that has not begun is listed too, so the person is told when it does.
  const listed = [...(await heldNow(knows.meta, asked)), ...(await scheduledFor(knows.meta, asked))].filter((one) => one.memberKey !== null);
  if (listed.length === 0) return [];
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const plansTable = at.view.table(rule.plan.table);
  const plansKey = plansTable.primaryKey[0]!;
  const plans = new Map((await rowsOf(store, plansTable, [among(plansKey, [...new Set(listed.map((one) => one.planKey))])], 200)).map((row) => [String(row[plansKey]), row]));
  const day = dayAt(startsAt, at.zone);
  const week = weekOf(day);
  const months = new Map(listed.map((one) => [one.id, monthFrom(beganOn(one, at.zone), day)]));
  const from = [week.from, ...[...months.values()].map((month) => month.from)].sort()[0]!;
  const to = [week.to, ...[...months.values()].map((month) => month.to)].sort().at(-1)!;
  // Every booking that kept what it took counts: a late cancel and a missed class use up the week.
  const used = (await withTimes(at, db, { column: rule.column, values: listed.map((one) => one.memberKey) }, { from, to })).filter(({ row }) => standsNow(at, row));
  const count = (one: Membership, days: Days) =>
    used.filter(({ row, startsAt: starts }) => {
      const on = dayAt(starts, at.zone);
      // (The person's own booking of this very class is not counted against it: a late cancel taken back.)
      return String(row[rule.column]) === one.memberKey && on >= days.from && on < days.to && String(row[at.rule.session.column]) !== who.session;
    }).length;
  const out: HeldMembership[] = [];
  for (const one of listed) {
    const plan = plans.get(one.planKey);
    if (plan === undefined) continue;
    let missing: string | null = null;
    for (const cover of rule.covers) {
      const all = cover.everything;
      if (all !== undefined && holdsAll(plan, [{ column: all.column, in: all.in }]) && holdsAll(session, all.session)) continue;
      const what = session[cover.session];
      if (!empty(what) && (await rowsOf(store, at.view.table(cover.table), [eq(cover.plan, one.planKey), eq(cover.column, what)], 1)).length > 0) continue;
      missing = cover.session;
      break;
    }
    const month = months.get(one.id)!;
    const limit = (column: string | undefined, days: Days): Limit | null => {
      const of = column === undefined ? null : whole(plan[column]);
      return of === null ? null : { of: Math.max(0, of), used: count(one, days), resets: days.to };
    };
    const ahead = rule.plan.aheadDays === undefined ? null : whole(plan[rule.plan.aheadDays]);
    const known = one.endsOn ?? (one.status === 'cancelling' || one.cancelAtPeriodEnd || one.status === 'paused' ? (one.paidThrough ?? one.trialEndsAt) : null);
    out.push({
      id: one.memberKey!,
      name: text(plan[rule.plan.name]) ?? '',
      payer: payerOf(one),
      current: isCurrent(one, now),
      startsAt: one.startsAt,
      lasts: coversMoment(one, now, startsAt),
      missing,
      week: limit(rule.plan.perWeek, week),
      month: limit(rule.plan.perMonth, month),
      thisWeek: count(one, week),
      opensAt: ahead === null ? null : dayStarts(addDays(day, -Math.max(0, ahead)), at.zone),
      endsOn: known === null ? (one.pauseFrom === null ? null : dayAt(one.pauseFrom, at.zone)) : dayAt(known, at.zone),
    });
  }
  return out;
}

async function packsFor(at: BookAt, db: Db, knows: BookKnows, who: BookFor, caller: Row, day: string, now: number, answers: PackAnswers | null): Promise<{ packs: HeldPack[]; holders: Map<string, string> }> {
  const none = { packs: [], holders: new Map<string, string>() };
  const customer = at.table.table.adjust?.order.customer;
  if (at.rule.pack === undefined || knows.packs === null || knows.customerKey === undefined || customer === undefined) return none;
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const keyOf = (row: Row | undefined): string | null => (row === undefined || empty(row[customer.address]) ? null : knows.customerKey!(at.connectionId, String(row[customer.address])));
  const sold = at.rule.pack.sold;
  const lines = sold === undefined ? null : at.view.table(sold.table);
  const lineKey = lines?.primaryKey[0] ?? 'id';
  // Bought for this very person, whoever holds it.
  const theirs = sold === undefined || lines === null ? [] : await rowsOf(store, lines, [eq(sold.for, who.person)], 500);
  const own = keyOf(caller);
  const rows = await knows.packs.held(db, { keys: own === null ? [] : [own], ...(sold === undefined || theirs.length === 0 ? {} : { sold: { table: knows.refOf(sold.table), rows: theirs.map((row) => String(row[lineKey])) } }) });
  const today = dayAt(now, at.zone);
  const live = rows.filter((row) => row.status !== 'voided' && row.status !== 'expired' && (row.until === null || row.until >= today));
  if (live.length === 0) return none;
  // The line each came from, and its order's buyer: who holds a pack bought for somebody.
  const byLine = new Map<string, Row>(theirs.map((row) => [String(row[lineKey]), row]));
  const asked = live.flatMap((row) => (row.sale !== null && sold !== undefined && row.sale.table === knows.refOf(sold.table) && !byLine.has(row.sale.row) ? [row.sale.row] : []));
  if (lines !== null && asked.length > 0) for (const row of await rowsOf(store, lines, [among(lineKey, asked)], 500)) byLine.set(String(row[lineKey]), row);
  const ordersTable = sold === undefined ? null : at.view.table(sold.order.table);
  const orderKey = ordersTable?.primaryKey[0] ?? 'id';
  const orderKeys = [...new Set([...byLine.values()].map((row) => row[sold!.order.column]).filter((value) => !empty(value)))];
  const orders = new Map(ordersTable === null || orderKeys.length === 0 ? [] : (await rowsOf(store, ordersTable, [among(orderKey, orderKeys)], 500)).map((row) => [String(row[orderKey]), row]));
  const buyers = [...new Set([...orders.values()].map((row) => row[sold!.order.buyer]).filter((value) => !empty(value)))];
  const people = new Map((buyers.length === 0 ? [] : await rowsOf(store, at.people.table, [among(at.people.key, buyers)], 500)).map((row) => [String(row[at.people.key]), row]));
  const out: HeldPack[] = [];
  const holders = new Map<string, string>();
  for (const row of live) {
    let payer: string | null = row.holder === own ? who.caller : null;
    if (row.sale !== null && sold !== undefined && row.sale.table === knows.refOf(sold.table)) {
      const line = byLine.get(row.sale.row);
      // Its sale is gone: nobody can say whose it is.
      if (line === undefined) continue;
      const only = text(line[sold.for]);
      if (only !== null && only !== who.person) continue;
      if (payer === null && only === who.person) {
        const buyer = text(orders.get(String(line[sold.order.column]))?.[sold.order.buyer]);
        // The buyer still answers to the address it is held by, or the add-on would not know them.
        if (buyer !== null && keyOf(people.get(buyer)) === row.holder) payer = buyer;
      }
    }
    if (payer === null) continue;
    holders.set(payer, row.holder);
    const answer = answers?.get(row.id);
    const reason = row.left < 1 ? ('used-up' as const) : row.until !== null && row.until < day ? ('pack-ends' as const) : (answer?.reason ?? null);
    out.push({ id: row.id, name: row.name, left: row.left, of: row.of, until: row.until, payer, reason, from: answer?.from ?? null });
  }
  return { packs: out, holders };
}

/** Why the add-on says a pack does not pay, in the door's own words. */
function packReason(reason: string): Exclude<HeldPack['reason'], null> {
  switch (reason) {
    case 'not-for-these-items':
      return 'pack-cover';
    case 'not-yet':
      return 'pack-from';
    case 'expired':
      return 'pack-ends';
    case 'used-up':
      return 'used-up';
    default:
      return 'pack';
  }
}

/** The add-on asked, once for each person whose packs may pay, which of them pay for this class. */
export async function askPacks(at: BookAt, knows: BookKnows, read: BookRead, values: (payer: string) => Row): Promise<PackAnswers> {
  const out = new Map<string, { reason: Exclude<HeldPack['reason'], null>; from: string | null }>();
  if (knows.packs === null) return out;
  const open = read.facts.packs.filter((pack) => pack.reason === null);
  for (const payer of new Set(open.map((pack) => pack.payer))) {
    const holder = read.holders.get(payer);
    if (holder === undefined) continue;
    const mine = open.filter((pack) => pack.payer === payer).map((pack) => pack.id);
    // So many are named on one question.
    for (let i = 0; i < mine.length; i += PACKS_ASKED) {
      for (const one of await knows.packs.cover({ values: values(payer), packs: mine.slice(i, i + PACKS_ASKED), holder })) {
        const reason = packReason(one.reason);
        out.set(one.id, { reason, from: reason === 'pack-from' ? (one.name ?? null) : null });
      }
    }
  }
  return out;
}
const PACKS_ASKED = 12;

/** Every row the judge reads, or null when the class or a person is not there. */
export async function readBook(at: BookAt, db: Db, knows: BookKnows, who: BookFor, answers: PackAnswers | null, opts: { now?: number; /** The person's row as it was before this save changed it: a late cancel being taken back. */ was?: Row | undefined } = {}): Promise<BookRead | null> {
  const now = opts.now ?? Date.now();
  const { rule } = at;
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const [session] = await rowsOf(store, at.sessions.table, [eq(at.sessions.key, who.session)], 1);
  const people = await rowsOf(store, at.people.table, [among(at.people.key, [...new Set([who.person, who.caller])])], 2);
  const person = people.find((row) => String(row[at.people.key]) === who.person);
  const caller = people.find((row) => String(row[at.people.key]) === who.caller);
  const [startsAt, endsAt] = [ms(session?.[rule.session.starts]), ms(session?.[rule.session.ends])];
  if (session === undefined || person === undefined || caller === undefined || startsAt === null || endsAt === null) return null;
  const day = dayAt(startsAt, at.zone);
  const conditions = (list: readonly EnrolCondition[] | undefined) => holdsAll(session, list);

  // ── the class's bookings ──
  const here = await rowsOf(store, at.table, [eq(rule.session.column, who.session), { or: [among(rule.state.column, [...at.limit.takes]), eq(rule.state.column, rule.state.late), eq(rule.person.column, who.person), eq(rule.by, who.caller)] }], ROWS_MOST);
  if (opts.was !== undefined) {
    const index = here.findIndex((row) => String(row[at.key]) === String(opts.was![at.key]));
    if (index >= 0) here[index] = opts.was;
  }
  const taken = here.filter((row) => takesPlace(at, row));
  const online = (row: Row) => String(row[rule.channel.column]) !== rule.channel.desk;
  const spotKey = rule.spot?.column;
  const line = lineOf(at);
  const offers = line === null ? [] : await openOffers(at, line, db, who.session, new Set(taken.map((row) => String(row[at.key]))), now);
  const [mine, others] = [offers.find((one) => one.person === who.person), offers.filter((one) => one.person !== who.person)];
  // (One that filled a place and was cancelled late itself still paid for it: it goes on filling it.)
  const named = new Set(here.filter((row) => standsNow(at, row)).map((row) => text(row[rule.fills])).filter((key): key is string => key !== null));
  const late = here.filter((row) => String(row[rule.state.column]) === rule.state.late && standsNow(at, row) && booleanOf(row[rule.refilled]) !== true && !named.has(String(row[at.key])));
  const ownRow = here.find((row) => String(row[rule.person.column]) === who.person && standsNow(at, row)) ?? null;
  const own: OwnBooking | null = ownRow === null ? null : { key: String(ownRow[at.key]), takes: takesPlace(at, ownRow), late: String(ownRow[rule.state.column]) === rule.state.late, way: wayOf(at, ownRow), spot: spotKey === undefined ? null : text(ownRow[spotKey]) };

  // ── the person ──
  const dayOfClass: Days = { from: day, to: addDays(day, 1) };
  const beside = (await withTimes(at, db, { column: rule.person.column, values: [who.person] }, dayOfClass)).find(
    (one) => takesPlace(at, one.row) && String(one.row[rule.session.column]) !== who.session && one.startsAt < endsAt && one.endsAt > startsAt,
  );
  const marks = await marksOf(at, db, who.person, own?.late === true ? own.key : null);
  let signed = true;
  if (rule.signed !== undefined) {
    const table = at.view.table(rule.signed.table);
    const texts = linked(at.view, table, rule.signed.of);
    const asked = texts === null ? [] : await rowsOf(store, texts.table, rule.signed.where.map(conditionFilter), 10);
    for (const one of asked) if ((await rowsOf(store, table, [eq(rule.signed.person, who.person), eq(rule.signed.of, one[texts!.key])], 1)).length === 0) signed = false;
  }
  const [from, to] = rule.session.ages === undefined ? [null, null] : [whole(session[rule.session.ages.from]), whole(session[rule.session.ages.to])];
  const born = rule.person.born === undefined ? null : readDay(person[rule.person.born]);
  const years = born === null ? null : ageOn(born, day);
  const age = from === null && to === null ? 'fits' : years === null ? 'unknown' : (from !== null && years < from) || (to !== null && years > to) ? 'out' : 'fits';

  // ── what pays ──
  const memberships = await membershipsFor(at, db, knows, who, session, startsAt, now);
  const { packs, holders } = await packsFor(at, db, knows, who, caller, day, now, answers);
  const named_ = [...new Set([who.person, who.caller, ...memberships.map((one) => one.payer), ...packs.map((one) => one.payer)])];
  const owing = new Set(rule.owes === undefined ? [] : (await rowsOf(store, at.view.table(rule.owes.table), [among(rule.owes.person, named_), ...rule.owes.where.map(conditionFilter)], ROWS_MOST)).map((row) => String(row[rule.owes!.person])));
  const held = rule.single === undefined || rule.state.held === undefined ? 0 : (await rowsOf(store, at.table, [eq(rule.by, who.caller), eq(rule.state.column, rule.state.held), eq(rule.channel.column, rule.channel.online)], 10)).length;
  const lapsed = rule.state.lapsed !== undefined && here.some((row) => String(row[rule.by]) === who.caller && String(row[rule.state.column]) === rule.state.lapsed && String(row[rule.channel.column]) === rule.channel.online);

  // ── the spots ──
  let spots: BookFacts['spots'] = null;
  if (rule.spot !== undefined) {
    const { spot } = rule;
    const room = session[spot.session];
    const rooms = at.view.table(spot.asked.table);
    const [asked] = empty(room) ? [] : await rowsOf(store, rooms, [eq(rooms.primaryKey[0] ?? 'id', room)], 1);
    if (asked !== undefined && booleanOf(asked[spot.asked.column]) === true) {
      const table = at.view.table(spot.table);
      const key = table.primaryKey[0] ?? 'id';
      const rows = await rowsOf(store, table, [eq(spot.room, room)], ROWS_MOST);
      const outs = spot.out === undefined || rows.length === 0 ? [] : await rowsOf(store, at.view.table(spot.out.table), [among(spot.out.spot, rows.map((row) => row[key]))], ROWS_MOST);
      const outOn = (row: Row) =>
        outs.find((one) => {
          const [first, last] = [readDay(one[spot.out!.from]), readDay(one[spot.out!.until])];
          return String(one[spot.out!.spot]) === String(row[key]) && (first === null || first <= day) && (last === null || last >= day);
        });
      spots = rows.flatMap((row) => {
        const number = whole(row[spot.number]);
        const out = outOn(row);
        return number === null || !holdsAll(row, spot.where) ? [] : [{ key: String(row[key]), number, usable: out === undefined, outUntil: out === undefined ? null : readDay(out[spot.out!.until]) }];
      });
    }
  }

  const facts: BookFacts = {
    now,
    session: {
      key: who.session,
      startsAt,
      endsAt,
      bookable: conditions(rule.session.where),
      opensAt: rule.session.opens === undefined ? null : ms(session[rule.session.opens]),
      membersOpenAt: rule.session.membersOpen === undefined ? null : ms(session[rule.session.membersOpen]),
      // A class with no number of places has no limit kept here: the table's own limit says the same.
      places: whole(session[at.limit.size]) ?? Number.MAX_SAFE_INTEGER,
      online: rule.session.online === undefined ? null : whole(session[rule.session.online]),
      cancelUntil: rule.session.cancelUntil === undefined ? null : ms(session[rule.session.cancelUntil]),
      sold: rule.single !== undefined && conditions(rule.single.where),
      price: rule.single === undefined ? null : text(session[rule.single.price]),
      free: rule.free !== undefined && conditions(rule.free.where),
    },
    person: { key: who.person, ok: holdsAll(person, rule.person.where) },
    caller: { key: who.caller, minor: minorOf(knows.minor, caller, now, at.zone) },
    age,
    own,
    signed,
    blockedUntil: marks === null ? null : (blockOf(marks.marks, marks.rule)?.until ?? null),
    owing,
    overlap: beside === undefined ? null : String(beside.row[rule.session.column]),
    taken: taken.map((row) => ({ key: String(row[at.key]), online: online(row), spot: spotKey === undefined ? null : text(row[spotKey]) })),
    late: late.map((row) => ({ key: String(row[at.key]), online: online(row) })),
    offered: others.length,
    offeredSpots: others.flatMap((one) => (one.spot === null ? [] : [one.spot])),
    offer: mine === undefined ? null : { until: mine.until, spot: mine.spot },
    memberships,
    packs,
    paysOnline: knows.paysOnline,
    holds: { open: held, lapsedHere: lapsed },
    spots,
  };
  return { facts, session, person, caller, own: ownRow, holders };
}
