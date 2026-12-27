// SPDX-License-Identifier: MIT
/**
 * An app's days as sources for the books: which days there are, what stands in
 * one, and what was open on the evening before the first.
 *
 * A day is named `<place>~<day>~<currency>`, an addition to one that went
 * already `…#2`, and an order that somebody took out of it `…~<entry>~<order>`.
 */
import { createHash } from 'node:crypto';

import { currencyScale } from '@adminium/manifest';
import { booksRepo, outsideSendsRepo, type BookedPart, type MetaDb, type OutsideChannel, type OutsidePart, type OutsideSend, type PartFigures } from '@adminium/meta';

import type { NamedRow, SendRow, SourceRef } from '../../outside-sends/service.js';
import type { AppDocument, AppDocumentAnswer, BooksAnswers, BooksLine, BooksProof, ProvedRow } from '../sources.js';
import { bookDay, unbookedOf, type BookedFigures, type DayBooked, type DayRules, type DrawerState, type FamilyState, type Unbooked } from './day.js';
import { drawerFigures, eventsOf, leftOpen, minus, openSplit, plus, tidy, type FigureRules, type Figures, type RowKind } from './figures.js';
import type { AppPlace, TakingsEntry } from './places.js';
import { createRows, dayAt, minorOf, MOVED_TABLE, shiftDay, startOf, tableNameOf, type Clock, type LoadedFamily, type Rows, type Span } from './read.js';

/** What was open at the start, written down under this word and never sent. */
export const OPENING = 'opening';
/** Nothing but a test payment made it a sale: written down under this word, with the sum it would have been. */
export const ONLY_TRIED = 'test-payment';
/** An order cancelled and paid back the same day leaves nothing to say: its rows are written down all the same. */
const NOTHING = 'nothing';
/** A day is put together this long after its end: a till that closes late is in it. */
const SETTLES_MS = 3 * 3_600_000;
/** How far back a change is still noticed: the last week at every look, the rest in turns. */
const NEAR_DAYS = 7;
const TURN_MS = 600_000;
const TURNS = 13;
const FAR_DAYS = 400;
const BATCH = 200;
const DRAWER = '@drawer';

export interface DaysDeps {
  meta: MetaDb;
  now: () => number;
}

const hash = (text: string, length: number): string => createHash('sha256').update(text).digest('hex').slice(0, length).toUpperCase();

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
const dayName = (place: string, day: string, currency: string, nth: number): string => `${place}~${day}~${currency}${nth === 1 ? '' : `#${String(nth)}`}`;
export const openingName = (place: string, currency: string): string => `${place}~open~${currency}`;

/** The states from which a send never takes in another row. */
const FIXED: ReadonlySet<string> = new Set(['approved', 'looking', 'putting', 'unsure', 'sent', 'left-out']);
const CLOSED: ReadonlySet<string> = new Set(['approved', 'looking', 'putting', 'unsure', 'sent']);
const isTrial = (part: Pick<BookedPart, 'state' | 'code'>): boolean => part.state === 'left-out' && part.code === ONLY_TRIED;
const isDead = (part: Pick<BookedPart, 'state' | 'code'>): boolean => isTrial(part) || (part.state === 'left-out' && part.code === 'gone');
/** An order somebody took out of its day and that has not gone by itself: nothing of it goes on any day meanwhile. */
const isApart = (part: Pick<BookedPart, 'state' | 'source' | 'code'>): boolean => part.state !== 'sent' && !isTrial(part) && daySourceOf(part.source)?.alone != null;

/** The rows of a send that are of one kind of takings, or may be: two kinds can share their payments' table. */
function rowsOf(entry: TakingsEntry, rows: readonly SendRow[]): { row: RowKind; key: string }[] {
  const kinds: [string, RowKind][] = [[entry.orders.id, 'order'], [entry.payments.id, 'payment'], ...(entry.refunds === null ? [] : [[entry.refunds.table.id, 'refund'] as [string, RowKind]]), [MOVED_TABLE, 'moved']];
  return rows.flatMap((one) => kinds.filter(([table]) => table === one.tableName).map(([, row]) => ({ row, key: one.rowKey })));
}

const SHARED = /^(tips|rounding|cards|open|over)(\.|$)/;
/** A line of the books: an app's own sales, or what is the same in every app. */
export const lineName = (appKey: string, line: string): string => (SHARED.test(line) ? line : `${appKey}:${line}`);

const WORDS: Record<string, string> = { sales: 'sales', delivery: 'delivery', packs: 'packs', memberships: 'memberships', cards: 'gift cards', tips: 'tips', rounding: 'rounding', open: 'open orders', over: 'cash over or short' };
function lineText(place: AppPlace, line: string): string {
  const [as = '', rate, where] = line.split('.');
  const percent = rate === undefined ? '' : ` ${String(Number(rate) / 100)}%`;
  return `${place.appName}: ${WORDS[as] ?? as}${percent}${where === undefined ? '' : ` ${where.toUpperCase()}`}`;
}

