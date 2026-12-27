// SPDX-License-Identifier: MIT
/**
 * The books against the rows of an app as they are now, order by order. ONE
 * RULE: what a row says and the books do not hold is named, with the reason;
 * and so is what the books hold and no row says any more. Only what ARRIVED
 * counts as in the books: an entry that waits, or that somebody left out, is
 * written down here and nowhere else.
 */
import { outsideSendsRepo, type BookedPart, type MetaDb, type OutsideChannel, type PartFigures } from '@adminium/meta';

import type { BooksAnswers, BooksProof, BooksWhy, ProvedRow } from '../sources.js';
import { idOf, unbookedOf } from './day.js';
import { triedFigures, dayIsOver, type Days } from './days.js';
import { minus, plus, tidy, type Figures } from './figures.js';
import type { AppPlace } from './places.js';
import { createRows, dayAt, shiftDay, type Span } from './read.js';
import { arrived, createStandings, drawerLeft, FAR_DAYS, orderOf, reached, sumOf, type Held, type Standing, type StandingDrawer, type Wishes } from './standing.js';

export type ProofLists = Record<'differ' | 'waiting' | 'apart' | 'tried' | 'open', ProvedRow[]>;
export const noLists = (): ProofLists => ({ differ: [], waiting: [], apart: [], tried: [], open: [] });
export const isEqual = (lists: ProofLists): boolean => lists.differ.length + lists.waiting.length + lists.apart.length + lists.tried.length === 0;

const LIST: Record<BooksWhy, keyof ProofLists> = {
  'day-not-over': 'waiting',
  'next-day': 'waiting',
  'next-look': 'waiting',
  'on-its-way': 'waiting',
  'needs-yes': 'waiting',
  'needs-you': 'waiting',
  'closed-month': 'waiting',
  'corrections-off': 'differ',
  'row-gone': 'differ',
  sample: 'differ',
  'too-old': 'differ',
  incomplete: 'differ',
  changed: 'differ',
  'left-out': 'apart',
  'test-payment': 'tried',
  open: 'open',
};
export const listOf = (why: BooksWhy): keyof ProofLists => LIST[why];

/** Why an entry that is written down is not in the books. */
export function whyOfEntry(state: BookedPart['state']): BooksWhy {
  if (state === 'prepared') return 'needs-yes';
  if (state === 'needs-you' || state === 'closed-month') return state;
  return state === 'left-out' ? 'left-out' : 'on-its-way';
}

const nothing = (figures: Figures): boolean => Object.keys(tidy(figures)).length === 0;

/** What is missing of one order or drawer, by reason and entry. */
class Missing {
  private readonly found = new Map<string, { why: BooksWhy; entry: string | null; figures: Figures }>();
  add(why: BooksWhy, entry: string | null, figures: Figures): void {
    if (nothing(figures)) return;
    const at = `${why} ${entry ?? ''}`;
    this.found.set(at, { why, entry, figures: plus(this.found.get(at)?.figures ?? {}, figures) });
  }
  into(lists: ProofLists, row: Omit<ProvedRow, 'why' | 'entry' | 'figures'>): void {
    // Two halves of an order that wait for the same reason may add up to nothing: it is missing all the same.
    for (const { why, entry, figures } of this.found.values()) lists[LIST[why]].push({ ...row, figures: tidy(figures) as PartFigures, why, entry });
  }
}

