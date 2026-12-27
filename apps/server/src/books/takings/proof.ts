// SPDX-License-Identifier: MIT
/**
 * The books against the rows of an app as they are now, order by order. ONE
 * RULE: what a row says and the books do not hold is named, with the reason;
 * and so is what the books hold and no row says any more. Only what ARRIVED
 * counts as in the books: an entry that waits, or that somebody left out, is
 * written down here and nowhere else. What a person has seen to by hand stands
 * in a list of its own, and what has no day beside the months.
 */
import { outsideSendsRepo, type BookedPart, type BooksSeen, type BooksSeenPart, type MetaDb, type OutsideChannel, type PartFigures } from '@adminium/meta';

import type { BooksAnswers, BooksProof, BooksUndated, BooksWhy } from '../sources.js';
import { idOf, unbookedOf } from './day.js';
import { triedFigures, dayIsOver, type Days } from './days.js';
import { leftOpen, minus, plus, tidy, type Figures } from './figures.js';
import type { AppPlace } from './places.js';
import { createRows, dayAt, shiftDay, type Span } from './read.js';
import { isEqual, noLists, put, seenRow, type ProofLists, type Unseen } from './seen.js';
import { arrived, createStandings, daySourceOf, drawerLeft, FAR_DAYS, orderOf, ownerOf, reached, rowName, sumOf, type Held, type Standing, type StandingDrawer, type Wishes } from './standing.js';

/** Why an entry that is written down is not in the books. */
export function whyOfEntry(state: BookedPart['state']): BooksWhy {
  if (state === 'prepared') return 'needs-yes';
  if (state === 'needs-you' || state === 'closed-month') return state;
  return state === 'left-out' ? 'left-out' : 'on-its-way';
}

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
  into(lists: ProofLists, row: Omit<Unseen, 'why' | 'entry' | 'figures' | 'day' | 'byHand'>, owner: string | null, marks: readonly BooksSeen[]): void {
    // Two halves of an order that wait for the same reason may add up to nothing: it is missing all the same.
    for (const { why, entry, day, figures, parts } of this.found.values()) put(lists, { ...row, figures: tidy(figures) as PartFigures, why, entry, day, byHand: { owner, parts: parts.size === 0 ? null : [...parts.values()] } }, marks);
  }
}

/** So many lines without a day are named, the newest; and so many orders are looked through for them. */
const UNDATED_MOST = 500;
const UNDATED_LOOKED = 10_000;

/** Whether the rows of an order leave a day unsaid. */
const lacksDay = (one: Standing): boolean => one.family !== null && ((one.family.order.is === 'sold' && one.family.order.soldDay === null) || [...one.family.payments, ...one.family.refunds].some((row) => row.day === null));

