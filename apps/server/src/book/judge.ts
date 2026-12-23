// SPDX-License-Identifier: MIT
/**
 * WHETHER A PLACE MAY BE BOOKED, AND WITH WHAT. Pure: every row it reads is
 * handed to it (`facts.ts`), so the page that shows what a person holds, the
 * person's door, the desk's and Adminium itself are judged by one function —
 * before the locks, for the answer, and again under them, for the save.
 *
 * Checked in one order; the first that fails is the answer:
 *
 *   the class → the person → what stops them → another class at that time →
 *   when it opens → what pays → the places → the spot
 *
 * WHOSE. What pays is the person's own, or was bought for them:
 *  - a membership whose member is the person, whoever pays for it;
 *  - a pack held by whoever books, unless it was sold for somebody else;
 *  - a pack sold for the person, whoever holds it: the sale was the holder's
 *    yes, once. Facts carry no other: a holding of somebody else's is not
 *    listed, and one named is answered as one that does not exist.
 */
import type { BookOverride, BookWay } from '@adminium/manifest';

export type BookReason =
  // the class
  | 'closed'
  | 'started'
  // the person, and what stops them
  | 'person'
  | 'booked'
  | 'rules'
  | 'blocked'
  | 'owes'
  | 'age'
  | 'age-unknown'
  | 'overlap'
  | 'opens'
  // what pays
  | 'nothing'
  | 'no-membership'
  | 'starts'
  | 'ends'
  | 'cover'
  | 'week'
  | 'month'
  | 'no-pack'
  | 'pack-cover'
  | 'pack-from'
  | 'pack-ends'
  | 'used-up'
  | 'pack'
  | 'not-sold'
  | 'minor'
  | 'pays-off'
  | 'held'
  | 'not-free'
  | 'ask'
  // the places
  | 'full'
  | 'spot-needed'
  | 'spot'
  | 'spot-taken';

/** So many classes in a stretch of days, and how many are used. */
export interface Limit {
  of: number;
  used: number;
  /** The day it is counted anew. */
  resets: string;
}

export interface HeldMembership {
  /** The member row's key, as the booking names it. */
  id: string;
  name: string;
  /** Whose contract it is: the member, or a guardian. */
  payer: string;
  /** Current now; `startsOn` the day one that has not begun begins. */
  current: boolean;
  startsAt: number | null;
  /** Still there at the class. */
  lasts: boolean;
  /** The class's column its plan does not cover it by; null: it covers it. */
  missing: string | null;
  week: Limit | null;
  month: Limit | null;
  /** Classes of this week it was used for, limit or none. */
  thisWeek: number;
  /** From when this plan books the class; null: as anybody. */
  opensAt: number | null;
  /** The last day it is known to be there; null: it renews. */
  endsOn: string | null;
}

export interface HeldPack {
  id: string;
  name: string;
  left: number;
  of: number | null;
  /** Its last day. */
  until: string | null;
  payer: string;
  /** Why it does not pay for this class; null: it does. */
  reason: 'pack-cover' | 'pack-from' | 'pack-ends' | 'used-up' | 'pack' | null;
  /** The day it can be used from (`pack-from`). */
  from: string | null;
  /** The sale it came from; null: made by hand. */
  order: string | null;
}

export interface TakenPlace {
  key: string;
  online: boolean;
  spot: string | null;
}

/** A late cancel nobody has taken the place of yet. */
export interface LatePlace {
  key: string;
  online: boolean;
}

/** A booking of the person on this class, as it stands. */
export interface OwnBooking {
  key: string;
  /** It takes a place now. */
  takes: boolean;
  late: boolean;
  way: BookWay | null;
  spot: string | null;
  /** What paid for a late cancel is there no more (its pack withdrawn from, its membership ended): it is not taken back. */
  lost: 'pack' | 'ends' | null;
  /** The sale its pack came from. */
  order: string | null;
}

