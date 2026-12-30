// SPDX-License-Identifier: MIT
/**
 * The books against the rows of an app as they are now, order by order. ONE
 * RULE: what a row says and the books do not hold is named, with the reason;
 * and so is what the books hold and no row says any more. Only what ARRIVED
 * counts as in the books: an entry that waits, or that somebody left out, is
 * written down here and nowhere else. What a person has seen to by hand stands
 * in a list of its own, and what has no day beside the months.
 */
import { booksRepo, outsideSendsRepo, type BookedPart, type BooksSeen, type BooksSeenPart, type MetaDb, type OutsideChannel, type OutsideSendState, type PartFigures } from '@adminium/meta';

import type { BooksAnswers, BooksCardsProof, BooksProof, BooksUndated, BooksWhy } from '../sources.js';
import { idOf, unbookedOf } from './day.js';
import { CARDS, triedFigures, dayIsOver, lastOver, type Days } from './days.js';
import { eventsOf, leftOpen, minus, onCards, plus, tidy, type Figures } from './figures.js';
import { createBefore, oldTakings } from './before.js';
import type { AppPlace } from './places.js';
import { breathe, createRows, createTables, dayAt, shiftDay, type Span } from './read.js';
import { isEqual, noLists, put, seenRow, type ProofLists, type Unseen } from './seen.js';
import { arrived, countedLeft, createStandings, daySourceOf, FAR_DAYS, isAsked, isDead, NOTHING, OPENING, openingName, orderOf, ownerOf, reached, rowName, sumOf, type Held, type Standing, type StandingCounted, type Wishes } from './standing.js';

/** Why an entry that is written down is not in the books. */
export function whyOfEntry(state: BookedPart['state']): BooksWhy {
  if (state === 'prepared') return 'needs-yes';
  if (state === 'needs-you' || state === 'closed-month') return state;
  return state === 'left-out' ? 'left-out' : 'on-its-way';
}

/** An app that may have a part in what is owed on gift cards. `since`: the first day it is booked from; null while its switch is off. */
export interface CardsApp {
  place: string;
  appKey: string;
  appName: string;
  connectionId: string;
  since: string | null;
  /** The last day up to which its days were looked through. */
  doneTo: string | null;
}

/** What happened on a day to what is owed on cards and is not in the books, by the app that did it. Null: by none. */
interface OnCards {
  key: string | null;
  day: string;
  amount: number;
}
/**
 * What was seen to, or is named elsewhere, takes from what differs on the day
 * it came up: the day of its row where that is known; else the first on which
 * just so much differs that way, or more; else one day after the other, until
 * nothing is left of it. A month before those days has nothing to do with it.
 */
class CardDays {
  private readonly days = new Map<string | null, Map<string, number>>();
  /** One sum for each app and day, however many rows there were. */
  get all(): OnCards[] {
    return [...this.days].flatMap(([key, days]) => [...days].flatMap(([day, amount]) => (amount === 0 ? [] : [{ key, day, amount }])));
  }
  add(key: string | null, day: string, amount: number): void {
    let days = this.days.get(key);
    if (days === undefined) this.days.set(key, (days = new Map()));
    days.set(day, (days.get(day) ?? 0) + amount);
  }
  /** Answers what it took, and from which days. */
  take(key: string | null, amount: number, first: string, day: string | null = null): { day: string; amount: number }[] {
    const sign = Math.sign(amount);
    const same = (day === null ? [...(this.days.get(key) ?? [])] : []).filter(([, left]) => left * sign > 0).sort(([a], [b]) => (a < b ? -1 : 1));
    const whole = day ?? (same.find(([, left]) => left === amount) ?? same.find(([, left]) => left * sign >= amount * sign))?.[0];
    const took: { day: string; amount: number }[] = [];
    let left = amount;
    for (const [at, some] of whole === undefined ? same : [[whole, amount] as const]) {
      if (left === 0) break;
      const now = some * sign < left * sign ? some : left;
      took.push({ day: at, amount: now });
      left -= now;
    }
    if (left !== 0) took.push({ day: first, amount: left });
    for (const one of took) this.add(key, one.day, -one.amount);
    return took;
  }
  until(day: string, of: (key: string | null) => boolean = () => true): number {
    return this.all.reduce((sum, one) => sum + (one.day <= day && of(one.key) ? one.amount : 0), 0);
  }
}
/** The day such a difference came up on, in the name of its part. */
const cardsPart = (day: string): string => `${CARDS}~${day}`;
const dayOfPart = (key: string): string => key.slice(CARDS.length + 1);

const nothing = (figures: Figures): boolean => Object.keys(tidy(figures)).length === 0;