export function createDaysProof(deps: { meta: MetaDb; now: () => number; days: Pick<Days, 'openedOf'> }) {
  const { meta, now, days } = deps;
  const repo = outsideSendsRepo(meta);
  const { wishesOf, standings, drawersOf, drawerKeys } = createStandings(meta);

  /** What of an order the books do not hold, or hold and should not. `undated`: only what no day can be found for. */
  function missingOf(one: Standing, wishes: Wishes, today: string, to: string, undated = false): Missing {
    const out = new Missing();
    const held = one.state.booked.filter(arrived);
    if (one.tried || one.family === null) {
      // Nothing goes on by itself, so a person has to know.
      if (!undated) out.add(one.tried ? 'sample' : 'row-gone', null, minus({}, sumOf(held.filter((part) => !part.aspect.startsWith('open')))));
      return out;
    }
    const { onlyTried } = one;
    if (onlyTried !== null && (onlyTried.day === null ? undated : !undated && onlyTried.day >= wishes.start && onlyTried.day <= to)) out.add('test-payment', one.noSale[0]?.sendId ?? null, triedFigures(one, onlyTried.day), { day: onlyTried.day });
    const written = new Map<string, Held>();
    for (const part of one.state.booked) if (!arrived(part) && part.dead !== true && part.part !== null) written.set(idOf(part), part);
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
      out.add('other-currency', null, sumOf(other), { day: dayOf(other[0]?.part ?? null) });
    }
    const joined = one.family.payments.some((row) => row.day !== null && row.day >= wishes.start);
    // Of an order that has nothing in an entry nobody comes by for a row without a day.
    const own = joined || one.state.booked.some((part) => (undated ? part.part !== null && part.dead !== true : true));
    for (const { event, again, figures } of unbookedOf({ ...one.state, booked: held })) {
      if (undated) {
        if (!own && !again && event.when !== 'own' && event.day === null) out.add('incomplete', null, figures, { part: event });
        continue;
      }
      // Before the first day it is the owner's own matter; after the time asked about it is not asked about, also where it is written down already.
      if (!again && event.when === 'own' && event.day !== null && (event.day < wishes.start || event.day > to)) continue;
      const there = written.get(idOf(event));
      const at = { day: event.day, part: event };
      if (there !== undefined) out.add(whyOfEntry(there.part!.state), there.part!.sendId, figures, { day: dayOf(there.part) });
      else if (one.apart) out.add('left-out', taken?.sendId ?? null, figures, { day: dayOf(taken) });
      else if (again) {
        const why = !wishes.corrections ? 'corrections-off' : reached(one, today) ? 'next-day' : 'too-old';
        out.add(why, null, figures, why === 'next-day' ? { day: today } : at);
      } else if (event.when === 'own') {
        if (event.day !== null) out.add(whyOfDay(event.day, wishes, today), null, figures, at);
      } else if (own) out.add('next-day', null, figures, { day: today });
      else if (!lost) out.add('incomplete', null, figures, at);
    }
    return out;
  }

  const whyOfDay = (day: string, wishes: Wishes, today: string): BooksWhy => (!dayIsOver(day, wishes, now()) ? 'day-not-over' : day >= shiftDay(today, -FAR_DAYS) || wishes.doneTo === null || day > wishes.doneTo ? 'next-look' : 'too-old');

  function missingOfDrawer(one: StandingDrawer, wishes: Wishes, today: string, to: string, undated = false): Missing {
    const out = new Missing();
    if (one.is !== 'there') {
      if (!undated) out.add(one.is === 'sample' ? 'sample' : 'row-gone', null, drawerLeft({ over: 0, booked: one.booked }, arrived));
      return out;
    }
    const figures = drawerLeft(one, arrived);
    const at = { day: one.day, part: { row: 'drawer' as const, key: one.key, aspect: 'drawer' } };
    const there = one.booked.find((part) => !arrived(part) && part.dead !== true)?.part;
    if (undated) {
      if (one.day === null && !one.booked.some((part) => part.part !== null && part.dead !== true)) out.add('incomplete', null, figures, at);
    } else if (there != null) out.add(whyOfEntry(there.state), there.sendId, figures, { day: daySourceOf(there.source)?.day ?? null });
    else if (one.booked.some(arrived)) {
      const why = !wishes.corrections ? 'corrections-off' : one.day !== null && one.day >= shiftDay(today, -FAR_DAYS) ? 'next-day' : 'too-old';
      out.add(why, null, figures, why === 'next-day' ? { day: today } : at);
    } else if (one.day !== null && one.day >= wishes.start && one.day <= to) out.add(whyOfDay(one.day, wishes, today), null, figures, at);
    return out;
  }

  /** The columns by which a payment of this table names what it is for, in any kind of takings. */
  const linksInto = (place: AppPlace, table: string): string[] => [...new Set(place.takings.flatMap((entry) => (entry.payments.id === table ? [entry.pay.link] : [])))];
  /** Each table of payments once, with one kind of takings that reads it. */
  const paymentTables = (place: AppPlace) => [...new Map(place.takings.map((entry) => [entry.payments.id, entry])).values()];

  const rowOf = (place: AppPlace, tableName: string, rowKey: string, label: string, currency: string) => ({ connectionId: place.connectionId, tableName, rowKey, label, currency });
  const marksOf = (wishes: Wishes, tableName: string, key: string): readonly BooksSeen[] => wishes.seen.ofRow.get(rowName(tableName, key)) ?? [];

  /** Somebody called it a real sale, and nothing but that makes it one. */
  function sayReal(one: Standing, entry: string, row: ReturnType<typeof rowOf>, wishes: Wishes, lists: ProofLists): void {
    const said = one.saidReal ? wishes.real.get(`${entry}~${one.key}`) : undefined;
    if (said !== undefined) lists.real.push({ ...row, figures: triedFigures(one, one.family!.order.soldDay) as PartFigures, why: 'real-sale', entry: null, day: one.family?.order.soldDay ?? null, seen: '', id: said.id, by: said.by, at: said.at, note: null });
  }

  /** Money that names no order. */
  async function looseOf(place: AppPlace, wishes: Wishes, span: Span | null, lists: ProofLists, only?: ReadonlySet<string>): Promise<boolean> {
    for (const entry of paymentTables(place)) {
      let found = 0;
      for await (const some of createRows(meta, place, entry, wishes.clock).loose(linksInto(place, entry.payments.id), span)) {
        for (const { key, day, figures } of some) {
          if (only !== undefined && !only.has(key)) continue;
          const marks = marksOf(wishes, entry.payments.id, key);
          const row = rowOf(place, entry.payments.id, key, key, place.currency ?? '');
          put(lists, { ...row, figures: figures as PartFigures, why: 'no-order', entry: null, day, byHand: { owner: null, parts: [{ row: 'payment', key, aspect: 'money', figures: figures as PartFigures }] } }, marks);
        }
        if (span === null && (found += some.length) >= UNDATED_MOST) return true;
      }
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
      for await (const page of rows.undated(wishes.start)) {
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
    const [first] = place.takings;
    if (first !== undefined && place.drawers.length > 0) {
      const rows = createRows(meta, place, first, wishes.clock);
      const keys = new Map<string, readonly string[]>();
      for (const drawer of place.drawers) keys.set(drawer.table.id, await rows.undatedOf(drawer.table, drawer.amount, drawer.at));
      for (const one of await drawersOf(channel, place, rows, wishes, { span: null, keys }, null, new Set())) {
        missingOfDrawer(one, wishes, today, today, true).into(lists, rowOf(place, one.table, one.key, one.key, place.currency ?? ''), null, marksOf(wishes, one.table, one.key));
      }
    }
    // Seen to, it counts as entered: it is known by what was said of it.
    const shown = new Set(lists.seen.map((one) => one.id));
    const seen = [...wishes.seen.ofRow.values()].flat().filter((mark) => mark.scope === 'undated' && mark.parts !== null && !shown.has(mark.id));
    return { place: place.place, app: place.appName, of: 'days', rows: [...lists.differ, ...lists.tried], seen: [...lists.seen, ...seen.map((mark) => seenRow(mark))], real: lists.real, more };
  }

  /** The rows of a time against the books. `only`: these rows alone, by their keys. */
  async function proof(channel: OutsideChannel, place: AppPlace, span: Span, answers: BooksAnswers, only?: ReadonlySet<string>): Promise<BooksProof> {
    const wishes = await wishesOf(channel, place, answers);
    const { clock, start } = wishes;
    const today = dayAt(now(), clock);
    const lists = noLists();
    let orders = 0;
    const answer = (): BooksProof => ({ place: place.place, app: place.appName, of: 'days', currency: place.currency, orders, equal: isEqual(lists), ...lists });
    const real: Span = { from: span.from < start ? start : span.from, to: span.to };
    if (real.to < real.from) return answer();

    // The rows of the time, and whatever the entries of its days hold: a row that is gone is in no table.
    const entries = await repo.inDays(channel.id, 'takings', `${place.place}~`, real.from, real.to);
    const booked = entries.owners.flatMap((owner) => orderOf(owner) ?? []);
    const opened = only === undefined ? await days.openedOf(channel, place) : [];
    for (const [i, entry] of place.takings.entries()) {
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
      if (i !== 0) continue;
      const which = only === undefined ? { span: real, keys: drawerKeys(place, entries.rows) } : { span: null, keys: new Map(place.drawers.map((drawer) => [drawer.table.id, [...only]])) };
      for (const one of await drawersOf(channel, place, rows, wishes, which, null, new Set())) {
        missingOfDrawer(one, wishes, today, real.to).into(lists, rowOf(place, one.table, one.key, one.day ?? one.key, place.currency ?? ''), null, marksOf(wishes, one.table, one.key));
        for (const mark of one.byHand) if (mark.scope === 'month') lists.seen.push(seenRow(mark, one.day));
      }
    }
    await looseOf(place, wishes, real, lists, only);
    return answer();
  }

  return { proof, undated };
}
