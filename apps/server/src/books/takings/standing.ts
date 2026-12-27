// SPDX-License-Identifier: MIT
/**
 * What the books hold of an app's orders and drawers, beside what their rows
 * say now. Whoever asks what goes on a day, what changed or what is missing
 * starts from here.
 *
 * Every row that is written down carries its OWNER: the order whose matter it
 * was then. So a payment that was moved to another order, or deleted, is still
 * known as the first one's, and neither of the two is left wrong in silence.
 */
import { currencyScale } from '@adminium/manifest';
import { booksRepo, outsideSendsRepo, type BookedPart, type BooksSeen, type MetaDb, type OutsideChannel } from '@adminium/meta';

import type { ResolvedTable } from '../../crud/identifiers.js';
import type { BooksAnswers } from '../sources.js';
import type { BookedFigures, DrawerState, FamilyState } from './day.js';
import { drawerFigures, minus, plus, type FigureRules, type Figures, type RowKind } from './figures.js';
import { pastOf, THEN, thenOf, type StartMarks } from './past.js';
import type { AppPlace, TakingsEntry } from './places.js';
import { breathe, minorOf, shiftDay, tableNameOf, type Clock, type LoadedFamily, type Rows, type Span } from './read.js';

/** What was open at the start, written down under this word and never sent. */
export const OPENING = 'opening';
/** The same where nothing was open: the days after count from there, and nobody has anything to look at. */
export const NOTHING_OPEN = 'nothing-open';
/** Nothing but a test payment stands for its money: written down under this word, with the sum it would have been. */
export const ONLY_TRIED = 'test-payment';
/** An order cancelled and paid back the same day leaves nothing to say: its rows are written down all the same. */
export const NOTHING = 'nothing';
/** The aspect of money that was given back as a figure before the start, in the opening. */
export const LESS = 'less';
/** How far back a change is still noticed. */
export const FAR_DAYS = 400;
const CHUNK = 200;