/** What is missing of one order or drawer, by reason and entry. */
class Missing {
  private readonly found = new Map<string, { why: BooksWhy; entry: string | null; day: string | null; figures: Figures; parts: Map<string, BooksSeenPart> }>();
  /** `of`: the row it is a figure of; and the day it stands on, or will. */
  add(why: BooksWhy, entry: string | null, figures: Figures, of: { day?: string | null; part?: Pick<Held, 'row' | 'key' | 'aspect'> } = {}): void {
    if (nothing(figures)) return;
    const at = `${why} ${entry ?? ''}`;
    const known = this.found.get(at) ?? { why, entry, day: null, figures: {}, parts: new Map<string, BooksSeenPart>() };
    known.figures = plus(known.figures, figures);
    if (of.day != null && (known.day === null || of.day < known.day)) known.day = of.day;
    if (of.part !== undefined) {
      const { row, key, aspect } = of.part;
      known.parts.set(`${row} ${key} ${aspect}`, { row, key, aspect, figures: tidy(figures) as PartFigures });
    }
    this.found.set(at, known);
  }
  /** What of it no entry says, on gift cards. */
  onCards(): number[] {
    return [...this.found.values()].flatMap((one) => (one.entry === null && onCards(one.figures) !== 0 ? [onCards(one.figures)] : []));
  }
  into(lists: ProofLists, row: Omit<Unseen, 'why' | 'entry' | 'figures' | 'day' | 'byHand'>, owner: string | null, marks: readonly BooksSeen[]): void {
    // Two halves of an order that wait for the same reason may add up to nothing: it is missing all the same.
    for (const { why, entry, day, figures, parts } of this.found.values()) put(lists, { ...row, figures: tidy(figures) as PartFigures, why, entry, day, byHand: { owner, parts: parts.size === 0 ? null : [...parts.values()] } }, marks);
  }
}

/** So many lines without a day are named, the newest; and so many orders are looked through for them. */
const UNDATED_MOST = 500;
const UNDATED_LOOKED = 10_000;
/** So many days back an app's own days are asked whether they name a card that was used and is not booked. */
const LATE_DAYS = 7;

/** What counts as entered by hand, by row and matter: told apart from what was before the start, which nobody entered here. */
function handOf(marks: readonly BooksSeen[]): Map<string, BooksSeenPart> {
  const out = new Map<string, BooksSeenPart>();
  for (const part of marks.flatMap((mark) => mark.parts ?? [])) {
    const at = `${part.row} ${part.key} ${part.aspect}`;
    out.set(at, { ...part, figures: plus((out.get(at)?.figures ?? {}) as Figures, part.figures as Figures) as PartFigures });
  }
  return out;
}
/** Nothing of it is in an entry, and somebody has entered it by hand: no month comes by it. */
const onlyByHand = (one: Pick<Standing, 'byHand'>, booked: readonly Held[]): boolean => one.byHand.length > 0 && !booked.some((part) => part.part !== null && part.dead !== true);
/** Whether a month looks at this order: one of its rows has a day since the start. */
const inAMonth = ({ family }: Standing, start: string): boolean =>
  family !== null && [family.order.soldDay, family.order.rest?.day, ...family.payments.map((row) => row.day), ...family.refunds.map((row) => row.day)].some((day) => day != null && day >= start);

/** Whether the rows of an order leave a day unsaid. */
const lacksDay = (one: Standing): boolean => one.family !== null && ((one.family.order.is === 'sold' && one.family.order.soldDay === null) || [...one.family.payments, ...one.family.refunds].some((row) => row.day === null));

