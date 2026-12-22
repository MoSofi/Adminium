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
import type { BookWay } from '@adminium/manifest';
import type { Membership, MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { Reads } from '../crud/capacity/count.js';
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import type { BookedPacks } from '../crud/write-service.js';
import { booleanOf } from '../crud/write-values.js';
import { cappedByNotice, isCurrent } from '../memberships/states.js';
import { coversMoment, heldNow, payerOf, scheduledFor } from '../memberships/who.js';
import { termStart } from '../memberships/terms.js';
import type { CustomerKeyOf } from '../public-api/customer-key.js';
import { conditionFilter, everyRow, holdsAll, rowsAmong, rowsOf, type EnrolCondition } from '../public-api/enrol.js';
import { ageOn, minorNow, type MinorSpec } from '../public-api/minors.js';
import type { RecordFilter } from '../crud/filters.js';
import { lineOf, openOffers } from './line.js';
import { addDays, blockOf, dayAt, dayStarts, monthFrom, weekOf, type Days, type Mark } from './calendar.js';
import type { BookFacts, HeldMembership, HeldPack, Limit, OwnBooking } from './judge.js';
import { linked, standsNow, takesPlace, type BookAt } from './at.js';

type Db = Kysely<SourceDatabase>;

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

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';
const text = (value: unknown): string | null => (empty(value) ? null : String(value));
const ms = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;
const whole = (value: unknown): number | null => (empty(value) || !Number.isFinite(Number(value)) ? null : Math.trunc(Number(value)));
const eq = (column: string, value: unknown): RecordFilter => ({ column, op: 'eq', value: value as never });
const among = (column: string, list: readonly unknown[]): RecordFilter => ({ column, op: 'in', value: [...list] as never });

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
        and ${sql.ref(`${s}.${session.starts}`)} >= ${addDays(days.from, -2)} and ${sql.ref(`${s}.${session.starts}`)} < ${addDays(days.to, 2)}`.execute(db)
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
  const rows = await everyRow({ db: db as never, view: at.view, dialect: at.dialect }, table, [eq(marks.person, person), ...marks.where.map(conditionFilter)]);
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
  const plans = new Map((await rowsAmong(store, plansTable, plansKey, listed.map((one) => one.planKey))).map((row) => [String(row[plansKey]), row]));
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
    const known = cappedByNotice(one, one.endsOn ?? (one.status === 'cancelling' || one.cancelAtPeriodEnd || one.status === 'paused' ? (one.paidThrough ?? one.trialEndsAt) : null));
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
  const theirs = sold === undefined || lines === null ? [] : await everyRow(store, lines, [eq(sold.for, who.person)]);
  const own = keyOf(caller);
  const rows = await knows.packs.held(db, { keys: own === null ? [] : [own], ...(sold === undefined || theirs.length === 0 ? {} : { sold: { table: knows.refOf(sold.table), rows: theirs.map((row) => String(row[lineKey])) } }) });
  const today = dayAt(now, at.zone);
  const live = rows.filter((row) => row.status !== 'voided' && row.status !== 'expired' && (row.until === null || row.until >= today));
  if (live.length === 0) return none;
  // The line each came from, and its order's buyer: who holds a pack bought for somebody.
  const byLine = new Map<string, Row>(theirs.map((row) => [String(row[lineKey]), row]));
  const asked = live.flatMap((row) => (row.sale !== null && sold !== undefined && row.sale.table === knows.refOf(sold.table) && !byLine.has(row.sale.row) ? [row.sale.row] : []));
  if (lines !== null && asked.length > 0) for (const row of await rowsAmong(store, lines, lineKey, asked)) byLine.set(String(row[lineKey]), row);
  const ordersTable = sold === undefined ? null : at.view.table(sold.order.table);
  const orderKey = ordersTable?.primaryKey[0] ?? 'id';
  const orderKeys = [...new Set([...byLine.values()].map((row) => row[sold!.order.column]).filter((value) => !empty(value)))];
  const orders = new Map(ordersTable === null || orderKeys.length === 0 ? [] : (await rowsAmong(store, ordersTable, orderKey, orderKeys)).map((row) => [String(row[orderKey]), row]));
  const buyers = [...new Set([...orders.values()].map((row) => row[sold!.order.buyer]).filter((value) => !empty(value)))];
  const { gone } = sold?.order ?? { gone: null };
  const people = new Map((buyers.length === 0 ? [] : await rowsAmong(store, at.people.table, at.people.key, buyers)).map((row) => [String(row[at.people.key]), row]));
  const out: HeldPack[] = [];
  const holders = new Map<string, string>();
  for (const row of live) {
    let payer: string | null = row.holder === own ? who.caller : null;
    let order: string | null = null;
    if (row.sale !== null && sold !== undefined && row.sale.table === knows.refOf(sold.table)) {
      const line = byLine.get(row.sale.row);
      // Its sale is gone: nobody can say whose it is.
      if (line === undefined) continue;
      order = text(line[sold.order.column]);
      // Withdrawn from, or its money given back: it pays for nothing.
      const sale = order === null ? undefined : orders.get(order);
      if (sale !== undefined && gone!.in.some((value) => String(value) === String(sale[gone!.column]))) continue;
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
    out.push({ id: row.id, name: row.name, left: row.left, of: row.of, until: row.until, payer, reason, from: answer?.from ?? null, order });
  }
  return { packs: out, holders };
}

/** Whether what paid for a late cancel is still there, and the sale a pack came from: one whose use was kept may have run out since, but not been withdrawn from. */
async function paidStill(at: BookAt, db: Db, knows: BookKnows, own: OwnBooking, row: Row, memberships: readonly HeldMembership[]): Promise<Pick<OwnBooking, 'lost' | 'order'>> {
  const { rule } = at;
  if (own.way === 'membership' && rule.membership !== undefined) {
    const held = memberships.find((one) => one.id === String(row[rule.membership!.column]));
    return { lost: held?.current === true && held.lasts ? null : 'ends', order: null };
  }
  const codes = at.table.table.adjust?.codes;
  if (own.way !== 'pack' || codes === undefined) return { lost: null, order: null };
  if (knows.packs === null) return { lost: 'pack', order: null };
  const used = (
    await sql<{ pack: unknown }>`select ${sql.ref(codes.voucher)} as pack from ${sql.table(at.view.table(codes.table).id)}
      where ${sql.ref(codes.via)} = ${row[at.key]} and ${sql.ref(codes.voucher)} is not null${codes.removed === undefined ? sql`` : sql` and ${sql.ref(codes.removed)} is null`}`.execute(db)
  ).rows.map((one) => String(one.pack));
  const packs = used.length === 0 ? [] : await knows.packs.held(db, { keys: [], ids: used });
  if (packs.length === 0 || packs.some((pack) => pack.status === 'voided')) return { lost: 'pack', order: null };
  const sold = rule.pack?.sold;
  const sale = packs[0]!.sale;
  if (sold === undefined || sale === null || sale.table !== knows.refOf(sold.table)) return { lost: null, order: null };
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const [lines, orders] = [at.view.table(sold.table), at.view.table(sold.order.table)];
  const [line] = await rowsOf(store, lines, [eq(lines.primaryKey[0] ?? 'id', sale.row)], 1);
  const [order] = line === undefined ? [] : await rowsOf(store, orders, [eq(orders.primaryKey[0] ?? 'id', line[sold.order.column])], 1);
  const { gone } = sold.order;
  const lost = order === undefined || gone.in.some((value) => String(value) === String(order[gone.column]));
  return { lost: lost ? 'pack' : null, order: order === undefined ? null : String(order[orders.primaryKey[0] ?? 'id']) };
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
  const here = await everyRow(store, at.table, [eq(rule.session.column, who.session), { or: [among(rule.state.column, [...at.limit.takes]), eq(rule.state.column, rule.state.late), eq(rule.person.column, who.person), eq(rule.by, who.caller)] }]);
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
  const own: OwnBooking | null = ownRow === null ? null : { key: String(ownRow[at.key]), takes: takesPlace(at, ownRow), late: String(ownRow[rule.state.column]) === rule.state.late, way: wayOf(at, ownRow), spot: spotKey === undefined ? null : text(ownRow[spotKey]), lost: null, order: null };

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
    const asked = texts === null ? [] : await everyRow(store, texts.table, rule.signed.where.map(conditionFilter));
    for (const one of asked) if ((await rowsOf(store, table, [eq(rule.signed.person, who.person), eq(rule.signed.of, one[texts!.key])], 1)).length === 0) signed = false;
  }
  const [from, to] = rule.session.ages === undefined ? [null, null] : [whole(session[rule.session.ages.from]), whole(session[rule.session.ages.to])];
  const born = rule.person.born === undefined ? null : readDay(person[rule.person.born]);
  const years = born === null ? null : ageOn(born, day);
  const age = from === null && to === null ? 'fits' : years === null ? 'unknown' : (from !== null && years < from) || (to !== null && years > to) ? 'out' : 'fits';

  // ── what pays ──
  const memberships = await membershipsFor(at, db, knows, who, session, startsAt, now);
  const { packs, holders } = await packsFor(at, db, knows, who, caller, day, now, answers);
  if (own !== null && own.late) Object.assign(own, await paidStill(at, db, knows, own, ownRow!, memberships));
  const named_ = [...new Set([who.person, who.caller, ...memberships.map((one) => one.payer), ...packs.map((one) => one.payer)])];
  const owing = new Set(rule.owes === undefined ? [] : (await everyRow(store, at.view.table(rule.owes.table), [among(rule.owes.person, named_), ...rule.owes.where.map(conditionFilter)])).map((row) => String(row[rule.owes!.person])));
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
      const rows = await everyRow(store, table, [eq(spot.room, room)]);
      const outs = spot.out === undefined || rows.length === 0 ? [] : await rowsAmong(store, at.view.table(spot.out.table), spot.out.spot, rows.map((row) => row[key]));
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
    // Whoever books for somebody else may book themself: one the business has blocked books for nobody.
    person: { key: who.person, ok: holdsAll(person, rule.person.where) && holdsAll(caller, rule.person.where) },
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