export interface Spot {
  key: string;
  number: number;
  /** Of this room, in use, and not out of order that day. */
  usable: boolean;
  /** Out of order until (its last day), where it is. */
  outUntil: string | null;
}

export interface BookFacts {
  now: number;
  session: {
    key: string;
    startsAt: number;
    endsAt: number;
    /** Planned, by the rule's own words. */
    bookable: boolean;
    opensAt: number | null;
    membersOpenAt: number | null;
    /** How many there are: no more than spots to stand on, where one is picked (`spots.ts`). */
    places: number;
    online: number | null;
    cancelUntil: number | null;
    sold: boolean;
    price: string | null;
    free: boolean;
  };
  person: { key: string; ok: boolean };
  /** Who books: the person themself, or a guardian of theirs; at the desk, who stands behind the booking. */
  caller: { key: string; minor: boolean | null };
  /** The class's ages against the person's: fits, does not, or cannot be told (no date of birth). */
  age: 'fits' | 'out' | 'unknown';
  /** The person's standing booking of this class. */
  own: OwnBooking | null;
  signed: boolean;
  /** Booking is stopped until; not counting the mark of a late cancel being taken back. */
  blockedUntil: number | null;
  /** Of the people named here, who owes something. */
  owing: ReadonlySet<string>;
  /** Another class the person has a place in at that time. */
  overlap: string | null;
  taken: readonly TakenPlace[];
  late: readonly LatePlace[];
  /** Places offered to somebody on the waiting list and not yet answered, this person's own left out; and the spots kept for them. */
  offered: number;
  offeredSpots: readonly string[];
  /** This person's own open offer, and the spot it keeps. */
  offer: { until: number; spot: string | null } | null;
  memberships: readonly HeldMembership[];
  packs: readonly HeldPack[];
  /** Whether a price can be paid online now. */
  paysOnline: boolean;
  /** Places the caller holds unpaid, over every class; and whether one was let go on this one. */
  holds: { open: number; lapsedHere: boolean };
  /** Null: no spot is picked in this room. */
  spots: readonly Spot[] | null;
}

export interface BookAsk {
  by: 'door' | 'desk' | 'list';
  want: { way: 'best' } | { way: BookWay; id?: string | undefined };
  /** The spot asked for; `prefer`: any free one, this one first. */
  spot?: string | { prefer: string | null } | null | undefined;
  override?: ReadonlySet<BookOverride> | undefined;
  /** At the desk: the place is held until it is paid by a link. */
  payByLink?: boolean | undefined;
}

export interface BookPlan {
  /** A late cancel taken back: the row that moves back; null: a new booking. */
  back: string | null;
  way: BookWay;
  membership: string | null;
  pack: string | null;
  /** The sale the pack that pays came from: the booking takes its turn, and none while it is being withdrawn from. */
  order: string | null;
  payer: string;
  spot: string | null;
  /** The late cancel this booking takes the place of. */
  fills: string | null;
  state: 'held' | 'booked' | 'came';
}

export interface Refusal {
  reason: BookReason;
  params: Record<string, unknown>;
}
export type Verdict = { ok: true; plan: BookPlan } | ({ ok: false } & Refusal);

/** One way to pay, as it is listed: the best first, those that do not pay after with why. */
export type WayOf =
  | { way: 'free' | 'single'; id: null; ok: boolean; reason: BookReason | null; params: Record<string, unknown> }
  | { way: 'membership'; id: string; held: HeldMembership; ok: boolean; reason: BookReason | null; params: Record<string, unknown> }
  | { way: 'pack'; id: string; held: HeldPack; ok: boolean; reason: BookReason | null; params: Record<string, unknown> };

/** How many places may wait for a payment at once, a person. */
export const HOLDS_MOST = 2;

const iso = (ms: number) => new Date(ms).toISOString();
const no = (reason: BookReason, params: Record<string, unknown> = {}): { ok: false } & Refusal => ({ ok: false, reason, params });