export function createDaysProof(deps: { meta: MetaDb; now: () => number; days: Pick<Days, 'openedOf' | 'cardsSince' | 'broughtAtStart' | 'notPaid'> }) {
  const { meta, now, days } = deps;
  const repo = outsideSendsRepo(meta);
  const store = booksRepo(meta);
  const { wishesOf, standings, countedOf, countedKeys, countedTables } = createStandings(meta);
  const old = createBefore(meta);

  /** What of an order the books do not hold, or hold and should not. `undated`: only what no day can be found for. */
  function missingOf(one: Standing, wishes: Wishes, today: string, to: string, undated = false): Missing {
    const out = new Missing();
    const held = one.state.booked.filter(arrived);
    // Somebody entered it by hand, and it is in no month: a change of it is said here or nowhere.
    const hand = undated && onlyByHand(one, one.state.booked) && !inAMonth(one, wishes.start) ? handOf(one.byHand) : null;
    if (one.tried || one.family === null) {
      for (const part of hand?.values() ?? []) out.add('by-hand', null, minus({}, part.figures as Figures), { part: part as Pick<Held, 'row' | 'key' | 'aspect'> });
      // Nothing goes on by itself, so a person has to know.
      if (!undated) out.add(one.tried ? 'sample' : 'row-gone', null, minus({}, sumOf(held.filter((part) => !part.aspect.startsWith('open')))));
      return out;
    }
    const { onlyTried } = one;
    if (onlyTried !== null && (onlyTried.day === null ? undated : !undated && onlyTried.day >= wishes.start && onlyTried.day <= to)) out.add('test-payment', one.noSale[0]?.sendId ?? null, triedFigures(one, onlyTried.day), { day: onlyTried.day });
    const written = new Map<string, Held[]>();
    for (const part of one.state.booked) if (!arrived(part) && part.dead !== true && part.part !== null) written.set(idOf(part), [...(written.get(idOf(part)) ?? []), part]);
    const taken = one.state.booked.find((part) => one.apart && part.part?.state === 'left-out' && !arrived(part) && part.dead !== true)?.part ?? null;
    const dayOf = (part: BookedPart | null): string | null => (part === null ? null : (daySourceOf(part.source)?.day ?? null));
    const lost = lacksDay(one);
    // Neither a day nor an entry can be made of it.
    if (!/^[A-Z]{3}$/.test(one.currency)) {
      if (undated === lost) for (const { event, figures } of unbookedOf({ ...one.state, booked: held })) out.add('incomplete', null, figures, { day: event.day, part: event });
      return out;
    }
    if (!undated) {
      const other = held.filter((part) => part.part !== null && !part.aspect.startsWith('open') && (daySourceOf(part.part.source)?.currency ?? one.currency) !== one.currency);
      // Handed over since, with an old day: its money was open at the start, and the books still owe it.
      if (one.then === 'none' && one.family.order.is === 'sold' && one.family.order.soldDay !== null && one.family.order.soldDay < wishes.start) for (const event of eventsOf(one.family, one.state.rules)) if (event.row === 'order' && event.aspect === 'sale') out.add('before-start', null, event.figures, { day: event.day, part: event });
      out.add('other-currency', null, sumOf(other), { day: dayOf(other[0]?.part ?? null) });
    }
    const joined = one.family.payments.some((row) => row.day !== null && row.day >= wishes.start);
    // Of an order that has nothing in an entry nobody comes by for a row without a day.
    const own = joined || one.state.booked.some((part) => (undated ? part.part !== null && part.dead !== true : true));
    for (const { event, again, figures, asks } of unbookedOf({ ...one.state, booked: held })) {
      if (undated) {
        if (own || event.when === 'own' || event.day !== null) continue;
        // A figure on a payment that says money went back is a change of that payment.
        const entered = hand?.has(`${event.row} ${event.key} ${event.aspect}`) === true || (event.row === 'payment' && hand?.has(`payment ${event.key} money`) === true);
        if (!again) out.add('incomplete', null, figures, { part: event });
        else if (entered) out.add('by-hand', null, figures, { part: event });
        continue;
      }
      // Before the first day it is the owner's own matter; after the time asked about it is not asked about, also where it is written down already.
      if (!again && event.when === 'own' && event.day !== null && (event.day < wishes.start || event.day > to)) continue;
      const all = written.get(idOf(event)) ?? [];
      // The day that was left out, and what changed of it since, are two entries with one reason each.
      const changes = all.filter((part) => isAsked({ kind: 'takings', source: part.part!.source }));
      const there = all.findLast((part) => !changes.includes(part)) ?? changes.pop();
      const at = { day: event.day, part: event };
      if (there !== undefined) {
        const waiting = changes.filter((part) => part.part!.state !== 'left-out');
        for (const part of waiting) out.add(whyOfEntry(part.part!.state), part.part!.sendId, part.figures, { day: dayOf(part.part) });
        out.add(whyOfEntry(there.part!.state), there.part!.sendId, minus(figures, sumOf(waiting)), { day: dayOf(there.part) });
      }
      else if (one.apart) out.add('left-out', taken?.sendId ?? null, figures, { day: dayOf(taken) });
      else if (again) {
        const why = !wishes.corrections ? 'corrections-off' : asks?.how === 'seen' ? 'by-hand' : reached(one, today) ? 'next-day' : 'too-old';
        out.add(why, null, figures, why === 'next-day' ? { day: today } : at);
      } else if (event.when === 'own') {
        if (event.day !== null) out.add(whyOfDay(event.day, wishes, today), null, figures, at);
      } else if (own) out.add('next-day', null, figures, { day: today });
      else if (!lost) out.add('incomplete', null, figures, at);
    }
    return out;
  }

  const whyOfDay = (day: string, wishes: Wishes, today: string): BooksWhy => (!dayIsOver(day, wishes, now()) ? 'day-not-over' : day >= shiftDay(today, -FAR_DAYS) || wishes.doneTo === null || day > wishes.doneTo ? 'next-look' : 'too-old');

  function missingOfCounted(one: StandingCounted, wishes: Wishes, today: string, to: string, undated = false): Missing {
    const out = new Missing();
    if (one.is !== 'there') {
      if (undated && onlyByHand(one, one.booked)) out.add('by-hand', null, countedLeft({ says: {}, booked: one.booked }, arrived), { part: { row: one.row, key: one.key, aspect: one.row } });
      if (!undated) out.add(one.is === 'sample' ? 'sample' : 'row-gone', null, countedLeft({ says: {}, booked: one.booked }, arrived));
      return out;
    }
    const figures = countedLeft(one, arrived);
    const at = { day: one.day, part: { row: one.row, key: one.key, aspect: one.row } };
    const there = one.booked.find((part) => !arrived(part) && part.dead !== true)?.part;
    if (undated) {
      if (one.day === null && !one.booked.some((part) => part.part !== null && part.dead !== true)) out.add(one.byHand.length > 0 ? 'by-hand' : 'incomplete', null, figures, at);
    } else if (one.unknown === true) {
      if (one.day !== null && one.day >= wishes.start && one.day <= to) out.add('no-way', null, figures, at);
    } else if (there != null) out.add(whyOfEntry(there.state), there.sendId, figures, { day: daySourceOf(there.source)?.day ?? null });
    else if (one.booked.some(arrived)) {
      const why = !wishes.corrections ? 'corrections-off' : one.day !== null && one.day >= shiftDay(today, -FAR_DAYS) ? 'next-day' : 'too-old';
      out.add(why, null, figures, why === 'next-day' ? { day: today } : at);
    } else if (one.day !== null && one.day >= wishes.start && one.day <= to) out.add(whyOfDay(one.day, wishes, today), null, figures, at);
    return out;
  }

  /** Each table of payments once, with one kind of takings that reads it. */
  const paymentTables = (place: AppPlace) => [...new Map(place.takings.map((entry) => [entry.payments.id, entry])).values()];

  const rowOf = (place: AppPlace, tableName: string, rowKey: string, label: string, currency: string) => ({ connectionId: place.connectionId, tableName, rowKey, label, currency });
  const marksOf = (wishes: Wishes, tableName: string, key: string): readonly BooksSeen[] => wishes.seen.ofRow.get(rowName(tableName, key)) ?? [];

  /** Somebody called it a real sale, and nothing but that makes it one. */
  function sayReal(one: Standing, entry: string, row: ReturnType<typeof rowOf>, wishes: Wishes, lists: ProofLists): void {
    const said = one.saidReal ? wishes.real.get(`${entry}~${one.key}`) : undefined;
    if (said !== undefined) lists.real.push({ ...row, figures: triedFigures(one, one.family!.order.soldDay) as PartFigures, why: 'real-sale', entry: null, day: one.family?.order.soldDay ?? null, seen: '', id: said.id, by: said.by, at: said.at, note: null });
  }

  const enteredOf = (marks: readonly BooksSeen[]): Figures => sumOf(marks.flatMap((mark) => (mark.parts ?? []).map((part) => ({ figures: part.figures as Figures }))));
  const looseRow = (place: AppPlace, table: string, key: string, figures: Figures, why: BooksWhy, day: string | null): Unseen => ({ ...rowOf(place, table, key, key, place.currency ?? ''), figures: figures as PartFigures, why, entry: null, day, byHand: { owner: null, parts: [{ row: 'payment', key, aspect: 'money', figures: figures as PartFigures }] } });

  /** Money without an order that somebody entered by hand, and that is not there any more. */
  async function looseGone(place: AppPlace, wishes: Wishes, entry: AppPlace['takings'][number], lists: ProofLists): Promise<void> {
    const { payments, pay } = entry;
    const entered = [...wishes.seen.ofRow.values()].filter((marks) => marks[0]!.tableName === payments.id && marks.some((mark) => mark.owner === null && mark.parts !== null));
    if (entered.length === 0) return;
    const rows = createRows(meta, place, entry, wishes.clock);
    const there = new Map((await rows.byKeys(payments, entered.map((marks) => marks[0]!.rowKey), [pay.amount, ...pay.links])).map((row) => [rows.keyOf(payments, row), row]));
    for (const marks of entered) {
      const key = marks[0]!.rowKey;
      const row = there.get(key);
      if (row !== undefined && (Number(row[pay.amount]) !== 0 || pay.links.some((link) => row[link] !== null))) continue;
      const left = tidy(minus({}, enteredOf(marks)));
      if (Object.keys(left).length > 0) put(lists, looseRow(place, payments.id, key, left, 'by-hand', null), marks);
    }
  }

  /** Money that names no order. */
  async function looseOf(place: AppPlace, wishes: Wishes, span: Span | null, lists: ProofLists, only?: ReadonlySet<string>): Promise<boolean> {
    for (const entry of paymentTables(place)) {
      let found = 0;
      for await (const some of createRows(meta, place, entry, wishes.clock).loose(span)) {
        for (const { key, day, figures } of some) {
          if (only !== undefined && !only.has(key)) continue;
          const marks = marksOf(wishes, entry.payments.id, key);
          // Only what is new since somebody saw to it: the figures add up once it names its order.
          const left = tidy(minus(figures, enteredOf(marks)));
          if (Object.keys(left).length > 0) put(lists, looseRow(place, entry.payments.id, key, left, marks.some((mark) => mark.parts !== null) ? 'by-hand' : 'no-order', day), marks);
          if (span !== null) for (const mark of marks) if (mark.scope === 'month' && mark.parts !== null) lists.seen.push(seenRow(mark, day));
        }
        if (span === null && (found += some.length) >= UNDATED_MOST) return true;
      }
      if (span === null) await looseGone(place, wishes, entry, lists);
    }
    return false;
  }

  /** Whatever an app has for the books and no day to put it on: the newest first. */
  async function undated(channel: OutsideChannel, place: AppPlace, answers: BooksAnswers): Promise<BooksUndated> {
    const wishes = await wishesOf(channel, place, answers);
    const today = dayAt(now(), wishes.clock);
    const lists = noLists();
    let more = false;
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, wishes.clock, wishes.real);
      const known = new Set<string>();
      // What somebody entered by hand is looked at whatever became of it: it may be no sale any more, or gone.
      const entered = [...wishes.seen.ofOrder].flatMap(([owner, marks]) => {
        const of = orderOf(owner);
        return of !== null && of.entry === entry.word.id && marks.some((mark) => mark.parts !== null) ? [of.key] : [];
      });
      const pages = async function* (): AsyncGenerator<string[]> {
        if (entered.length > 0) yield entered;
        yield* rows.undated(wishes.start);
      };
      for await (const page of pages()) {
        const keys = page.filter((key) => !known.has(key));
        for (const key of keys) known.add(key);
        for (let at = 0; at < keys.length; at += 200) {
          for (const one of await standings(channel, place, entry, rows, wishes, await rows.families(keys.slice(at, at + 200)), null, new Set())) {
            const row = rowOf(place, entry.orders.id, one.key, one.family?.order.label ?? one.key, one.currency);
            if (one.family?.order.soldDay === null) sayReal(one, entry.word.id, row, wishes, lists);
            missingOf(one, wishes, today, today, true).into(lists, row, ownerOf(place.place, entry.word.id, one.key), marksOf(wishes, entry.orders.id, one.key));
          }
        }
        if (lists.differ.length + lists.tried.length < UNDATED_MOST && known.size < UNDATED_LOOKED) continue;
        more = true;
        break;
      }
    }
    if (await looseOf(place, wishes, null, lists)) more = true;
    const counted = countedTables(place);
    if (counted.length > 0) {
      const tables = createTables(meta, place, wishes.clock);
      const keys = new Map<string, readonly string[]>();
      for (const { table, amount, at } of counted) {
        const entered = [...wishes.seen.ofRow.values()].filter((marks) => marks[0]!.tableName === table.id && marks.some((mark) => mark.parts !== null)).map((marks) => marks[0]!.rowKey);
        keys.set(table.id, [...new Set([...(await tables.undatedOf(table, amount, at)), ...entered])]);
      }
      for (const one of await countedOf(channel, place, tables, wishes, { span: null, keys }, null, new Set())) {
        missingOfCounted(one, wishes, today, today, true).into(lists, rowOf(place, one.table, one.key, one.key, place.currency ?? ''), null, marksOf(wishes, one.table, one.key));
      }
    }
    // Seen to, it counts as entered: it is known by what was said of it.
    const shown = new Set(lists.seen.map((one) => one.id));
    const seen = [...wishes.seen.ofRow.values()].flat().filter((mark) => mark.scope === 'undated' && mark.parts !== null && !shown.has(mark.id));
    return { place: place.place, app: place.appName, of: 'days', rows: [...lists.differ, ...lists.tried], seen: [...lists.seen, ...seen.map((mark) => seenRow(mark))], real: lists.real, more };
  }

  /**
   * What is left on the gift cards against what is owed on them in the books:
   * the start, and everything since on that one line, by every app that has a
   * part in it. A card sold, used or ended that nobody booked shows here.
   * `rest`: what of the difference no line of any app's own days says, by the
   * days it came up on.
   */
  async function cardsProof(channel: OutsideChannel, place: AppPlace, wishes: Wishes, to: string, apps: readonly CardsApp[], open: (place: string) => Promise<AppPlace | null>, answers: BooksAnswers): Promise<{ proof: BooksCardsProof; rest: { day: string; amount: number }[] } | null> {
    const known = new Map(apps.filter((one) => one.connectionId === place.connectionId).map((one) => [one.appKey, one]));
    // Only as far as all of them were looked through: what nobody has looked at yet is no difference.
    const last = [lastOver(wishes, now()), ...[...known.values()].flatMap((one) => (one.since === null ? [] : [one.doneTo ?? shiftDay(one.since > wishes.start ? one.since : wishes.start, -1)]))].sort()[0]!;
    if (place.currency === null || last < wishes.start || to < wishes.start) return null;
    const written = await repo.bySource(channel.id, OPENING, openingName(place.place, place.currency));
    // The entries first: one that is written meanwhile shows as waiting next time, and never as too much.
    const parts: { day: string; place: string; state: OutsideSendState; code: string | null; owner: string | null; on: number }[] = [];
    for await (const some of repo.onLines(channel.id, place.connectionId, place.currency, ['cards', 'm.cards'], wishes.start)) {
      for (const part of some) {
        const at = daySourceOf(part.source);
        if (at !== null && !isDead(part)) parts.push({ day: at.day, place: at.place, state: part.state, code: part.code, owner: part.owner, on: onCards((part.figures ?? {}) as Figures) });
      }
      await breathe();
    }
    const marks = (await store.seen(channel.id)).filter((mark) => mark.connectionId === place.connectionId);
    let found = await days.cardsSince(place, wishes);
    // A card may be sold between its two tables being read.
    if (found !== null && written !== null && found.total !== written.total) found = await days.cardsSince(place, wishes);
    if (found === null) return null;
    const { rows, total: start } = found;
    const sum = (some: readonly { on: number }[]): number => some.reduce((all, one) => all + one.on, 0);
    const keys = [...new Set([place.appKey, ...rows.flatMap((row) => row.from ?? []), ...parts.map((part) => [...known.values()].find((one) => one.place === part.place)?.appKey ?? part.place.split('.')[0]!)])];
    const sinceOf = (app: CardsApp | undefined): string | null => (app === undefined || app.since === null ? null : app.since > wishes.start ? app.since : wishes.start);

    // Day by day what the rows say and the books do not, then what somebody saw to.
    const line = new CardDays();
    const eve = shiftDay(wishes.start, -1);
    // Brought over since, with an old day: the start did not have it, and the books hold it already.
    const late = found.brought - (written === null ? found.brought : ((await days.broughtAtStart(written.id)) ?? found.brought));
    if (written !== null) line.add(null, eve, start - late - written.total);
    const dayOfRow = new Map(rows.map((row) => [row.key, row.day]));
    const byHand = new CardDays();
    for (const key of keys) {
      const app = known.get(key);
      const since = sinceOf(app);
      if (app === undefined || since === null) continue;
      for (const row of rows) if (row.from === key && row.day >= since) line.add(key, row.day, row.amount);
      for (const part of parts) if (part.place === app.place) line.add(key, part.day, -part.on);
      for (const mark of marks) {
        if (mark.place !== app.place || mark.rowKey === CARDS) continue;
        // A row that is gone counts for no sum of its own; what is owed on cards goes without it all the same.
        const gone = key === place.appKey && mark.parts === null && (mark.why === 'row-gone' || mark.why === 'sample') && mark.tableName === place.cards!.ledger.id && !dayOfRow.has(mark.rowKey);
        for (const { figures } of gone ? [mark] : (mark.parts ?? [])) {
          const on = onCards(figures as Figures);
          if (on === 0) continue;
          for (const took of line.take(key, on, eve, mark.tableName === place.cards!.ledger.id ? (dayOfRow.get(mark.rowKey) ?? null) : null)) byHand.add(key, took.day, took.amount);
        }
      }
    }
    for (const mark of marks) if (mark.place === place.place && mark.rowKey === CARDS) for (const part of mark.parts ?? []) byHand.add(null, dayOfPart(part.key), onCards(part.figures as Figures));
    for (const one of byHand.all) if (one.key === null) line.add(null, one.day, -one.amount);

    // Another app's own days may name it: once is enough.
    const listed = new CardDays();
    const others = (key: string | null): boolean => key !== place.appKey;
    const wanted = to < last ? to : last;
    if (line.until(wanted, others) !== 0 || line.until(last, others) !== 0) {
      for (const app of known.values()) {
        if (app.appKey === place.appKey || sinceOf(app) === null || (line.until(wanted, (key) => key === app.appKey) === 0 && line.until(last, (key) => key === app.appKey) === 0)) continue;
        for (const amount of await listedOf(channel, app, parts.flatMap((part) => (part.place === app.place ? (part.owner ?? []) : [])), last, answers, open)) {
          for (const took of line.take(app.appKey, amount, eve)) listed.add(app.appKey, took.day, took.amount);
        }
      }
    }

    const until = (day: string) => {
      const list = keys.map((key) => {
        const app = known.get(key);
        const since = sinceOf(app);
        const own = (some: string | null): boolean => some === key;
        const mine = parts.filter((part) => part.day <= day && (app === undefined ? part.place.split('.')[0] === key : part.place === app.place));
        const did = rows.filter((row) => row.from === key && row.day <= day);
        const cards = did.reduce((all, row) => all + row.amount, 0);
        // What was done with a card before the days of an app went is not in them, and no fault.
        const early = did.reduce((all, row) => all + (since === null || row.day < since ? row.amount : 0), 0);
        const booked = sum(mine.filter((part) => part.state === 'sent' || (part.state === 'left-out' && part.code === NOTHING)));
        const waiting = sum(mine.filter((part) => part.state !== 'sent' && part.state !== 'left-out'));
        // Whoever left it out enters it, or not: that is theirs, and no fault.
        const leftOut = sum(mine.filter((part) => part.state === 'left-out' && part.code !== NOTHING));
        return { key, app: app?.appName ?? key, on: since !== null, cards, booked, waiting, leftOut, byHand: byHand.until(day, own), listed: listed.until(day, own), differs: since === null ? 0 : line.until(day, own), notSent: since === null ? cards - booked - waiting - leftOut : early };
      });
      return { day, list, differs: line.until(day), rest: line.until(day, others) };
    };
    const latest = until(last);
    const at = to < last ? until(to) : latest;
    // Put right a day later, over the end of a month: it is right by now.
    const right = at.differs === 0 || latest.differs === 0;
    const cameUp = new Map<string, number>();
    if (!right && latest.rest !== 0 && at.rest !== 0) for (const one of line.all) if (others(one.key) && one.day <= at.day) cameUp.set(one.day, (cameUp.get(one.day) ?? 0) + one.amount);
    return {
      rest: [...cameUp].filter(([, amount]) => amount !== 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, amount]) => ({ day, amount })),
      proof: {
        day: at.day,
        start: start - late,
        startWritten: written?.total ?? null,
        brought: late + rows.reduce((all, row) => all + (row.from === null && row.day <= at.day ? row.amount : 0), 0),
        left: start + rows.reduce((all, row) => all + (row.day <= at.day ? row.amount : 0), 0),
        apps: at.list.filter((one) => one.on || one.cards !== 0 || one.booked !== 0).map(({ key: _key, ...one }) => one).sort((a, b) => (a.app < b.app ? -1 : 1)),
        byHand: byHand.until(at.day, (key) => key === null),
        notSent: at.list.reduce((all, one) => all + one.notSent, 0),
        differs: right ? 0 : at.differs,
      },
    };
  }

  /** What the lines of an app's own days name of gift cards that no entry says: of the orders booked with one, and of the last days. */
  async function listedOf(channel: OutsideChannel, app: CardsApp, owners: readonly string[], last: string, answers: BooksAnswers, open: (place: string) => Promise<AppPlace | null>): Promise<number[]> {
    const place = await open(app.place);
    if (place === null || place.takings.length === 0) return [];
    const wishes = await wishesOf(channel, place, answers);
    const booked = [...new Set(owners)].flatMap((owner) => orderOf(owner) ?? []);
    const out: number[] = [];
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, wishes.clock, wishes.real);
      const late = await rows.touched({ from: shiftDay(last, -LATE_DAYS), to: last });
      const all = [...new Set([...booked.flatMap((one) => (one.entry === entry.word.id ? [one.key] : [])), ...late])];
      for (let at = 0; at < all.length; at += 200) {
        for (const one of await standings(channel, place, entry, rows, wishes, await rows.families(all.slice(at, at + 200)), null, new Set())) out.push(...missingOf(one, wishes, dayAt(now(), wishes.clock), last).onCards());
      }
    }
    return out;
  }

  /** The rows of a time against the books. `only`: these rows alone, by their keys. `apps`: who else may have a part in the gift cards. */
  async function proof(channel: OutsideChannel, place: AppPlace, span: Span, answers: BooksAnswers, apps: readonly CardsApp[], open: (place: string) => Promise<AppPlace | null>, only?: ReadonlySet<string>): Promise<BooksProof> {
    const wishes = await wishesOf(channel, place, answers);
    const { clock, start } = wishes;
    const today = dayAt(now(), clock);
    const lists = noLists();
    let orders = 0;
    let cards: BooksCardsProof | null = null;
    /** Whose days were not looked through yet, so that nothing can be said of the cards. */
    let wait: string[] = [];
    const answer = (): BooksProof => ({ cardsWait: wait, place: place.place, app: place.appName, of: 'days', currency: place.currency, orders, equal: isEqual(lists) && (cards === null || cards.differs === 0), cards, ...lists });
    const real: Span = { from: span.from < start ? start : span.from, to: span.to };
    if (real.to < real.from) return answer();

    // The rows of the time, and whatever the entries of its days hold: a row that is gone is in no table.
    const entries = await repo.inDays(channel.id, 'takings', `${place.place}~`, real.from, real.to);
    const booked = entries.owners.flatMap((owner) => orderOf(owner) ?? []);
    const opened = only === undefined ? await days.openedOf(channel, place) : [];
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, clock, wishes.real);
      const mine = (some: readonly { entry: string; key: string }[]): string[] => some.flatMap((one) => (one.entry === entry.word.id ? [one.key] : []));
      const asked = new Set([...(only ?? (await rows.touched(real))), ...(only === undefined ? mine(booked) : [])]);
      // Money of an older order may have moved since, on no day of its own.
      const older = only !== undefined ? [] : [...mine(opened), ...(await rows.givenBack({ from: shiftDay(start, -FAR_DAYS), to: shiftDay(start, -1) }))].filter((key) => !asked.has(key));
      const all = [...asked, ...new Set(older)];
      for (let at = 0; at < all.length; at += 200) {
        for (const one of await standings(channel, place, entry, rows, wishes, await rows.families(all.slice(at, at + 200)), null, new Set())) {
          const row = rowOf(place, entry.orders.id, one.key, one.family?.order.label ?? one.key, one.currency);
          if (!one.tried && asked.has(one.key)) orders += 1;
          missingOf(one, wishes, today, real.to).into(lists, row, ownerOf(place.place, entry.word.id, one.key), marksOf(wishes, entry.orders.id, one.key));
          for (const mark of one.byHand) if (mark.scope === 'month' && asked.has(one.key)) lists.seen.push(seenRow(mark));
          if (asked.has(one.key) && one.family !== null && one.family.order.soldDay !== null) sayReal(one, entry.word.id, row, wishes, lists);
          if (one.tried || one.family === null || one.family.order.is === 'none' || one.apart || !asked.has(one.key)) continue;
          // What somebody entered by hand counts here too: it may have closed what the entries left open.
          const byHand = leftOpen(sumOf(one.byHand.flatMap((mark) => mark.parts!.map((part) => ({ figures: part.figures as Figures })))));
          const open = tidy(plus(sumOf(one.state.booked.filter((part) => arrived(part) && part.aspect.startsWith('open'))), byHand === 0 ? {} : { open: [-byHand, 0] }));
          // What waits says already what will become of it.
          if (leftOpen(open) !== 0) put(lists, { ...row, figures: open as PartFigures, why: 'open', entry: null, day: one.family.order.soldDay });
        }
      }
    }
    const which = only === undefined ? { span: real, keys: countedKeys(place, entries.rows) } : { span: null, keys: new Map(countedTables(place).map(({ table }) => [table.id, [...only]])) };
    for (const one of await countedOf(channel, place, createTables(meta, place, clock), wishes, which, null, new Set())) {
      if (one.row === 'card' && one.is === 'there') orders += 1;
      missingOfCounted(one, wishes, today, real.to).into(lists, rowOf(place, one.table, one.key, one.day ?? one.key, place.currency ?? ''), null, marksOf(wishes, one.table, one.key));
      for (const mark of one.byHand) if (mark.scope === 'month') lists.seen.push(seenRow(mark, one.day));
    }
    await looseOf(place, wishes, real, lists, only);
    for (const row of await old.named(channel, place, oldTakings(meta, place, wishes), start, today)) if (only === undefined || only.has(row.rowKey)) put(lists, row, marksOf(wishes, row.tableName, row.rowKey));
    if (place.cards?.way != null && (only === undefined || only.has(CARDS))) {
      const found = await cardsProof(channel, place, wishes, real.to, apps, open, answers);
      cards = found?.proof ?? null;
      if (cards === null && lastOver(wishes, now()) >= start) wait = apps.filter((one) => one.connectionId === place.connectionId && one.since !== null && one.since <= real.to && (one.doneTo === null || one.doneTo < start)).map((one) => one.appName).sort();
      const table = place.cards.cards.id;
      const rest = (found?.rest ?? []).reduce((sum, one) => sum + one.amount, 0);
      if (found !== null && rest !== 0) {
        const figures: PartFigures = { cards: [rest, 0] };
        put(lists, { ...rowOf(place, table, CARDS, place.appName, place.currency!), figures, why: 'cards-differ', entry: null, day: found.proof.day, byHand: { owner: null, parts: found.rest.map((one) => ({ row: 'card', key: cardsPart(one.day), aspect: 'card', figures: { cards: [one.amount, 0] } })) } });
      }
      for (const mark of marksOf(wishes, table, CARDS)) if (cards === null || (mark.parts ?? []).some((part) => dayOfPart(part.key) <= cards!.day)) lists.seen.push(seenRow(mark));
    }
    if (only !== undefined) return answer();
    for (const { entry, one, day, figures } of await days.notPaid(channel, place, real, answers)) put(lists, { ...rowOf(place, entry.orders.id, one.key, one.family!.order.label, one.currency), figures: figures as PartFigures, why: 'not-entered', entry: null, day });
    return answer();
  }

  return { proof, undated };
}
