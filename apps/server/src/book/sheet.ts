// SPDX-License-Identifier: MIT
/**
 * WHAT A PERSON SEES BEFORE THEY BOOK: whether the class can be booked, what
 * they hold that pays for it — the best first, with how much is left and what
 * would be used — what a cancel costs, and which spots are taken. The same
 * judge that decides the save answers it, so the page promises nothing the
 * save would refuse a moment later; and it holds no lock, so it is no promise.
 *
 * It tells of the person's own, and of what was bought for them, and nothing
 * else: a debt of somebody else's is "ask the studio", a spot is taken by
 * nobody named, and a child is told who bought their pack only by a first name,
 * while that person is still their guardian.
 */
import type { BookOverride, BookWay } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { Row } from '../crud/mask.js';
import { booleanOf } from '../crud/write-values.js';
import { membershipsRepo } from '@adminium/meta';
import { rowsOf } from '../public-api/enrol.js';
import { cancelNow, type Loss } from './cancel.js';
import { lineView, wouldPay, type LineView } from './list.js';
import { isNewcomer } from './newcomer.js';
import { standsNow, takesPlace, type BookAt } from './at.js';
import { wayOf, type BookKnows, type BookRead } from './facts.js';
import { fullFor, stoppedBy, waysOf, type BookAsk, type BookReason, type WayOf } from './judge.js';

type Db = Kysely<SourceDatabase>;

export interface WayView {
  way: BookWay;
  id: string | null;
  name?: string;
  canBook: boolean;
  reason?: BookReason;
  /** What a refusal turns on: a moment, a day, a limit, the class's column a plan does not cover it by. */
  params?: Record<string, unknown>;
  /** A pack's uses left, of how many, and its last day. */
  left?: number;
  of?: number | null;
  until?: string | null;
  /** A membership's classes: used this week or month, of how many (null: no limit), and when it is counted anew. */
  used?: { per: 'week' | 'month'; count: number; of: number | null; resets: string | null };
  price?: string | null;
  /** Bought for the reader, by. */
  from?: string;
}

export interface BookingView {
  id: string;
  state: string;
  way: BookWay | null;
  /** The name of the plan or the pack that pays. */
  name: string | null;
  spot: string | null;
  freeUntil: string;
  /** A cancel now is late. */
  late: boolean;
  loses: Loss;
}

export interface Sheet {
  session: string;
  state: 'open' | 'soon' | 'full' | 'started' | 'closed';
  opensAt: string | null;
  /** Why it cannot be booked, whatever they hold. */
  refusal: { reason: BookReason; params: Record<string, unknown> } | null;
  booking: BookingView | null;
  /** A late cancel that can be taken back, for nothing. */
  back: { way: BookWay | null } | null;
  ways: WayView[];
  rules: { signed: boolean };
  /** By their keys; every other spot of the room is free. */
  spots: { taken: string[]; out: { id: string; until: string | null }[] } | null;
  cancel: { freeUntil: string; fee: string | null };
  /** The class's waiting list; null: it has none. `uses`: what the person would be booked by, or why not. */
  list: (LineView & { uses: { way: string; name: string | null } | null }) | null;
  /** Whether an intro offer is for them; null: none is sold. */
  newcomer: boolean | null;
  /** Whether the person may buy for themself; `ask-born`: once their date of birth is known. */
  buys: 'yes' | 'no' | 'ask-born';
}

const iso = (ms: number) => new Date(ms).toISOString();

/** Whether somebody has bought nothing and never been, where an offer turns on it; null: none does. */
export async function newcomerOf(at: BookAt, db: Db, person: string): Promise<boolean | null> {
  const rule = at.rule.newcomer;
  if (rule === undefined) return null;
  return isNewcomer({ view: at.view, dialect: at.dialect, lines: at.view.table(rule.table) }, db, person);
}

/** The first word of a name: what somebody is called to a person who knows them. */
const firstOf = (name: unknown): string | null => (typeof name === 'string' && name.trim() !== '' ? name.trim().split(/\s+/)[0]! : null);