/** What stops the booking whatever pays for it; null when nothing does. */
export function stoppedBy(facts: BookFacts, ask: Pick<BookAsk, 'by' | 'override'>): Refusal | null {
  const { session, now } = facts;
  const aside = (what: BookOverride) => ask.by === 'desk' && ask.override?.has(what) === true;
  if (!session.bookable) return { reason: 'closed', params: {} };
  // The desk books until the class is over: somebody walks in.
  if (now >= (ask.by === 'desk' ? session.endsAt : session.startsAt)) return { reason: 'started', params: {} };
  if (!facts.person.ok) return { reason: 'person', params: {} };
  if (facts.own !== null && !facts.own.late) return { reason: 'booked', params: { booking: facts.own.key } };
  if (facts.own?.late === true && facts.own.lost !== null) return { reason: facts.own.lost, params: {} };
  if (!facts.signed && ask.by !== 'desk') return { reason: 'rules', params: {} };
  if (facts.blockedUntil !== null && facts.blockedUntil > now && !aside('block')) return { reason: 'blocked', params: { until: iso(facts.blockedUntil) } };
  // A debt of the person's own, or of whoever books; somebody else's is not told (`waysOf`).
  if ((facts.owing.has(facts.person.key) || facts.owing.has(facts.caller.key)) && !aside('owes')) return { reason: 'owes', params: {} };
  if (facts.age !== 'fits' && !aside('age')) return { reason: facts.age === 'out' ? 'age' : 'age-unknown', params: {} };
  if (facts.overlap !== null) return { reason: 'overlap', params: { session: facts.overlap } };
  return null;
}

/** Every way to pay for the class, the best first; those that do not pay come after, each with why. */
export function waysOf(facts: BookFacts, ask: Pick<BookAsk, 'by' | 'override'>): WayOf[] {
  const { session, now } = facts;
  const online = ask.by !== 'desk';
  const opens = (at: number | null): Refusal | null => (online && at !== null && now < at ? { reason: 'opens', params: { at: iso(at) } } : null);
  const listed = <T extends WayOf>(way: Omit<T, 'ok' | 'reason' | 'params'>, refusal: Refusal | null): T => ({ ...way, ok: refusal === null, reason: refusal?.reason ?? null, params: refusal?.params ?? {} }) as T;
  const out: WayOf[] = [];

  const free = session.free || (ask.by === 'desk' && ask.override?.has('free') === true);
  if (free) out.push(listed({ way: 'free', id: null }, opens(session.opensAt)));

  /** Another person's debt: this way is shut and the studio is asked, with no word of why. */
  const debt = (payer: string): Refusal | null =>
    payer !== facts.caller.key && payer !== facts.person.key && facts.owing.has(payer) && !(ask.by === 'desk' && ask.override?.has('owes') === true) ? { reason: ask.by === 'desk' ? 'owes' : 'ask', params: {} } : null;

  const full = (limit: Limit | null, reason: 'week' | 'month'): Refusal | null => (limit !== null && limit.used >= limit.of ? { reason, params: { of: limit.of, resets: limit.resets } } : null);
  const memberships = facts.memberships.map((held): Extract<WayOf, { way: 'membership' }> => {
    const earliest = [session.opensAt, session.membersOpenAt, held.opensAt].filter((at): at is number => at !== null);
    const refusal: Refusal | null = !held.current
      ? { reason: 'starts', params: held.startsAt === null ? {} : { at: iso(held.startsAt) } }
      : !held.lasts
        ? { reason: 'ends', params: held.endsOn === null ? {} : { on: held.endsOn } }
        : held.missing !== null
          ? { reason: 'cover', params: { of: held.missing } }
          : (debt(held.payer) ??
            // (Nothing says when it opens for anybody: it is open.)
            (session.opensAt === null ? null : opens(Math.min(...earliest))) ??
            full(held.week, 'week') ??
            full(held.month, 'month'));
    return listed({ way: 'membership', id: held.id, held }, refusal);
  });
  const left = (held: HeldMembership) => Math.min(...[held.week, held.month].map((limit) => (limit === null ? Number.MAX_SAFE_INTEGER : limit.of - limit.used)));
  memberships.sort((a, b) => left(b.held) - left(a.held) || (b.held.endsOn ?? '9999').localeCompare(a.held.endsOn ?? '9999') || a.id.localeCompare(b.id));
  out.push(...memberships);

  const packs = facts.packs.map((held): Extract<WayOf, { way: 'pack' }> => {
    const refusal: Refusal | null = held.reason !== null ? { reason: held.reason, params: held.reason === 'pack-from' && held.from !== null ? { on: held.from } : {} } : (debt(held.payer) ?? opens(session.opensAt));
    return listed({ way: 'pack', id: held.id, held }, refusal);
  });
  // The one that ends sooner, then the one with fewer left: as the add-on that keeps them uses them.
  packs.sort((a, b) => (a.held.until ?? '9999').localeCompare(b.held.until ?? '9999') || a.held.left - b.held.left || a.id.localeCompare(b.id));
  out.push(...packs);

  if (session.sold) {
    const refusal: Refusal | null =
      facts.caller.minor === null
        ? { reason: 'age-unknown', params: {} }
        : facts.caller.minor
          ? { reason: 'minor', params: {} }
          : (opens(session.opensAt) ??
            (online && !facts.paysOnline ? { reason: 'pays-off', params: {} } : null) ??
            // A place kept unpaid is kept from everybody: two at most, and none again where one was let go.
            (online && (facts.holds.open >= HOLDS_MOST || facts.holds.lapsedHere) ? { reason: 'held', params: {} } : null));
    out.push(listed({ way: 'single', id: null }, refusal));
  }
  return [...out.filter((one) => one.ok), ...out.filter((one) => !one.ok)];
}