export function createDaysProof(deps: { meta: MetaDb; now: () => number; days: Pick<Days, 'openedOf'> }) {
  const { meta, now, days } = deps;
  const repo = outsideSendsRepo(meta);
  const { wishesOf, standings, drawersOf, drawerKeys } = createStandings(meta);

  /** What of an order the books do not hold, or hold and should not. */
  function missingOf(one: Standing, wishes: Wishes, today: string, to: string): Missing {
    const out = new Missing();
    const held = one.state.booked.filter(arrived);
    if (one.tried || one.family === null) {
      // Nothing goes on by itself, so a person has to know.
      const sum = minus({}, sumOf(held.filter((part) => !part.aspect.startsWith('open'))));
      out.add(one.tried ? 'sample' : 'row-gone', null, sum);
      return out;
    }
    if (one.onlyTried !== null && (one.onlyTried.day === null || (one.onlyTried.day >= wishes.start && one.onlyTried.day <= to))) out.add('test-payment', one.noSale[0]?.sendId ?? null, triedFigures(one, one.onlyTried.day));
    const written = new Map<string, Held>();
    for (const part of one.state.booked) if (!arrived(part) && part.dead !== true && part.part !== null) written.set(idOf(part), part);
    const taken = one.state.booked.find((part) => one.apart && part.part?.state === 'left-out' && !arrived(part) && part.dead !== true)?.part ?? null;
    // Neither a day nor an entry can be made of it.
    if (!/^[A-Z]{3}$/.test(one.currency)) {
      out.add('incomplete', null, sumOf(unbookedOf({ ...one.state, booked: held })));
      return out;
    }
    const own = one.state.booked.length > 0 || one.family.payments.some((row) => row.day !== null && row.day >= wishes.start);
    for (const { event, again, figures } of unbookedOf({ ...one.state, booked: held })) {
      const there = written.get(idOf(event));
      if (there !== undefined) out.add(whyOfEntry(there.part!.state), there.part!.sendId, figures);
      else if (one.apart) out.add('left-out', taken?.sendId ?? null, figures);
      else if (again) out.add(!wishes.corrections ? 'corrections-off' : reached(one, today) ? 'next-day' : 'too-old', null, figures);
      else if (event.when === 'own') {
        // Before the first day it is the owner's own matter; after the time asked about it is not asked about.
        if (event.day === null || event.day < wishes.start || event.day > to) continue;
        out.add(whyOfDay(event.day, wishes, today), null, figures);
      } else out.add(own ? 'next-day' : 'incomplete', null, figures);
    }
    return out;
  }

  const whyOfDay = (day: string, wishes: Wishes, today: string): BooksWhy => (!dayIsOver(day, wishes, now()) ? 'day-not-over' : day >= shiftDay(today, -FAR_DAYS) || wishes.doneTo === null || day > wishes.doneTo ? 'next-look' : 'too-old');

  function missingOfDrawer(one: StandingDrawer, wishes: Wishes, today: string, to: string): Missing {
    const out = new Missing();
    if (one.is !== 'there') {
      out.add(one.is === 'sample' ? 'sample' : 'row-gone', null, drawerLeft({ over: 0, booked: one.booked }, arrived));
      return out;
    }
    const figures = drawerLeft(one, arrived);
    const there = one.booked.find((part) => !arrived(part) && part.dead !== true)?.part;
    if (there != null) out.add(whyOfEntry(there.state), there.sendId, figures);
    else if (one.booked.some(arrived)) out.add(!wishes.corrections ? 'corrections-off' : one.day !== null && one.day >= shiftDay(today, -FAR_DAYS) ? 'next-day' : 'too-old', null, figures);
    else if (one.day !== null && one.day >= wishes.start && one.day <= to) out.add(whyOfDay(one.day, wishes, today), null, figures);
    return out;
  }

  return async function proof(channel: OutsideChannel, place: AppPlace, span: Span, answers: BooksAnswers): Promise<BooksProof> {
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
    const opened = await days.openedOf(channel, place);
    for (const [i, entry] of place.takings.entries()) {
      const rows = createRows(meta, place, entry, clock, wishes.real);
      const mine = (some: readonly { entry: string; key: string }[]): string[] => some.flatMap((one) => (one.entry === entry.word.id ? [one.key] : []));
      const asked = new Set([...(await rows.touched(real)), ...mine(booked)]);
      // Money of an older order may have moved since, on no day of its own.
      const older = [...mine(opened), ...(await rows.givenBack({ from: shiftDay(start, -FAR_DAYS), to: shiftDay(start, -1) }))].filter((key) => !asked.has(key));
      const undated = new Set((await rows.undated()).filter((key) => !asked.has(key) && !older.includes(key)));
      const all = [...asked, ...new Set(older), ...undated];
      for (let at = 0; at < all.length; at += 200) {
        for (const one of await standings(channel, place, entry, rows, wishes, await rows.families(all.slice(at, at + 200)), null, new Set())) {
          const row = { connectionId: place.connectionId, tableName: entry.orders.id, rowKey: one.key, label: one.family?.order.label ?? one.key, currency: one.currency };
          if (!one.tried && asked.has(one.key)) orders += 1;
          // One with a day of before the start is the owner's own matter, whatever else it lacks.
          if (undated.has(one.key) && (one.tried || (one.soldOnce !== null && one.soldOnce < start))) continue;
          missingOf(one, wishes, today, real.to).into(lists, row);
          if (one.tried || one.family === null || one.family.order.is === 'none' || one.apart) continue;
          const open = tidy(sumOf(one.state.booked.filter((part) => arrived(part) && part.aspect.startsWith('open'))));
          // What waits says already what will become of it.
          if (!nothing(open) && asked.has(one.key)) lists.open.push({ ...row, figures: open as PartFigures, why: 'open', entry: null });
        }
      }
      if (i !== 0) continue;
      for (const one of await drawersOf(channel, place, rows, { span: real, keys: drawerKeys(place, entries.rows) }, null, new Set())) {
        missingOfDrawer(one, wishes, today, real.to).into(lists, { connectionId: place.connectionId, tableName: one.table, rowKey: one.key, label: one.day ?? one.key, currency: place.currency ?? '' });
      }
    }
    return answer();
  };
}