function wayView(way: WayOf, price: string | null): WayView {
  const why = way.ok ? {} : { reason: way.reason!, params: way.params };
  switch (way.way) {
    case 'free':
      return { way: 'free', id: null, canBook: way.ok, ...why };
    case 'single':
      return { way: 'single', id: null, canBook: way.ok, price, ...why };
    case 'pack':
      return { way: 'pack', id: way.id, name: way.held.name, canBook: way.ok, left: way.held.left, of: way.held.of, until: way.held.until, ...why };
    case 'membership': {
      const { held } = way;
      const limit = held.week ?? held.month;
      return {
        way: 'membership',
        id: way.id,
        name: held.name,
        canBook: way.ok,
        used: limit === null ? { per: 'week', count: held.thisWeek, of: null, resets: null } : { per: held.week !== null ? 'week' : 'month', count: limit.used, of: limit.of, resets: limit.resets },
        ...why,
      };
    }
  }
}

/** The names of what pays for some bookings: a plan's, a pack's. Read on the pool. */
export async function namesOf(at: BookAt, db: Db, knows: BookKnows, rows: readonly Row[], person: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const { rule } = at;
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  if (rule.membership !== undefined && at.members !== null && knows.appKey !== null) {
    const named = rows.filter((row) => row[rule.membership!.column] !== null && row[rule.membership!.column] !== undefined);
    if (named.length > 0) {
      const held = await membershipsRepo(knows.meta).forCustomer({ connectionId: at.connectionId, appKey: knows.appKey, membersTable: at.members.table.id }, person);
      const plans = at.view.table(rule.membership.plan.table);
      const key = plans.primaryKey[0] ?? 'id';
      const byKey = new Map((held.length === 0 ? [] : await rowsOf(store, plans, [{ column: key, op: 'in', value: [...new Set(held.map((one) => one.planKey))] as never }], 200)).map((row) => [String(row[key]), String(row[rule.membership!.plan.name] ?? '')]));
      for (const row of named) {
        const one = held.find((candidate) => candidate.memberKey === String(row[rule.membership!.column]));
        const name = one === undefined ? undefined : byKey.get(one.planKey);
        if (name !== undefined) out.set(String(row[at.key]), name);
      }
    }
  }
  const codes = at.table.table.adjust?.codes;
  const packed = rows.filter((row) => wayOf(at, row) === 'pack');
  if (codes !== undefined && knows.packs !== null && packed.length > 0) {
    const typed = (
      await sql<{ booking: unknown; pack: unknown }>`select ${sql.ref(codes.via)} as booking, ${sql.ref(codes.voucher)} as pack from ${sql.table(at.view.table(codes.table).id)}
        where ${sql.ref(codes.via)} in (${sql.join(packed.map((row) => row[at.key]))}) and ${sql.ref(codes.voucher)} is not null`.execute(db)
    ).rows;
    const packs = new Map((typed.length === 0 ? [] : await knows.packs.held(db, { keys: [], ids: [...new Set(typed.map((one) => String(one.pack)))] })).map((pack) => [pack.id, pack.name]));
    for (const one of typed) if (packs.has(String(one.pack))) out.set(String(one.booking), packs.get(String(one.pack))!);
  }
  return out;
}

export function bookingView(at: BookAt, row: Row, session: Row, names: ReadonlyMap<string, string>, now: number): BookingView {
  const cancel = cancelNow(at, row, session, now);
  const { rule } = at;
  return {
    id: String(row[at.key]),
    state: String(row[rule.state.column]),
    way: wayOf(at, row),
    name: names.get(String(row[at.key])) ?? null,
    spot: rule.spot === undefined || row[rule.spot.column] === null || row[rule.spot.column] === undefined ? null : String(row[rule.spot.column]),
    freeUntil: iso(cancel.freeUntil),
    late: cancel.is === 'late',
    loses: cancel.loses,
  };
}