/** Whether nobody more gets in by this door: every place taken, or — online — every place that is booked online. */
export function fullFor(facts: Pick<BookFacts, 'session' | 'offered'>, by: BookAsk['by'], taken: { all: number; online: number }): boolean {
  if (taken.all + facts.offered >= facts.session.places) return true;
  return by !== 'desk' && facts.session.online !== null && taken.online + facts.offered >= facts.session.online;
}

/** The late cancel a new booking takes the place of: the one but for which it would have been turned away; none when the class had room beside it. */
function filledBy(facts: BookFacts, by: BookAsk['by'], taken: { all: number; online: number }): string | null {
  // (Their own, taken back, is nobody's place to fill.)
  const late = facts.late.filter((one) => one.key !== facts.own?.key);
  if (late.length === 0) return null;
  if (taken.all + facts.offered + late.length >= facts.session.places) return late[0]!.key;
  const online = late.filter((one) => one.online);
  if (by !== 'desk' && online.length > 0 && facts.session.online !== null && taken.online + facts.offered + online.length >= facts.session.online) return online[0]!.key;
  return null;
}

export function spotFor(facts: BookFacts, ask: BookAsk, own: string | null): { ok: true; spot: string | null } | ({ ok: false } & Refusal) {
  if (facts.spots === null) return typeof ask.spot === 'string' ? no('spot') : { ok: true, spot: null };
  const free = (key: string) => !facts.taken.some((one) => one.spot === key) && !facts.offeredSpots.includes(key);
  const usable = (key: string) => facts.spots!.some((spot) => spot.key === key && spot.usable);
  if (typeof ask.spot === 'string') {
    if (!usable(ask.spot)) return no('spot');
    return free(ask.spot) ? { ok: true, spot: ask.spot } : no('spot-taken');
  }
  // A late cancel taken back sits where it sat, while nobody else does.
  if (own !== null && usable(own) && free(own)) return { ok: true, spot: own };
  if (ask.spot === null || ask.spot === undefined) {
    // The spot they were offered is theirs without being named.
    const kept = facts.offer?.spot ?? null;
    return kept !== null && usable(kept) && free(kept) ? { ok: true, spot: kept } : no('spot-needed');
  }
  const { prefer } = ask.spot;
  if (prefer !== null && usable(prefer) && free(prefer)) return { ok: true, spot: prefer };
  const found = [...facts.spots].sort((a, b) => a.number - b.number).find((spot) => spot.usable && free(spot.key));
  return found === undefined ? no('spot-needed') : { ok: true, spot: found.key };
}