export interface DaySource {
  place: string;
  day: string;
  currency: string;
  nth: number;
  /** One order alone, taken out of its day. */
  alone: { entry: string; key: string } | null;
}
export function daySourceOf(source: string): DaySource | null {
  const [place, day, last, entry, ...key] = source.split('~');
  const said = /^([A-Z]{3})(?:#(\d{1,4}))?$/.exec(last ?? '');
  if (place === undefined || day === undefined || said === null || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return { place, day, currency: said[1]!, nth: Number(said[2] ?? 1), alone: entry === undefined || key.length === 0 ? null : { entry, key: key.join('~') } };
}
export const openingName = (place: string, currency: string): string => `${place}~open~${currency}`;
const isOpening = (part: Pick<BookedPart, 'source'>): boolean => part.source.split('~')[1] === 'open';

/** Whose matter a row is. */
export const ownerOf = (place: string, entry: string, key: string): string => `${place}~${entry}~${key}`;
export function orderOf(owner: string): { place: string; entry: string; key: string } | null {
  const [place, entry, ...key] = owner.split('~');
  return place === undefined || entry === undefined || key.length === 0 ? null : { place, entry, key: key.join('~') };
}

/** The states from which a send never takes in another row. */
export const FIXED: ReadonlySet<string> = new Set(['approved', 'looking', 'putting', 'unsure', 'sent', 'left-out']);
export const CLOSED: ReadonlySet<string> = new Set(['approved', 'looking', 'putting', 'unsure', 'sent']);
type Where = Pick<BookedPart, 'state' | 'code' | 'source'>;
export const isTrial = (part: Pick<Where, 'state' | 'code'>): boolean => part.state === 'left-out' && part.code === ONLY_TRIED;
const isGone = (part: Pick<Where, 'state' | 'code'>): boolean => part.state === 'left-out' && part.code === 'gone';
const isDead = (part: Pick<Where, 'state' | 'code'>): boolean => isTrial(part) || isGone(part);
/**
 * An order somebody took out of its day and that has not gone by itself:
 * nothing of it goes on any day meanwhile. One that has nothing left on that
 * day (it was put right with another date) falls into its new one.
 */
const isApart = (part: Where): boolean => part.state !== 'sent' && !isDead(part) && daySourceOf(part.source)?.alone != null;

/** A part that is written down, with the entry it is in. `part: null`: from before the books, in no entry of theirs. */
export interface Held extends BookedFigures {
  part: BookedPart | null;
}
/** Whether the books have it: it arrived, it was so before them, or it came to nothing in all. */
export const arrived = (one: Held): boolean => one.past === true || (one.part !== null && one.dead !== true && (one.part.state === 'sent' || isOpening(one.part) || (one.part.state === 'left-out' && one.part.code === NOTHING)));

const SHARED = /^(tips|rounding|cards|open|over)(\.|$)/;
/** A line of the books: an app's own sales, or what is the same in every app. */
export const lineName = (appKey: string, line: string): string => (SHARED.test(line) ? line : `${appKey}:${line}`);

/** What the owner has said, as the figures need it. */
export interface Wishes {
  clock: Clock;
  cardsTax: 'used' | 'sold';
  depositTax: boolean;
  corrections: boolean;
  start: string;
  /** The last day up to which this app's days were put together, without a gap. */
  doneTo: string | null;
  /** Thousandths of a percent, by line of the matching. */
  rates: ReadonlyMap<string, number>;
  /** Orders with nothing but a test payment that somebody says are real sales. */
  real: ReadonlyMap<string, { id: string; by: string; at: number }>;
  /** Lines of the proof that somebody has seen to by hand: of an order, by its owner's name, and by the row itself. */
  seen: { ofOrder: ReadonlyMap<string, readonly BooksSeen[]>; ofRow: ReadonlyMap<string, readonly BooksSeen[]> };
}
export const rowName = (tableName: string, key: string): string => `${tableName} ${key}`;
const grouped = <T>(some: readonly T[], by: (one: T) => string): Map<string, T[]> => some.reduce((map, one) => map.set(by(one), [...(map.get(by(one)) ?? []), one]), new Map<string, T[]>());

/** The places that tax a deposit when it arrives, by their money: the start of a question, which the owner answers. */
const DEPOSIT_TAX: ReadonlySet<string> = new Set(['EUR', 'GBP', 'PLN', 'CZK', 'DKK', 'SEK', 'HUF', 'RON', 'BGN']);
export const depositTaxStart = (currency: string | null): 'yes' | 'no' => (currency !== null && DEPOSIT_TAX.has(currency) ? 'yes' : 'no');

export interface Standing extends LoadedFamily {
  state: Omit<FamilyState, 'booked'> & { booked: readonly Held[] };
  /** Somebody took it out of its day. */
  apart: boolean;
  /** Something of it stands in a send that still changes with the rows. */
  waits: boolean;
  /** Where it was written down as no sale, for a test payment. */
  noSale: readonly BookedPart[];
  /** Other orders whose entries hold a row of this one. */
  others: readonly string[];
  /** What somebody has seen to of it, whose figures count as entered by hand. */
  byHand: readonly BooksSeen[];
}

export interface StandingDrawer extends DrawerState {
  booked: readonly Held[];
  waits: boolean;
  table: string;
  byHand: readonly BooksSeen[];
  is: 'there' | 'gone' | 'sample';
}

export const partsOfFamily = (one: LoadedFamily): { row: RowKind; key: string }[] => [
  { row: 'order', key: one.key },
  ...(one.family?.payments ?? []).map((row) => ({ row: 'payment' as const, key: row.key })),
  ...(one.family?.refunds ?? []).map((row) => ({ row: row.moved ? ('moved' as const) : ('refund' as const), key: row.key })),
];

/** What of a drawer is in no entry. */
export const drawerLeft = (one: Pick<StandingDrawer, 'over' | 'booked'>, counts: (part: Held) => boolean = (part) => part.dead !== true): Figures => minus(drawerFigures(one.over), sumOf(one.booked.filter(counts)));
export const sumOf = (some: readonly { figures: Figures }[]): Figures => some.reduce<Figures>((sum, one) => plus(sum, one.figures), {});

/** Whether the collector still comes by this order: one of its rows has a day it looks at. */
export function reached(one: LoadedFamily, today: string): boolean {
  const { family } = one;
  if (family === null) return false;
  const since = shiftDay(today, -FAR_DAYS);
  return [family.order.soldDay, family.order.rest?.day, ...family.payments.map((row) => row.day), ...family.refunds.map((row) => row.day)].some((day) => day != null && day >= since);
}

export function createStandings(meta: MetaDb) {
  const repo = outsideSendsRepo(meta);
  const store = booksRepo(meta);

  async function wishesOf(channel: OutsideChannel, place: AppPlace, answers: BooksAnswers): Promise<Wishes> {
    const [rules, matches, real, seen] = await Promise.all([store.rules(channel.id), store.matches(channel.id), store.realSales(channel.id, place.place), store.seen(channel.id, place.place)]);
    const mine = rules.find((one) => one.rule === `days:${place.place}`);
    return {
      clock: { timezone: place.timezone, ends: Number(answers.get('day-ends') ?? 0) },
      cardsTax: answers.get('cards-tax') === 'sold' ? 'sold' : 'used',
      depositTax: (answers.get('deposit-tax') ?? depositTaxStart(place.currency)) === 'yes',
      corrections: rules.some((one) => one.rule === 'corrections' && one.gear !== 'off'),
      start: mine !== undefined && mine.sinceDay > channel.startDay ? mine.sinceDay : channel.startDay,
      doneTo: mine?.doneTo ?? null,
      rates: new Map(matches.flatMap((one) => (one.rateBp === null || one.rateBp === undefined ? [] : [[one.line, one.rateBp * 10]]))),
      real: new Map(real.map((one) => [`${one.entry}~${one.rowKey}`, { id: one.id, by: one.setName, at: one.setAt }])),
      seen: { ofOrder: grouped(seen.filter((one) => one.owner !== null), (one) => one.owner!), ofRow: grouped(seen, (one) => rowName(one.tableName, one.rowKey)) },
    };
  }

  /** An order goes on at the rates it was first booked with, whatever is matched since. */
  function rulesOf(place: AppPlace, wishes: Wishes, booked: readonly { figures: Figures }[]): FigureRules {
    const used = new Map<string, number>();
    let cards: FigureRules['cardsTax'] | null = null;
    for (const { figures } of booked) {
      for (const [line, one] of Object.entries(figures)) if (line.startsWith('r.') && line !== THEN && typeof one === 'number') used.set(line.slice(2), one);
      if (figures['cards'] !== undefined || figures['m.cards'] !== undefined) cards ??= 'used';
      if (figures['r.cards'] !== undefined) cards = 'sold';
    }
    return { cardsTax: cards ?? wishes.cardsTax, rateOf: (line) => used.get(line) ?? wishes.rates.get(lineName(place.appKey, line)) ?? null };
  }

  /** The kind of a row that is written down, for one kind of takings. */
  function kindOf(entry: TakingsEntry, table: string): RowKind | null {
    for (const row of ['order', 'payment', 'refund', 'moved'] as const) if (tableNameOf(entry, row) === table && (row !== 'refund' || entry.refunds !== null)) return row;
    return null;
  }

  /** Orders with what of them is in the books. `id`: the send that is asked about, whose own rows are not "booked before". */
  async function standings(channel: OutsideChannel, place: AppPlace, entry: TakingsEntry, rows: Rows, wishes: Wishes, loaded: readonly LoadedFamily[], id: string | null, noted: ReadonlySet<string>): Promise<Standing[]> {
    const out: Standing[] = [];
    for (let at = 0; at < loaded.length; at += CHUNK) {
      out.push(...(await some(channel, place, entry, rows, wishes, loaded.slice(at, at + CHUNK), id, noted)));
      await breathe();
    }
    return out;
  }

  async function some(channel: OutsideChannel, place: AppPlace, entry: TakingsEntry, rows: Rows, wishes: Wishes, loaded: readonly LoadedFamily[], id: string | null, noted: ReadonlySet<string>): Promise<Standing[]> {
    const nameOf = (one: LoadedFamily): string => ownerOf(place.place, entry.word.id, one.key);
    const byOwner = new Map<string, { row: RowKind; part: BookedPart }[]>();
    for (const part of await repo.bookedOf(channel.id, loaded.map(nameOf))) {
      const row = part.connectionId === place.connectionId ? kindOf(entry, part.tableName) : null;
      if (row !== null) byOwner.set(part.owner!, [...(byOwner.get(part.owner!) ?? []), { row, part }]);
    }
    const keys = new Map<RowKind, Set<string>>();
    for (const one of loaded) for (const { row, key } of partsOfFamily(one)) keys.set(row, (keys.get(row) ?? new Set()).add(key));
    const byRow = new Map<string, BookedPart[]>();
    for (const [row, few] of keys) {
      for (const part of await repo.booked(channel.id, place.connectionId, tableNameOf(entry, row), [...few])) byRow.set(`${row} ${part.rowKey}`, [...(byRow.get(`${row} ${part.rowKey}`) ?? []), part]);
    }

    // An order that is not there any more, and its payments are another's by now.
    const elsewhere = new Map<string, Set<string>>();
    for (const one of loaded) {
      if (one.family !== null) continue;
      const paid = (byOwner.get(nameOf(one)) ?? []).filter(({ row, part }) => row === 'payment' && !isDead(part)).map(({ part }) => part.rowKey);
      const now = await rows.claimed(paid);
      if (now.length > 0) elsewhere.set(one.key, new Set((await rows.families(now)).flatMap((other) => partsOfFamily(other).filter(({ row }) => row !== 'order').map(({ row, key }) => `${row} ${key}`))));
    }

    return loaded.map((one): Standing => {
      const mine = byOwner.get(nameOf(one)) ?? [];
      const others = mine.filter(({ part }) => part.sendId !== id);
      const held = others.filter(({ part }) => part.aspect !== LESS).map(({ row, part }): Held => ({ row, key: part.rowKey, aspect: part.aspect, figures: (part.figures ?? {}) as Figures, part, ...(isDead(part) ? { dead: true } : {}) }));
      // The same rows as another order's: their names are taken, and what goes on here is a change.
      const foreign = partsOfFamily(one).flatMap(({ row, key }) => (byRow.get(`${row} ${key}`) ?? []).filter((part) => part.owner !== nameOf(one) && part.aspect !== LESS).map((part) => ({ row, part })));
      const moved = foreign.filter(({ part }) => part.sendId !== id && FIXED.has(part.state) && !isDead(part));
      const rules = rulesOf(place, wishes, held.filter((part) => part.dead !== true));
      const start = mine.filter(({ part }) => isOpening(part));
      const marks: StartMarks = {
        then: start.map(({ part }) => thenOf(part.figures?.[THEN])).find((is) => is !== null) ?? null,
        less: new Map(start.filter(({ part }) => part.aspect === LESS).map(({ part }) => [part.rowKey, Number(part.figures?.[LESS] ?? 0)])),
        lessFrom: shiftDay(wishes.start, -FAR_DAYS),
        soldOnce: one.soldOnce,
      };
      // Money that named no order when somebody saw to it, and names this one now, is known by itself.
      const loose = (one.family?.payments ?? []).flatMap((row) => (wishes.seen.ofRow.get(rowName(entry.payments.id, row.key)) ?? []).filter((mark) => mark.owner === null));
      const byHand = [...(wishes.seen.ofOrder.get(nameOf(one)) ?? []), ...loose].filter((mark) => mark.parts !== null);
      const hand = byHand.flatMap((mark) => mark.parts!.map((part): Held => ({ row: part.row as RowKind, key: part.key, aspect: part.aspect, figures: part.figures as Figures, past: true, part: null })));
      const past = one.family === null || one.tried ? [] : pastOf(one.family, wishes.start, marks, rules).map((part): Held => ({ ...part, part: null }));
      return {
        ...one,
        byHand,
        apart: others.some(({ part }) => isApart(part)),
        waits: others.some(({ part }) => !FIXED.has(part.state)),
        noSale: others.filter(({ part }) => isTrial(part)).map(({ part }) => part),
        others: [...new Set(moved.flatMap(({ part }) => (part.owner === null ? [] : [part.owner])))],
        state: {
          key: one.key,
          family: one.family,
          rules,
          booked: [...held, ...foreign.map(({ row, part }): Held => ({ row, key: part.rowKey, aspect: part.aspect, figures: {}, part, dead: true })), ...past, ...hand],
          own: mine.filter(({ part }) => part.sendId === id).map(({ row, part }) => ({ row, key: part.rowKey, aspect: part.aspect })),
          noted: noted.has(one.key),
          taxed: wishes.depositTax,
          moved: new Set(moved.map(({ row, part }) => `${row} ${part.rowKey}`)),
          ...(elsewhere.has(one.key) ? { elsewhere: elsewhere.get(one.key)! } : {}),
        },
      };
    });
  }

  /** Drawers counted in a time, and these by their keys, also where they are not there any more. */
  async function drawersOf(channel: OutsideChannel, place: AppPlace, rows: Rows, wishes: Wishes, which: { span: Span | null; keys: ReadonlyMap<string, readonly string[]> }, id: string | null, notes: ReadonlySet<string>): Promise<StandingDrawer[]> {
    const out: StandingDrawer[] = [];
    if (place.currency === null) return out;
    const scale = currencyScale(place.currency);
    for (const drawer of place.drawers) {
      const columns = [drawer.amount, drawer.at];
      const asked = which.keys.get(drawer.table.id) ?? [];
      const read = new Map([...(which.span === null ? [] : await rows.within(drawer.table, drawer.at, which.span, columns)), ...(await rows.byKeys(drawer.table, asked, columns))].map((row) => [rows.keyOf(drawer.table, row), row]));
      const keys = [...new Set([...read.keys(), ...asked])];
      const booked = await repo.booked(channel.id, place.connectionId, drawer.table.id, keys);
      for (const key of keys) {
        const row = read.get(key);
        const mine = booked.filter((part) => part.rowKey === key && part.owner === null);
        const others = mine.filter((part) => part.sendId !== id);
        const byHand = (wishes.seen.ofRow.get(rowName(drawer.table.id, key)) ?? []).filter((mark) => mark.parts !== null);
        out.push({
          key,
          table: drawer.table.id,
          is: row === undefined ? 'gone' : (await rows.isSample(drawer.table, row)) ? 'sample' : 'there',
          day: row === undefined ? null : rows.dayOf(drawer.table, drawer.at, row),
          over: row === undefined ? 0 : minorOf(row[drawer.amount], scale),
          byHand,
          booked: [
            ...others.map((part): Held => ({ row: 'drawer', key, aspect: part.aspect, figures: (part.figures ?? {}) as Figures, part, ...(isDead(part) ? { dead: true } : {}) })),
            ...byHand.flatMap((mark) => mark.parts!.map((part): Held => ({ row: 'drawer', key, aspect: part.aspect, figures: part.figures as Figures, past: true, part: null }))),
          ],
          own: mine.filter((part) => part.sendId === id).map((part) => ({ row: 'drawer', key, aspect: part.aspect })),
          noted: notes.has(key),
          waits: others.some((part) => !FIXED.has(part.state)),
        });
      }
    }
    return out;
  }

  /** The drawers among some written rows, by table. */
  const drawerKeys = (place: AppPlace, parts: readonly { tableName: string; rowKey: string }[]): Map<string, string[]> => {
    const out = new Map<string, string[]>();
    const tables = new Set(place.drawers.map((one: { table: ResolvedTable }) => one.table.id));
    for (const one of parts) if (tables.has(one.tableName)) out.set(one.tableName, [...(out.get(one.tableName) ?? []), one.rowKey]);
    return out;
  };

  return { wishesOf, rulesOf, standings, drawersOf, drawerKeys };
}
export type Standings = ReturnType<typeof createStandings>;