/** What the owner has said, as the figures need it. */
export interface Wishes {
  clock: Clock;
  cardsTax: 'used' | 'sold';
  depositTax: boolean;
  corrections: boolean;
  start: string;
  /** Thousandths of a percent, by line of the matching. */
  rates: ReadonlyMap<string, number>;
}

/** The places that tax a deposit when it arrives, by their money: the start of a question, which the owner answers. */
const DEPOSIT_TAX: ReadonlySet<string> = new Set(['EUR', 'GBP', 'PLN', 'CZK', 'DKK', 'SEK', 'HUF', 'RON', 'BGN']);
export const depositTaxStart = (currency: string | null): 'yes' | 'no' => (currency !== null && DEPOSIT_TAX.has(currency) ? 'yes' : 'no');

export function createDays(deps: DaysDeps) {
  const { meta, now } = deps;
  const repo = outsideSendsRepo(meta);
  const store = booksRepo(meta);

  async function wishesOf(channel: OutsideChannel, place: AppPlace, answers: BooksAnswers): Promise<Wishes> {
    const [rules, matches] = await Promise.all([store.rules(channel.id), store.matches(channel.id)]);
    const mine = rules.find((one) => one.rule === `days:${place.place}`);
    return {
      clock: { timezone: place.timezone, ends: Number(answers.get('day-ends') ?? 0) },
      cardsTax: answers.get('cards-tax') === 'sold' ? 'sold' : 'used',
      depositTax: (answers.get('deposit-tax') ?? depositTaxStart(place.currency)) === 'yes',
      corrections: rules.some((one) => one.rule === 'corrections' && one.gear !== 'off'),
      start: mine !== undefined && mine.sinceDay > channel.startDay ? mine.sinceDay : channel.startDay,
      rates: new Map(matches.flatMap((one) => (one.rateBp === null || one.rateBp === undefined ? [] : [[one.line, one.rateBp * 10]]))),
    };
  }

  /** An order goes on at the rates it was first booked with, whatever is matched since. */
  function rulesOf(place: AppPlace, wishes: Wishes, booked: readonly { figures: Figures }[]): FigureRules {
    const used = new Map<string, number>();
    let cards: FigureRules['cardsTax'] | null = null;
    for (const { figures } of booked) {
      for (const [line, one] of Object.entries(figures)) if (line.startsWith('r.') && typeof one === 'number') used.set(line.slice(2), one);
      if (figures['cards'] !== undefined || figures['m.cards'] !== undefined) cards ??= 'used';
      if (figures['r.cards'] !== undefined) cards = 'sold';
    }
    return { cardsTax: cards ?? wishes.cardsTax, rateOf: (line) => used.get(line) ?? wishes.rates.get(lineName(place.appKey, line)) ?? null };
  }

  interface Standing extends LoadedFamily {
    state: FamilyState;
    /** Somebody took it out of its day. */
    apart: boolean;
    /** Something of it stands in a send that still changes with the rows. */
    waits: boolean;
    /** Where it was written down as no sale, for a test payment. */
    noSale: readonly string[];
  }

  const partsOfFamily = (one: LoadedFamily): { row: RowKind; key: string }[] => [
    { row: 'order', key: one.key },
    ...(one.family?.payments ?? []).map((row) => ({ row: 'payment' as const, key: row.key })),
    ...(one.family?.refunds ?? []).map((row) => ({ row: row.moved ? ('moved' as const) : ('refund' as const), key: row.key })),
  ];

  /** Orders with what of them is in the books. `id`: the send that is asked about, whose own rows are not "booked before". */
  async function standings(channel: OutsideChannel, place: AppPlace, entry: TakingsEntry, wishes: Wishes, loaded: readonly LoadedFamily[], id: string | null, noted: ReadonlySet<string>): Promise<Standing[]> {
    const keys = new Map<RowKind, Set<string>>();
    for (const one of loaded) for (const { row, key } of partsOfFamily(one)) keys.set(row, (keys.get(row) ?? new Set()).add(key));
    const booked = new Map<string, BookedPart[]>();
    for (const [row, some] of keys) {
      for (const part of await repo.booked(channel.id, place.connectionId, tableNameOf(entry, row), [...some])) {
        const at = `${row} ${part.rowKey}`;
        booked.set(at, [...(booked.get(at) ?? []), part]);
      }
    }
    return loaded.map((one): Standing => {
      const all = partsOfFamily(one).flatMap(({ row, key }) => (booked.get(`${row} ${key}`) ?? []).map((part) => ({ row, part })));
      const others = all.filter(({ part }) => part.sendId !== id);
      const before = others.map(({ row, part }): BookedFigures => ({ row, key: part.rowKey, aspect: part.aspect, figures: (part.figures ?? {}) as Figures, ...(isDead(part) ? { dead: true } : {}) }));
      return {
        ...one,
        apart: others.some(({ part }) => isApart(part)),
        waits: others.some(({ part }) => !FIXED.has(part.state)),
        noSale: others.filter(({ part }) => isTrial(part)).map(({ part }) => part.source),
        state: {
          key: one.key,
          family: one.family,
          rules: rulesOf(place, wishes, before.filter((part) => part.dead !== true)),
          booked: before,
          own: all.filter(({ part }) => part.sendId === id).map(({ row, part }) => ({ row, key: part.rowKey, aspect: part.aspect })),
          noted: noted.has(one.key),
          taxed: wishes.depositTax,
        },
      };
    });
  }

  interface StandingDrawer extends DrawerState {
    waits: boolean;
    table: string;
  }
  async function drawersOf(channel: OutsideChannel, place: AppPlace, rows: Rows, wishes: Wishes, span: Span, id: string | null, notes: ReadonlySet<string>): Promise<StandingDrawer[]> {
    const out: StandingDrawer[] = [];
    if (place.currency === null) return out;
    const scale = currencyScale(place.currency);
    for (const drawer of place.drawers) {
      const read = await rows.within(drawer.table, drawer.at, span, [drawer.amount, drawer.at]);
      const tried = await Promise.all(read.map((row) => rows.isSample(drawer.table, row)));
      const found = read.filter((_, i) => !tried[i]);
      const booked = await repo.booked(channel.id, place.connectionId, drawer.table.id, found.map((row) => rows.keyOf(drawer.table, row)));
      for (const row of found) {
        const key = rows.keyOf(drawer.table, row);
        const mine = booked.filter((part) => part.rowKey === key);
        const others = mine.filter((part) => part.sendId !== id);
        out.push({
          key,
          table: drawer.table.id,
          day: rows.dayOf(drawer.table, drawer.at, row),
          over: minorOf(row[drawer.amount], scale),
          booked: others.map((part) => ({ row: 'drawer', key, aspect: part.aspect, figures: (part.figures ?? {}) as Figures, ...(isDead(part) ? { dead: true } : {}) })),
          own: mine.filter((part) => part.sendId === id).map((part) => ({ row: 'drawer', key, aspect: part.aspect })),
          noted: notes.has(key),
          waits: others.some((part) => !FIXED.has(part.state)),
        });
      }
    }
    return out;
  }

  const drawerLeft = (one: DrawerState): Figures => minus(drawerFigures(one.over), one.booked.filter((part) => part.dead !== true).reduce<Figures>((sum, part) => plus(sum, part.figures), {}));

  /** The currencies an app's takings come in: the one of its database, and any its orders name. */
  const currenciesOf = (place: AppPlace, found: Iterable<string>): string[] => [...new Set([...(place.currency === null ? [] : [place.currency]), ...found])].filter((one) => /^[A-Z]{3}$/.test(one));

  const isLive = (one: LoadedFamily): boolean => !one.tried;
  const differs = (left: Unbooked): boolean => Object.keys(tidy(left.figures)).length > 0;

  /** The days of one app that have something for the books and no send that takes it. */
  async function* collect(channel: OutsideChannel, place: AppPlace, answers: BooksAnswers, fresh: (kind: string, sources: readonly string[]) => Promise<string[]>): AsyncGenerator<SourceRef> {
    const wishes = await wishesOf(channel, place, answers);
    const { clock, start } = wishes;
    const today = dayAt(now(), clock);
    if (today < start || place.takings.length === 0) return;
    const over = (day: string): boolean => startOf(shiftDay(day, 1), clock) + SETTLES_MS <= now();

    // What was open before the first day comes first: a day after it counts from there.
    const opening = place.currency === null ? [] : [openingName(place.place, place.currency)];
    if ((await fresh(OPENING, opening)).length > 0) {
      for (const currency of currenciesOf(place, await openingCurrencies(channel, place, wishes))) yield { kind: OPENING, source: openingName(place.place, currency) };
      if ((await fresh(OPENING, opening)).length > 0) throw new Error('what was open at the start could not be read');
    }

    const wanted = new Map<string, Set<string>>();
    const want = (day: string, currency: string): void => void wanted.set(day, (wanted.get(day) ?? new Set()).add(currency));
    const turn = Math.floor(now() / TURN_MS) % TURNS;
    const near: Span = { from: shiftDay(today, 1 - NEAR_DAYS), to: today };
    const far: Span = turn === TURNS - 1 ? { from: shiftDay(today, -FAR_DAYS), to: shiftDay(today, -NEAR_DAYS * TURNS) } : { from: shiftDay(today, 1 - NEAR_DAYS * (turn + 2)), to: shiftDay(today, -NEAR_DAYS * (turn + 1)) };
    const since = (span: Span): Span | null => (span.to < start ? null : { from: span.from < start ? start : span.from, to: span.to });

    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, clock);
      const keys = new Set<string>();
      for (const span of [near, far]) {
        const real = since(span);
        if (real === null) continue;
        for (const key of span === far && turn === TURNS - 1 ? await rows.givenBack(real) : await rows.touched(real)) keys.add(key);
      }
      const all = [...keys];
      for (let at = 0; at < all.length; at += BATCH) {
        const loaded = (await rows.families(all.slice(at, at + BATCH))).filter(isLive);
        const seen: { entry: string; rowKey: string }[] = [];
        for (const one of await standings(channel, place, entry, wishes, loaded, null, new Set())) {
          if (one.apart) continue;
          const { onlyTried } = one;
          if (onlyTried === null) {
            // Real money came, or somebody handed it over: it is no longer among what was left out.
            if (one.noSale.length > 0) await repo.forgetWritten(channel.id, ONLY_TRIED, one.noSale);
          } else if (one.noSale.length === 0 && onlyTried.day !== null && onlyTried.day >= start && over(onlyTried.day)) {
            yield { kind: 'takings', source: `${dayName(place.place, onlyTried.day, one.currency, 1)}~${entry.word.id}~${one.key}` };
          }
          const mine = one.state.booked.some((part) => part.dead !== true) || (one.family?.payments ?? []).some((row) => row.day !== null && row.day >= start);
          for (const left of unbookedOf(one.state)) {
            if (!differs(left)) continue;
            if (!left.again && left.event.when === 'own') {
              if (left.event.day !== null && left.event.day >= start && over(left.event.day)) want(left.event.day, one.currency);
            } else if (left.again ? wishes.corrections && !one.waits : mine) seen.push({ entry: entry.word.id, rowKey: one.key });
          }
        }
        if (seen.length > 0) await store.note(channel.id, place.place, today, [...new Map(seen.map((one) => [one.rowKey, one])).values()], now());
      }
      if (entry !== place.takings[0]) continue;
      for (const span of [near, far]) {
        const real = since(span);
        if (real === null) continue;
        for (const one of await drawersOf(channel, place, rows, wishes, real, null, new Set())) {
          if (Object.keys(drawerLeft(one)).length === 0) continue;
          if (!one.booked.some((part) => part.dead !== true)) {
            if (one.day !== null && over(one.day)) want(one.day, place.currency!);
          } else if (wishes.corrections && !one.waits) await store.note(channel.id, place.place, today, [{ entry: DRAWER, rowKey: one.key }], now());
        }
      }
    }
    // A day on which something of another day was noticed. Once its entry went, what is left over is noticed anew.
    const noted = new Set<string>();
    for (let day = near.from; day <= near.to; day = shiftDay(day, 1)) {
      if (day < start || !over(day) || (await store.notesOn(channel.id, place.place, day)).length === 0) continue;
      for (const currency of currenciesOf(place, wanted.get(day) ?? [])) noted.add(`${day}~${currency}`);
    }

    const days = new Set([...[...wanted].flatMap(([day, some]) => [...some].map((currency) => `${day}~${currency}`)), ...noted]);
    for (const at of [...days].sort()) {
      const [day, currency] = at.split('~') as [string, string];
      const there = (await repo.beginning(channel.id, 'takings', dayName(place.place, day, currency, 1))).flatMap((send) => {
        const named = daySourceOf(send.source);
        return named === null || named.alone !== null ? [] : [{ send, nth: named.nth }];
      });
      const last = there.sort((a, b) => a.nth - b.nth).at(-1);
      // One that waits takes the row in by itself.
      if (last !== undefined && (!FIXED.has(last.send.state) || wanted.get(day)?.has(currency) !== true)) continue;
      yield { kind: 'takings', source: dayName(place.place, day, currency, (last?.nth ?? 0) + 1) };
    }
  }

  const wordFor = (channel: OutsideChannel, what: DaySource): string => {
    const day = what.day.slice(2).replaceAll('-', '');
    if (what.alone !== null) return `${channel.mark}-${day}-${hash(`${what.place}~${what.alone.entry}~${what.alone.key}`, 8)}`;
    return `${channel.mark}-${day}-${hash(`${what.place}~${what.currency}`, 3)}${what.nth === 1 ? '' : `-${String(what.nth)}`}`;
  };

  const nothingBooked = (): DayBooked => ({ parts: [], lines: new Map(), money: new Map(), net: 0, tax: 0, total: 0, wrong: [] });
  const partsIn = (place: AppPlace, booked: DayBooked, tableOf: (row: RowKind) => string): OutsidePart[] =>
    booked.parts.map((part) => ({ connectionId: place.connectionId, tableName: tableOf(part.row), rowKey: part.key, aspect: part.aspect, figures: part.figures as PartFigures }));

  function documentOf(place: AppPlace, booked: DayBooked, what: { number: string; day: string; currency: string }, parts: readonly OutsidePart[]): AppDocument {
    const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
    const nothing = booked.lines.size === 0 && booked.money.size === 0;
    return {
      ...what,
      due: null,
      decimals: currencyScale(what.currency),
      party: null,
      lines: [...booked.lines].sort(([a], [b]) => order(a, b)).map(([line, [net, tax]]) => ({ line: lineName(place.appKey, line), text: lineText(place, line), net, tax })),
      money: [...booked.money].sort(([a], [b]) => order(a, b)).map(([line, amount]) => ({ line, amount })),
      net: booked.net,
      tax: booked.tax,
      total: booked.total,
      parts,
      ...(nothing ? { never: NOTHING } : {}),
    };
  }

  /** What a day is now. */
  async function document(channel: OutsideChannel, place: AppPlace, what: DaySource & { asDay: string | null; id: string | null }, answers: BooksAnswers, again = false): Promise<AppDocumentAnswer> {
    const wishes = await wishesOf(channel, place, answers);
    const { clock, start } = wishes;
    const { day, currency, alone } = what;
    // Without what was open at the start, a sale of the first days would be booked with money nobody knows of.
    if (place.currency !== null && (await repo.bySource(channel.id, OPENING, openingName(place.place, place.currency))) === null) return { ok: false, why: 'later' };
    const send = what.id === null ? null : await repo.send(what.id);
    const own = send === null ? [] : await repo.partsOf(send.id);
    const rules: DayRules = { day, startDay: start, corrections: wishes.corrections, closed: send !== null && CLOSED.has(send.state) };
    const notes = await store.notesOn(channel.id, place.place, day);
    const span = { from: day, to: day };

    const booked: DayBooked = nothingBooked();
    const parts: OutsidePart[] = [];
    const add = (one: DayBooked, tableOf: (row: RowKind) => string): void => {
      parts.push(...partsIn(place, one, tableOf));
      addUp(booked, one);
    };
    const blame = new Map<string, NamedRow[]>();
    const say = (check: string, ...rows: NamedRow[]): void => void blame.set(check, [...(blame.get(check) ?? []), ...rows]);
    for (const [i, entry] of place.takings.entries()) {
      if (alone !== null && alone.entry !== entry.word.id) continue;
      const rows = createRows(meta, place, entry, clock);
      const noted = new Set(notes.filter((one) => one.entry === entry.word.id).map((one) => one.rowKey));
      const keys = alone !== null ? [alone.key] : [...new Set([...(await rows.ordersOf(rowsOf(entry, own))), ...(rules.closed ? [] : [...(await rows.touched(span)), ...noted])])];
      const loaded = await rows.families(keys);
      if (alone === null && !rules.closed) {
        const wrong = await countsWrong(rows, loaded, day, place);
        // A till may have written between the two counts: once more, and only then it is one.
        if (wrong !== null) {
          if (!again) return document(channel, place, what, answers, true);
          say(wrong);
        }
      }
      const ours = loaded.filter((one) => isLive(one) && one.currency === currency);
      // Each order by itself: two kinds of takings may both have an order 7.
      for (const one of await standings(channel, place, entry, wishes, ours, what.id, noted)) {
        if (one.apart && alone === null) continue;
        if (alone !== null && one.onlyTried !== null && one.family !== null && !one.state.booked.some((part) => part.dead !== true)) return { ok: true, document: noSale(channel, place, entry, what, one) };
        const its = bookDay([one.state], [], rules);
        if (its.parts.length === 0) continue;
        add(its, (row) => tableNameOf(entry, row));
        const named: NamedRow = { connectionId: place.connectionId, tableName: entry.orders.id, rowKey: one.key, label: one.family?.order.label ?? one.key };
        const check = one.trouble ?? its.wrong[0]?.check;
        if (check !== undefined) say(check, named);
      }
      if (i !== 0 || alone !== null || currency !== place.currency) continue;
      const counted = new Set(notes.filter((one) => one.entry === DRAWER).map((one) => one.rowKey));
      for (const one of await drawersOf(channel, place, rows, wishes, counted.size === 0 && own.length === 0 ? span : { from: shiftDay(day, -FAR_DAYS), to: day }, what.id, counted)) add(bookDay([], [one], rules), () => one.table);
    }
    if (parts.length === 0) return { ok: false, why: 'gone' };
    const made: AppDocument = documentOf(place, booked, { number: wordFor(channel, what), day: what.asDay ?? day, currency }, parts);
    // What is open of each order is worked out from that order alone, so the two sides can only differ by a fault here.
    if ([...booked.money.values()].reduce((sum, one) => sum + one, 0) !== booked.total) say('day-sides');
    const [worst] = blame;
    return worst === undefined ? { ok: true, document: made } : { ok: false, why: 'failed', check: worst[0], rows: worst[1].slice(0, 50), document: made };
  }

  /** An order that only a test payment made a sale: what it would have been, with the reason it is none. */
  function noSale(channel: OutsideChannel, place: AppPlace, entry: TakingsEntry, what: DaySource & { asDay: string | null }, one: Standing): AppDocument {
    const { family, rules, booked, own } = one.state;
    const order = { ...family!.order, is: 'sold' as const, soldDay: what.day };
    const figures = eventsOf({ order, payments: [], refunds: [] }, rules).reduce<Figures>((sum, event) => plus(sum, event.figures), {});
    const lines = new Map(Object.entries(figures).filter((line): line is [string, [number, number]] => typeof line[1] !== 'number'));
    const [net, tax] = [...lines.values()].reduce(([n, t], [a, b]) => [n + a, t + b], [0, 0]);
    const nth = Math.max(0, ...booked.filter((part) => part.row === 'order' && part.aspect.startsWith('sale')).map((part) => Number(part.aspect.split('.')[1] ?? 1))) + 1;
    const aspect = own.find((part) => part.row === 'order' && part.aspect.startsWith('sale'))?.aspect ?? (nth === 1 ? 'sale' : `sale.${String(nth)}`);
    const part: OutsidePart = { connectionId: place.connectionId, tableName: entry.orders.id, rowKey: one.key, aspect, figures: figures as PartFigures };
    const named = { number: family!.order.label.slice(0, 64), day: what.asDay ?? what.day, currency: what.currency };
    return { ...documentOf(place, { ...nothingBooked(), lines, net, tax, total: net + tax }, named, [part]), never: ONLY_TRIED };
  }

  /** The day's payments and sales, added up by the database: whether as many, and as much, was read here. */
  async function countsWrong(rows: Rows, loaded: readonly LoadedFamily[], day: string, place: AppPlace): Promise<'day-payments' | 'day-sales' | null> {
    const counted = await rows.counted(day);
    const scales = new Set(loaded.map((one) => currencyScale(one.currency)));
    // Yen and euros in one table have no common sum.
    if (scales.size > 1) return null;
    const scale = [...scales][0] ?? currencyScale(place.currency);
    const paid = loaded.flatMap((one) => [...(one.family?.payments ?? []), ...one.trials].filter((row) => row.day === day));
    if (paid.length !== counted.payments[0] || paid.reduce((sum, row) => sum + row.amount, 0) !== minorOf(counted.payments[1], scale, rows.minor)) return 'day-payments';
    if (counted.sales === null) return null;
    const sold = loaded.filter((one) => (one.family?.order.is === 'sold' || one.onlyTried !== null) && one.family?.order.soldDay === day && one.dated);
    return sold.length !== counted.sales[0] || sold.reduce((sum, one) => sum + one.family!.order.total, 0) !== minorOf(counted.sales[1], scale) ? 'day-sales' : null;
  }

  function addUp(to: DayBooked, one: DayBooked): void {
    for (const [line, [net, tax]] of one.lines) {
      const [n, t] = to.lines.get(line) ?? [0, 0];
      if (n + net === 0 && t + tax === 0) to.lines.delete(line);
      else to.lines.set(line, [n + net, t + tax]);
    }
    for (const [line, amount] of one.money) {
      const sum = (to.money.get(line) ?? 0) + amount;
      if (sum === 0) to.money.delete(line);
      else to.money.set(line, sum);
    }
    to.net += one.net;
    to.tax += one.tax;
    to.total += one.total;
  }

  async function openAt(channel: OutsideChannel, place: AppPlace, wishes: Wishes): Promise<{ entry: TakingsEntry; key: string; currency: string; figures: Figures }[]> {
    const out: { entry: TakingsEntry; key: string; currency: string; figures: Figures }[] = [];
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, wishes.clock);
      const keys = await rows.openBefore(wishes.start, FAR_DAYS);
      for (let at = 0; at < keys.length; at += BATCH) {
        for (const one of await rows.families(keys.slice(at, at + BATCH))) {
          // Money kept without a sale was settled when it was kept.
          if (one.tried || one.family === null || one.family.order.is === 'kept') continue;
          const rules = rulesOf(place, wishes, []);
          const before = eventsOf(one.family, rules).filter((event) => event.day !== null && event.day < wishes.start);
          const open = leftOpen(before.reduce<Figures>((sum, event) => plus(sum, event.figures), {}));
          if (open !== 0) out.push({ entry, key: one.key, currency: one.currency, figures: tidy(openSplit(one.family.order, open, rules, wishes.depositTax)) });
        }
      }
    }
    return out;
  }
  async function openingCurrencies(channel: OutsideChannel, place: AppPlace, wishes: Wishes): Promise<string[]> {
    if (place.takings.every((entry) => (entry.currency as { column?: string }).column === undefined)) return [];
    return [...new Set((await openAt(channel, place, wishes)).map((one) => one.currency))];
  }

  /** Orders open on the evening before the first day: written down, so the days after count from there. */
  async function opening(channel: OutsideChannel, place: AppPlace, currency: string, answers: BooksAnswers): Promise<AppDocumentAnswer> {
    const wishes = await wishesOf(channel, place, answers);
    const booked = nothingBooked();
    const parts: OutsidePart[] = [];
    for (const one of (await openAt(channel, place, wishes)).filter((open) => open.currency === currency)) {
      const lines = new Map(Object.entries(one.figures) as [string, [number, number]][]);
      const [net, tax] = [...lines.values()].reduce(([n, t], [a, b]) => [n + a, t + b], [0, 0]);
      addUp(booked, { ...nothingBooked(), lines, net, tax, total: net + tax });
      parts.push({ connectionId: place.connectionId, tableName: one.entry.orders.id, rowKey: one.key, aspect: 'open', figures: one.figures as PartFigures });
    }
    return { ok: true, document: { ...documentOf(place, booked, { number: `${channel.mark}-OPEN-${hash(`${place.place}~${currency}`, 3)}`, day: shiftDay(wishes.start, -1), currency }, parts), never: OPENING } };
  }

  /** The one order a row of a day belongs to. */
  async function apart(place: AppPlace, send: OutsideSend, row: SendRow): Promise<SourceRef | null> {
    const what = daySourceOf(send.source);
    if (what === null || what.alone !== null) return null;
    for (const entry of place.takings) {
      const [key] = await createRows(meta, place, entry, { timezone: place.timezone, ends: 0 }).ordersOf(rowsOf(entry, [row]));
      if (key !== undefined) return { kind: send.kind, source: `${send.source}~${entry.word.id}~${key}` };
    }
    return null;
  }

  /** Whether rows of an entry that went say something else now, and no other entry will take the difference. */
  async function changed(channel: OutsideChannel, place: AppPlace, send: OutsideSend, answers: BooksAnswers): Promise<boolean> {
    const wishes = await wishesOf(channel, place, answers);
    const own = await repo.partsOf(send.id);
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, wishes.clock);
      const mine = rowsOf(entry, own).filter((one) => !shared(place, entry, one.row));
      const keys = await rows.ordersOf(mine);
      const held = new Set(mine.map((one) => `${one.row} ${one.key}`));
      for (let at = 0; at < keys.length; at += BATCH) {
        const loaded = await rows.families(keys.slice(at, at + BATCH));
        for (const one of loaded) if (one.family !== null) for (const { row, key } of partsOfFamily(one)) held.delete(`${row} ${key}`);
        // It went as a sale and is sample data now: no other entry says so.
        if (loaded.some((one) => one.tried)) return true;
        if (wishes.corrections) continue;
        for (const one of await standings(channel, place, entry, wishes, loaded.filter(isLive), null, new Set())) {
          if (unbookedOf(one.state).some((left) => left.again && differs(left) && mine.some((part) => part.row === left.event.row && part.key === left.event.key))) return true;
        }
      }
      // A row that is not there any more is noticed by nobody else.
      if (held.size > 0) return true;
    }
    return false;
  }

  /** A table two kinds of takings share: whose row it was cannot be told once it is gone. */
  const shared = (place: AppPlace, entry: TakingsEntry, row: RowKind): boolean => place.takings.some((other) => other !== entry && (row === 'moved' || tableNameOf(other, row) === tableNameOf(entry, row)));

  /**
   * The books against the rows as they are now, order by order: what stands in
   * neither of the days that went, what differs, and what a sale left open.
   */
  async function proof(channel: OutsideChannel, place: AppPlace, span: Span, answers: BooksAnswers): Promise<BooksProof> {
    const wishes = await wishesOf(channel, place, answers);
    const { clock, start } = wishes;
    const found: Record<'differ' | 'waiting' | 'apart' | 'open' | 'tried', ProvedRow[]> = { differ: [], waiting: [], apart: [], open: [], tried: [] };
    const out = { place: place.place, app: place.appName, currency: place.currency, orders: 0, ...found };
    const real: Span = { from: span.from < start ? start : span.from, to: span.to };
    if (real.to < real.from) return out;
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, clock);
      const keys = await rows.touched(real);
      for (let at = 0; at < keys.length; at += BATCH) {
        for (const one of await standings(channel, place, entry, wishes, await rows.families(keys.slice(at, at + BATCH)), null, new Set())) {
          const label = one.family?.order.label ?? one.key;
          const named = (figures: Figures): ProvedRow => ({ connectionId: place.connectionId, tableName: entry.orders.id, rowKey: one.key, label, currency: one.currency, figures: figures as PartFigures });
          if (one.tried) {
            // In the books, and sample data by now: nothing goes on by itself, so a person has to know.
            const held = tidy(one.state.booked.filter((part) => part.dead !== true).reduce<Figures>((sum, part) => plus(sum, part.figures), {}));
            if (Object.keys(held).length > 0) found.differ.push(named(minus({}, held)));
            continue;
          }
          out.orders += 1;
          const left = unbookedOf(one.state).filter((event) => event.again || (event.event.when === 'own' ? event.event.day !== null && event.event.day >= start && event.event.day <= real.to : one.state.booked.length > 0));
          const sumOf = (events: typeof left): Figures => tidy(events.reduce<Figures>((sum, event) => plus(sum, event.figures), {}));
          // What the next day takes by itself: something that has no day of its own, and a change where those may go.
          const next = (event: (typeof left)[number]): boolean => (event.again ? wishes.corrections : event.event.when !== 'own');
          const [differ, waiting] = [sumOf(left.filter((event) => !next(event))), sumOf(left.filter(next))];
          if (one.onlyTried !== null) found.tried.push(named({}));
          if (one.apart) found.apart.push(named(sumOf(left)));
          else if (Object.keys(differ).length > 0) found.differ.push(named(differ));
          else if (Object.keys(waiting).length > 0) found.waiting.push(named(waiting));
          else if (one.family?.order.is === 'sold') {
            const open = one.state.booked.filter((part) => part.dead !== true && part.aspect.startsWith('open')).reduce<Figures>((sum, part) => plus(sum, part.figures), {});
            if (Object.keys(tidy(open)).length > 0) found.open.push(named(open));
          }
        }
      }
    }
    return out;
  }

  /** The lines an app's days can have, so they are matched before they occur. */
  async function lines(channel: OutsideChannel, place: AppPlace, answers: BooksAnswers): Promise<BooksLine[]> {
    const out = new Map<string, BooksLine>();
    const app = place.appName;
    const add = (line: string, group: BooksLine['group'], taxed: boolean, rate: number | null, key: string, own: boolean): void => {
      const name = lineName(place.appKey, line);
      out.set(name, { line: name, group, taxed, rateBp: rate, words: { key, app: own ? app : null } });
    };
    const money = (line: string): void => void out.set(line, line === 'cards' ? { line, group: 'debts', taxed: answers.get('cards-tax') === 'sold', rateBp: null, words: { key: 'cards', app: null } } : { line, group: 'money', taxed: false, rateBp: null, words: { key: line.startsWith('online:') ? 'online' : line, app: null } });
    const { depositTax: deposits, rates, clock } = await wishesOf(channel, place, answers);
    const since = shiftDay(dayAt(now(), clock), -FAR_DAYS);
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, clock);
      const used = await rows.inUse(since);
      for (const { as, rate, place: where } of used.split) {
        const bp = Math.round(rate / 10);
        add(`${as}.${String(bp)}${where === null ? '' : `.${where}`}`, 'sales', true, bp, as, true);
        if (deposits) add(`open.${String(bp)}`, 'debts', true, bp, 'open', false);
      }
      for (const part of entry.word.parts) {
        if (part.as === 'cards') money('cards');
        else if (part.net === undefined) add(part.as, 'sales', part.tax === 'inside', null, part.as, true);
        const rate = part.tax === 'inside' ? rates.get(lineName(place.appKey, part.as)) : undefined;
        if (deposits && rate !== undefined) add(`open.${String(Math.round(rate / 10))}`, 'debts', true, Math.round(rate / 10), 'open', false);
      }
      for (const way of used.ways) money(way);
      if (entry.word.money?.tips !== undefined || entry.word.money?.tipNow !== undefined) add('tips', 'sales', false, null, 'tips', false);
      add('open', 'debts', false, null, 'open', false);
      add('rounding', 'sales', false, null, 'rounding', false);
    }
    if (place.drawers.length > 0) {
      add('over', 'money', false, null, 'over', false);
      money('cash');
    }
    return [...out.values()];
  }

  return { collect, document, opening, apart, changed, proof, lines };
}
export type Days = ReturnType<typeof createDays>;