/** The verdict, with everything the save needs to write. */
export function judgeBook(facts: BookFacts, ask: BookAsk): Verdict {
  const stopped = stoppedBy(facts, ask);
  if (stopped !== null) return no(stopped.reason, stopped.params);
  const started = facts.now >= facts.session.startsAt;
  const taken = { all: facts.taken.length, online: facts.taken.filter((one) => one.online).length };

  // ── a late cancel taken back: what was kept is what pays ──
  const own = facts.own;
  if (own !== null) {
    if (fullFor(facts, ask.by, taken)) return no('full');
    const spot = spotFor(facts, ask, own.spot);
    if (!spot.ok) return spot;
    return { ok: true, plan: { back: own.key, way: own.way ?? 'free', membership: null, pack: null, order: own.order, payer: facts.caller.key, spot: spot.spot, fills: filledBy(facts, ask.by, taken), state: 'booked' } };
  }

  // ── what pays ──
  const ways = waysOf(facts, ask);
  let way: WayOf;
  if (ask.want.way === 'best') {
    // Money needs the person's own press: a price is never chosen for them.
    const best = ways.find((one) => one.ok && one.way !== 'single');
    if (best === undefined) {
      const held = ways.find((one) => one.way !== 'single' && one.reason !== null);
      return held === undefined ? no('nothing') : no(held.reason!, held.params);
    }
    way = best;
  } else {
    const { way: wanted, id } = ask.want;
    const among = ways.filter((one) => one.way === wanted && (id === undefined || one.id === id));
    const found = among.find((one) => one.ok) ?? among[0];
    if (found === undefined) return no(wanted === 'membership' ? 'no-membership' : wanted === 'pack' ? 'no-pack' : wanted === 'single' ? 'not-sold' : 'not-free');
    if (!found.ok) return no(found.reason!, found.params);
    way = found;
  }

  // ── the places, and the spot ──
  if (fullFor(facts, ask.by, taken)) return no('full');
  const spot = spotFor(facts, ask, null);
  if (!spot.ok) return spot;
  const payer = way.way === 'membership' || way.way === 'pack' ? way.held.payer : facts.caller.key;
  return {
    ok: true,
    plan: {
      back: null,
      way: way.way,
      membership: way.way === 'membership' ? way.id : null,
      pack: way.way === 'pack' ? way.id : null,
      order: way.way === 'pack' ? way.held.order : null,
      payer,
      spot: spot.spot,
      fills: filledBy(facts, ask.by, taken),
      state: way.way === 'single' && (ask.by !== 'desk' || ask.payByLink === true) ? 'held' : started ? 'came' : 'booked',
    },
  };
}

/** What a cancel is now: in time, late, a place not paid for yet, or none that can be made. */
export function cancelIs(row: { takes: boolean; held: boolean; booked: boolean; freeUntil: number | null }, session: Pick<BookFacts['session'], 'startsAt' | 'cancelUntil'>, now: number): 'free' | 'late' | 'let-go' | 'started' | 'none' {
  if (!row.takes || (!row.held && !row.booked)) return 'none';
  if (now >= session.startsAt) return row.held ? 'let-go' : 'started';
  if (row.held) return 'let-go';
  return now < freeUntilOf(row.freeUntil, session) ? 'free' : 'late';
}

/** Until when a booking is given back for nothing: the class's own moment, or a later one of the booking's (moved up from the list; a class moved to another day since keeps the class's). */
export function freeUntilOf(own: number | null, session: Pick<BookFacts['session'], 'startsAt' | 'cancelUntil'>): number {
  const cancelUntil = session.cancelUntil ?? session.startsAt;
  return Math.min(session.startsAt, own === null ? cancelUntil : Math.max(own, cancelUntil));
}