/** The sheet of one class for one person. `mayName`: whether the reader may be told a payer's first name. */
export async function sheetOf(at: BookAt, db: Db, knows: BookKnows, read: BookRead, ask: Pick<BookAsk, 'by'> & { override?: ReadonlySet<BookOverride> | undefined }, mayName: (payer: string) => Promise<boolean>): Promise<Sheet> {
  const { facts, session } = read;
  const { rule } = at;
  const stopped = stoppedBy(facts, ask);
  const ways = waysOf(facts, ask);
  const taken = { all: facts.taken.length, online: facts.taken.filter((one) => one.online).length };
  const full = fullFor(facts, ask.by, taken);
  // When it opens for this person: the earliest of the ways that wait for nothing else.
  const waits = ways.filter((one) => one.reason === 'opens').map((one) => String(one.params['at'])).sort();
  const opensAt = ways.some((one) => one.ok) ? null : (waits[0] ?? (ways.length === 0 && facts.session.opensAt !== null && facts.now < facts.session.opensAt && ask.by !== 'desk' ? iso(facts.session.opensAt) : null));
  const own = read.own !== null && takesPlace(at, read.own) ? read.own : null;
  const names = own === null ? new Map<string, string>() : await namesOf(at, db, knows, [own], facts.person.key);
  const views: WayView[] = [];
  const givers = new Map<string, string | null>();
  for (const way of ways) {
    // A price for somebody who may not buy says nothing they can use: a child is shown no price at all.
    if (way.way === 'single' && way.reason === 'minor') continue;
    const view = wayView(way, facts.session.price);
    if ((way.way === 'pack' || way.way === 'membership') && way.held.payer !== facts.person.key && rule.person.name !== undefined) {
      const payer = way.held.payer;
      if (!givers.has(payer)) {
        const [row] = (await mayName(payer)) ? await rowsOf({ db: db as never, view: at.view, dialect: at.dialect }, at.people.table, [{ column: at.people.key, op: 'eq', value: payer as never }], 1) : [];
        givers.set(payer, row === undefined ? null : firstOf(row[rule.person.name]));
      }
      const from = givers.get(payer);
      if (from !== null && from !== undefined) view.from = from;
    }
    views.push(view);
  }
  const line = await lineView(at, db, session, facts.person.key, facts.now);
  const pays = wouldPay(read);
  const fee = rule.session.fee;
  const membershipFirst = ways.find((one) => one.ok)?.way === 'membership';
  const charged = fee !== undefined && membershipFirst && (booleanOf(session[fee.on]) === true || Number(session[fee.on]) === 1) && Number(session[fee.amount]) > 0 ? String(session[fee.amount]) : null;
  return {
    session: facts.session.key,
    state: stopped?.reason === 'closed' ? 'closed' : stopped?.reason === 'started' ? 'started' : full ? 'full' : opensAt !== null ? 'soon' : 'open',
    opensAt,
    refusal: stopped === null || stopped.reason === 'booked' ? null : stopped,
    booking: own === null ? null : bookingView(at, own, session, names, facts.now),
    back: read.own !== null && facts.own?.late === true && standsNow(at, read.own) && facts.now < facts.session.startsAt ? { way: facts.own.way } : null,
    ways: views,
    rules: { signed: facts.signed },
    spots:
      facts.spots === null
        ? null
        : {
            taken: facts.taken.flatMap((one) => (one.spot === null ? [] : [one.spot])),
            out: facts.spots.filter((spot) => !spot.usable).map((spot) => ({ id: spot.key, until: spot.outUntil })),
          },
    cancel: { freeUntil: iso(Math.min(facts.session.cancelUntil ?? facts.session.startsAt, facts.session.startsAt)), fee: charged },
    list: line === null ? null : { ...line, uses: pays.ok ? { way: pays.way!, name: pays.name } : null },
    newcomer: await newcomerOf(at, db, facts.person.key),
    buys: facts.caller.minor === null ? 'ask-born' : facts.caller.minor ? 'no' : 'yes',
  };
}

