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
import { booksRepo, outsideSendsRepo, type MetaDb, type OutsideChannel, type OutsidePart, type OutsideSend, type PartFigures } from '@adminium/meta';

import type { NamedRow, SendRow, SourceRef } from '../../outside-sends/service.js';
import { rowRef, type AppDocument, type AppDocumentAnswer, type AppSides, type BooksAnswers, type BooksCheck, type BooksLine, type BooksOpening } from '../sources.js';
import { asksOn, bookDay, countedAsks, unbookedOf, type DayBooked, type DayRules, type Unbooked } from './day.js';
import { cardFigures, eventsOf, leftOpen, notEntered, openSplit, plus, refundsOff, tidy, type Figures, type OrderFigures, type RefundOff, type RowKind } from './figures.js';
import { createBefore, oldTakings } from './before.js';
import { asItStood, THEN, thenByRows, thenFigure } from './past.js';
import { hasDays, type AppPlace, type TakingsEntry } from './places.js';
import { breathe, createRows, createTables, dayAt, minorOf, moneyLine, shiftDay, startOf, tableNameOf, type LoadedFamily, type Rows, type Span, type Tables } from './read.js';
import { CLOSED, countedLeft, createStandings, dayName, type DaySource, daySourceOf, FAR_DAYS, FIXED, type Held, isBrought, isDead, LESS, lineName, NOTHING, NOTHING_OPEN, ONLY_TRIED, OPENING, openingName, orderOf, ownerOf, reached, rowName, sampleCards, type Standing, sumOf, wayOfCard, type Wishes } from './standing.js';

/** So many orders without a day are looked through each hour, for those that were only tried. */
const UNDATED_MOST = 500;
/** A day is put together this long after its end: a till that closes late is in it. */
const SETTLES_MS = 3 * 3_600_000;
/** What is looked at each time; everything older, back to {@link FAR_DAYS}, in turns. */
const NEAR_DAYS = 7;
const TURN_MS = 600_000;
const TURN_DAYS = 14;
const TURNS = Math.ceil((FAR_DAYS - NEAR_DAYS) / TURN_DAYS);
/** So often a look also goes over what is older than the first day and may still change: about once an hour. */
const OLD_TURNS = 6;
/** Days that were missed (a first day long ago, a server that was off) are looked through for so long each time. */
const CATCH_UP_MS = 10_000;
const BATCH = 200;
/** The entry under which a row that is counted by itself, a drawer or a gift card's, is noted when it changed. */
export const DRAWER = '@drawer';

export interface DaysDeps {
  meta: MetaDb;
  now: () => number;
}

const hash = (text: string, length: number): string => createHash('sha256').update(text).digest('hex').slice(0, length).toUpperCase();

const WORDS: Record<string, string> = { sales: 'sales', delivery: 'delivery', packs: 'packs', memberships: 'memberships', cards: 'gift cards', 'cards-other': 'gift cards corrected or ended', tips: 'tips', rounding: 'rounding', open: 'open orders', over: 'cash over or short' };
function lineText(place: AppPlace, line: string): string {
  const [as = '', rate, where] = line.split('.');
  const percent = rate === undefined ? '' : ` ${String(Number(rate) / 100)}%`;
  return `${place.appName}: ${WORDS[as] ?? as}${percent}${where === undefined ? '' : ` ${where.toUpperCase()}`}`;
}

/** What was left on gift cards at the start, on how many of them, and every row since. */
export interface CardsSince {
  count: number;
  total: number;
  /** What of the start was brought over from another system, as far as rows of before it say so. */
  brought: number;
  rows: readonly { key: string; day: string; amount: number; from: string | null }[];
}
/** The row under which what was left on all gift cards at the start is written down, and how many they were: a figure no sum counts. */
export const CARDS = '@cards';
const CARDS_COUNT = 'r.count';
/** What of it had been brought over by then. What is brought later with an old day was not in it. */
const CARDS_BROUGHT = 'r.brought';
const cardsIn = (parts: readonly OutsidePart[]): number => parts.reduce((sum, part) => sum + (part.aspect === 'cards' ? Number(part.figures?.[CARDS_COUNT] ?? 0) : 0), 0);

/** When a day is put together at the earliest. */
export const dayIsOver = (day: string, wishes: Pick<Wishes, 'clock'>, now: number): boolean => startOf(shiftDay(day, 1), wishes.clock) + SETTLES_MS <= now;
/** The last one that is. */
export function lastOver(wishes: Pick<Wishes, 'clock'>, now: number): string {
  let day = dayAt(now, wishes.clock);
  while (!dayIsOver(day, wishes, now)) day = shiftDay(day, -1);
  return day;
}

/** Whether the books hold nothing of an order: it never went, or all of it was taken back, by an entry or by hand. */
const holdsNothing = (one: Standing): boolean => {
  const byHand = one.byHand.flatMap((mark) => mark.parts!.map((part) => ({ figures: part.figures as Figures })));
  return Object.keys(tidy(sumOf([...one.state.booked.filter((part) => part.dead !== true && part.past !== true), ...byHand]))).length === 0;
};

/** What an order would have been as a sale, had its payment been a real one. */
export function triedFigures(one: Standing, day: string | null): Figures {
  const order = { ...one.state.family!.order, is: 'sold' as const, soldDay: day };
  return sumOf(eventsOf({ order, payments: [], refunds: [] }, { ...one.state.rules, asEntered: false }));
}

export function createDays(deps: DaysDeps) {
  const { meta, now } = deps;
  const repo = outsideSendsRepo(meta);
  const store = booksRepo(meta);
  const { wishesOf, rulesOf, standings, countedOf, countedKeys, countedTables } = createStandings(meta);
  const early = createBefore(meta);

  /** The currencies an app's takings come in: the one of its database, and any its orders name. */
  const currenciesOf = (place: AppPlace, found: Iterable<string>): string[] => [...new Set([...(place.currency === null ? [] : [place.currency]), ...found])].filter((one) => /^[A-Z]{3}$/.test(one));

  const isLive = (one: LoadedFamily): boolean => !one.tried;
  const differs = (left: Unbooked): boolean => Object.keys(tidy(left.figures)).length > 0;

  /** The days of one app that have something for the books and no send that takes it. */
  async function* collect(channel: OutsideChannel, place: AppPlace, answers: BooksAnswers, fresh: (kind: string, sources: readonly string[]) => Promise<string[]>): AsyncGenerator<SourceRef> {
    const wishes = await wishesOf(channel, place, answers);
    const { clock, start } = wishes;
    const today = dayAt(now(), clock);
    if (today < start || !hasDays(place)) return;

    // What was open before the first day comes first: a day after it counts from there.
    const opening = place.currency === null ? [] : [openingName(place.place, place.currency)];
    if ((await fresh(OPENING, opening)).length > 0) {
      for (const currency of currenciesOf(place, await openingCurrencies(channel, place, wishes))) yield { kind: OPENING, source: openingName(place.place, currency) };
      if ((await fresh(OPENING, opening)).length > 0) throw new Error('what was open at the start could not be read');
    }

    yield* early.collect(oldTakings(meta, place, wishes), start, today, fresh);

    const over = (day: string): boolean => dayIsOver(day, wishes, now());
    const last = lastOver(wishes, now());
    const look = (span: Span | null, more: { old?: boolean; near?: boolean } = {}) => lookAt(channel, place, wishes, fresh, { span, old: more.old === true, near: more.near === true, today, over });
    let upTo = wishes.doneTo ?? shiftDay(start, -1);
    /** Everything up to `day` was looked through, and `missing` is the first day of it whose entry could not be written down. */
    const reach = async (day: string, missing: string | null): Promise<void> => {
      const to = missing === null || missing > day ? day : shiftDay(missing, -1);
      if (to <= upTo) return;
      upTo = to;
      await store.doneTo(channel.id, `days:${place.place}`, to);
    };

    const near: Span = { from: shiftDay(today, 1 - NEAR_DAYS), to: today };
    if (near.from < start) near.from = start;
    const missing = yield* look(near, { near: true });
    if (upTo < shiftDay(near.from, -1)) {
      const began = performance.now();
      for (let from = shiftDay(upTo, 1); from < near.from && performance.now() - began < CATCH_UP_MS; from = shiftDay(from, NEAR_DAYS)) {
        const to = shiftDay(from, NEAR_DAYS - 1);
        const span = { from, to: to < near.from ? to : shiftDay(near.from, -1) };
        const without = yield* look(span);
        if (upTo === shiftDay(from, -1)) await reach(span.to, without);
      }
    }
    if (upTo >= shiftDay(near.from, -1)) await reach(last, missing);

    const turn = Math.floor(now() / TURN_MS);
    const far: Span = { from: shiftDay(near.from, -TURN_DAYS * ((turn % TURNS) + 1)), to: shiftDay(near.from, -TURN_DAYS * (turn % TURNS) - 1) };
    if (far.from < start) far.from = start;
    const old = turn % OLD_TURNS === 0;
    if (far.to >= far.from || old) yield* look(far.to >= far.from ? far : null, { old });
  }

  interface Look {
    span: Span | null;
    /** Also what is older than the first day and may have changed since. */
    old: boolean;
    /** Also the days on which something was noticed. */
    near: boolean;
    today: string;
    over: (day: string) => boolean;
  }

  /** Looks through a time. Answers with the first day of it that has something and whose entry is not written down. */
  async function* lookAt(channel: OutsideChannel, place: AppPlace, wishes: Wishes, fresh: (kind: string, sources: readonly string[]) => Promise<string[]>, { span, old, near, today, over }: Look): AsyncGenerator<SourceRef, string | null> {
    const { clock, start } = wishes;
    const wanted = new Map<string, Set<string>>();
    const want = (day: string, currency: string): void => void wanted.set(day, (wanted.get(day) ?? new Set()).add(currency));
    /** Days that were left out and changed since: what changed goes only with a yes. */
    const asked = new Map<string, Set<string>>();
    const ask = (day: string, currency: string): void => void asked.set(day, (asked.get(day) ?? new Set()).add(currency));
    const noticed = new Set<string>();

    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, clock, wishes.real);
      const keys = new Set([...(span === null ? [] : await rows.touched(span)), ...(old ? await olderOf(channel, place, entry, rows, wishes, today) : [])]);
      // Without a day of its own none is booked. One that was only tried must stand in the list all the same, to be taken in.
      const undated = new Set<string>();
      if (old) {
        for await (const some of rows.undated(start)) {
          for (const key of some) if (!keys.has(key)) undated.add(key);
          if (undated.size >= UNDATED_MOST) break;
        }
      }
      const all = [...keys, ...undated];
      for (let at = 0; at < all.length; at += BATCH) {
        const loaded = (await rows.families(all.slice(at, at + BATCH))).filter(isLive);
        const seen: { entry: string; rowKey: string }[] = [];
        for (const one of await standings(channel, place, entry, rows, wishes, loaded, null, new Set())) {
          // A payment of it stands with another order: that one is looked at too.
          for (const owner of one.others) {
            const other = orderOf(owner);
            if (other !== null && other.entry === entry.word.id && !keys.has(other.key)) {
              keys.add(other.key);
              all.push(other.key);
            }
          }
          if (one.apart) continue;
          const { onlyTried } = one;
          if (onlyTried === null) {
            // Real money came, or somebody handed it over: it is no longer among what was left out.
            if (one.noSale.length > 0) await repo.forgetWritten(channel.id, ONLY_TRIED, one.noSale.map((part) => part.source));
          } else if (one.noSale.length === 0 && holdsNothing(one)) {
            // Where no row says a day, it is the day it is seen on: it must stand in the list to be taken in.
            const day = onlyTried.day ?? today;
            if (day >= start && (onlyTried.day === null || over(day))) yield { kind: 'takings', source: ownerOf(dayName(place.place, day, one.currency, 1), entry.word.id, one.key) };
          }
          if (undated.has(one.key)) continue;
          const mine = one.state.booked.some((part) => part.dead !== true) || (one.family?.payments ?? []).some((row) => row.day !== null && row.day >= start);
          for (const left of unbookedOf(one.state)) {
            if (!differs(left)) continue;
            if (left.asks !== undefined) {
              // What was entered by hand order by order has no day of its own: the comparison names it.
              const { day } = left.asks;
              if (day !== null && asksOn(left.asks, day, wishes.corrections)) ask(day, one.currency);
              continue;
            }
            if (!left.again && left.event.when === 'own') {
              if (left.event.day !== null && left.event.day >= start && over(left.event.day)) want(left.event.day, one.currency);
            } else if (left.again ? wishes.corrections && !one.waits : mine) {
              seen.push({ entry: entry.word.id, rowKey: one.key });
              noticed.add(one.currency);
            }
          }
        }
        if (seen.length > 0) await store.note(channel.id, place.place, today, [...new Map(seen.map((one) => [one.rowKey, one])).values()], now());
        await breathe();
      }
    }
    for (const one of span === null ? [] : await countedOf(channel, place, createTables(meta, place, clock), wishes, { span, keys: new Map() }, null, new Set())) {
      if (one.is !== 'there' || one.unknown === true || Object.keys(countedLeft(one)).length === 0) continue;
      const asks = countedAsks(one, countedLeft(one));
      if (asks !== undefined) {
        if (asks.day !== null && asksOn(asks, asks.day, wishes.corrections)) ask(asks.day, place.currency!);
        continue;
      }
      if (!one.booked.some((part) => part.dead !== true)) {
        if (one.day !== null && over(one.day)) want(one.day, place.currency!);
      } else if (wishes.corrections && !one.waits) await store.note(channel.id, place.place, today, [{ entry: DRAWER, rowKey: one.key }], now());
    }
    // A day on which something of another day was noticed. Once its entry went, what is left over is noticed anew.
    const noted = new Set<string>();
    for (let day = span?.from ?? today; near && day <= today; day = shiftDay(day, 1)) {
      if (!over(day) || (await store.notesOn(channel.id, place.place, day)).length === 0) continue;
      for (const currency of currenciesOf(place, [...(wanted.get(day) ?? []), ...noticed])) noted.add(`${day}~${currency}`);
    }

    /** Every entry of a day as a whole, the oldest first. */
    const entriesOf = async (day: string, currency: string): Promise<{ send: OutsideSend; nth: number; asks: boolean }[]> =>
      (await repo.beginning(channel.id, 'takings', dayName(place.place, day, currency, 1)))
        .flatMap((send) => {
          const named = daySourceOf(send.source);
          return named === null || named.alone !== null ? [] : [{ send, nth: named.nth, asks: named.asks }];
        })
        .sort((a, b) => a.nth - b.nth);
    const needed = new Map<string, string>();
    const days = new Set([...[...wanted].flatMap(([day, some]) => [...some].map((currency) => `${day}~${currency}`)), ...noted]);
    for (const at of [...days].sort()) {
      const [day, currency] = at.split('~') as [string, string];
      const there = await entriesOf(day, currency);
      const newest = there.findLast((one) => !one.asks);
      const has = wanted.get(day)?.has(currency) === true;
      // One that waits takes the row in by itself.
      if (newest !== undefined && (!FIXED.has(newest.send.state) || !has)) continue;
      const source = dayName(place.place, day, currency, (there.at(-1)?.nth ?? 0) + 1);
      if (has) needed.set(source, day);
      yield { kind: 'takings', source };
    }
    for (const [day, some] of [...asked].sort(([a], [b]) => (a < b ? -1 : 1))) {
      for (const currency of some) {
        const there = await entriesOf(day, currency);
        const newest = there.findLast((one) => one.asks);
        // One that waits for its yes takes the change in by itself.
        if (newest === undefined || FIXED.has(newest.send.state)) yield { kind: 'takings', source: dayName(place.place, day, currency, (there.at(-1)?.nth ?? 1) + 1, true) };
      }
    }
    const without = await fresh('takings', [...needed.keys()]);
    return without.map((source) => needed.get(source)!).sort()[0] ?? null;
  }

  /** Orders from before the first day of which something may still change: those that were open then, and those with money given back that is only a figure. */
  async function olderOf(channel: OutsideChannel, place: AppPlace, entry: TakingsEntry, rows: Rows, wishes: Wishes, today: string): Promise<string[]> {
    const to = shiftDay(wishes.start, -1);
    const [since, whole] = [shiftDay(today, -FAR_DAYS), shiftDay(wishes.start, -FAR_DAYS)];
    const from = since > whole ? since : whole;
    const given = from > to ? [] : await rows.givenBack({ from, to });
    return [...new Set([...given, ...(await openedOf(channel, place)).flatMap((one) => (one.entry === entry.word.id ? [one.key] : []))])];
  }
  async function openedOf(channel: OutsideChannel, place: AppPlace): Promise<{ entry: string; key: string }[]> {
    const out = new Map<string, { entry: string; key: string }>();
    for (const send of await repo.beginning(channel.id, OPENING, `${place.place}~open~`)) for (const { owner } of await repo.partsOf(send.id)) if (owner !== null && orderOf(owner) !== null) out.set(owner, orderOf(owner)!);
    return [...out.values()];
  }

  const wordFor = (channel: OutsideChannel, what: DaySource): string => {
    const day = what.day.slice(2).replaceAll('-', '');
    if (what.alone !== null) return `${channel.mark}-${day}-${hash(ownerOf(what.place, what.alone.entry, what.alone.key), 8)}`;
    return `${channel.mark}-${day}-${hash(`${what.place}~${what.currency}`, 6)}${what.nth === 1 ? '' : `-${String(what.nth)}`}`;
  };

  const nothingBooked = (): DayBooked => ({ parts: [], lines: new Map(), money: new Map(), net: 0, tax: 0, total: 0, wrong: [] });
  const partsIn = (place: AppPlace, booked: DayBooked, tableOf: (row: RowKind) => string, owner: string | null): OutsidePart[] =>
    booked.parts.map((part) => ({ connectionId: place.connectionId, tableName: tableOf(part.row), rowKey: part.key, aspect: part.aspect, figures: part.figures as PartFigures, owner }));

  /** An order as the pages name it. */
  const nameOf = (place: AppPlace, entry: TakingsEntry, key: string, label?: string): NamedRow => ({ connectionId: place.connectionId, tableName: entry.orders.id, rowKey: key, label: label ?? key });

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
    const { day, currency, alone, asks } = what;
    // Without what was open at the start, a sale of the first days would be booked with money nobody knows of.
    if (place.currency !== null && (await repo.bySource(channel.id, OPENING, openingName(place.place, place.currency))) === null) return { ok: false, why: 'later' };
    const send = what.id === null ? null : await repo.send(what.id);
    const own = send === null ? [] : await repo.partsOf(send.id);
    const rules: DayRules = { day, startDay: start, corrections: wishes.corrections, closed: send !== null && CLOSED.has(send.state), asks };
    const notes = await store.notesOn(channel.id, place.place, day);
    const span = { from: day, to: day };
    // An order alone, or a day that a person looks at to put it back, goes with all that it is.
    if (alone !== null || send?.state === 'left-out') wishes.wrong = new Map();
    const held = asks ? [...own, ...(await leftOutOn(channel, place, day, currency))] : own;
    const mine = held.flatMap((part) => (part.owner === null ? [] : [orderOf(part.owner)!]));

    const booked: DayBooked = nothingBooked();
    const parts: OutsidePart[] = [];
    const add = (one: DayBooked, tableOf: (row: RowKind) => string, owner: string | null): void => {
      parts.push(...partsIn(place, one, tableOf, owner));
      addUp(booked, one);
    };
    const blame = new Map<BooksCheck, NamedRow[]>();
    const say = (check: BooksCheck, ...rows: NamedRow[]): void => void blame.set(check, [...(blame.get(check) ?? []), ...rows]);
    /** The names given on this day, by payments' table: a payment that was moved stands in it twice. */
    const names = new Map<string, Map<string, number>>();
    for (const entry of place.takings) {
      if (alone !== null && alone.entry !== entry.word.id) continue;
      const rows = createRows(meta, place, entry, clock, wishes.real);
      const noted = new Set(notes.filter((one) => one.entry === entry.word.id).map((one) => one.rowKey));
      const keys = alone !== null ? [alone.key] : [...new Set([...mine.filter((one) => one.entry === entry.word.id).map((one) => one.key), ...(rules.closed ? [] : [...(await rows.touched(span)), ...noted])])];
      const loaded = await rows.families(keys);
      if (alone === null && !rules.closed && !asks) {
        const wrong = await countsWrong(rows, entry, loaded, day, place);
        // A till may have written between the two counts: once more, and only then it is one.
        if (wrong !== null) {
          if (!again) return document(channel, place, what, answers, true);
          say(wrong.check, ...wrong.rows);
        }
      }
      const taken = names.get(entry.payments.id) ?? new Map<string, number>();
      names.set(entry.payments.id, taken);
      const ours = loaded.filter((one) => isLive(one) && one.currency === currency);
      // Each order by itself: two kinds of takings may both have an order 7.
      for (const one of await standings(channel, place, entry, rows, wishes, ours, what.id, noted)) {
        if (one.apart && alone === null) continue;
        if (!asks) one.state = { ...one.state, booked: withoutAsked(one.state.booked, day) };
        if (alone !== null && one.onlyTried !== null && one.family !== null && holdsNothing(one)) return { ok: true, document: noSale(channel, place, entry, what, one) };
        const its = bookDay([one.state], [], rules, taken);
        if (its.parts.length === 0) continue;
        add(its, (row) => tableNameOf(entry, row), ownerOf(place.place, entry.word.id, one.key));
        const named = nameOf(place, entry, one.key, one.family?.order.label);
        const check = one.trouble ?? its.wrong[0]?.check;
        if (check !== undefined) say(check, named);
        // What is open of an order is worked out from that order alone, so its two sides can only differ by a fault here.
        if ([...its.money.values()].reduce((sum, amount) => sum + amount, 0) !== its.total) say('day-sides', named);
      }
    }
    if (alone === null && currency === place.currency) {
      const counted = new Set(notes.filter((one) => one.entry === DRAWER).map((one) => one.rowKey));
      const asked = countedKeys(place, [...held.filter((part) => part.owner === null), ...countedTables(place).flatMap(({ table }) => [...counted].map((rowKey) => ({ tableName: table.id, rowKey })))]);
      for (const one of await countedOf(channel, place, createTables(meta, place, clock), wishes, { span, keys: asked }, what.id, counted)) if (one.is === 'there') add(bookDay([], [asks ? one : { ...one, booked: withoutAsked(one.booked, day) }], rules), () => one.table, null);
    }
    if (parts.length === 0) return { ok: false, why: 'gone' };
    const made: AppDocument = documentOf(place, booked, { number: wordFor(channel, what), day: what.asDay ?? day, currency }, parts);
    const [worst] = blame;
    return worst === undefined ? { ok: true, document: made } : { ok: false, why: 'failed', check: worst[0], rows: worst[1].slice(0, 50), document: made };
  }

  /** What stands in the entries of a day that a person left out as a whole. */
  async function leftOutOn(channel: OutsideChannel, place: AppPlace, day: string, currency: string): Promise<Required<OutsidePart>[]> {
    const out: Required<OutsidePart>[] = [];
    for (const send of await repo.beginning(channel.id, 'takings', dayName(place.place, day, currency, 1))) {
      if (send.state === 'left-out' && send.reason !== null && daySourceOf(send.source)?.alone === null) out.push(...(await repo.partsOf(send.id)));
    }
    return out;
  }

  /** Seen from the day itself, what changed of it and still waits for a yes is only proposed. */
  const withoutAsked = (booked: readonly Held[], day: string): Held[] =>
    booked.map(({ hand, ...one }) => {
      const at = one.part === null || FIXED.has(one.part.state) ? null : daySourceOf(one.part.source);
      return at?.asks === true && at.day === day ? { ...one, dead: true } : { ...one, ...(hand === undefined ? {} : { hand }) };
    });

  /** What of a day that was left out is written down so far. Null: this entry is no change of one. */
  async function before(channel: OutsideChannel, place: AppPlace, send: OutsideSend): Promise<{ entry: OutsideSend; sides: AppSides } | null> {
    const what = daySourceOf(send.source);
    if (what === null || !what.asks) return null;
    const there = (await repo.beginning(channel.id, 'takings', dayName(what.place, what.day, what.currency, 1))).flatMap((one) => {
      const at = daySourceOf(one.source);
      return at === null || at.alone !== null || at.nth >= what.nth || isDead(one) ? [] : [{ one, at }];
    });
    const left = there.find(({ one, at }) => !at.asks && one.state === 'left-out' && one.reason !== null)?.one;
    if (left === undefined) return null;
    const parts: Required<OutsidePart>[] = [];
    for (const { one } of there) parts.push(...(await repo.partsOf(one.id)));
    return { entry: left, sides: sidesOf(place, what.currency, parts) };
  }

  /** An order that only a test payment stands for: what it would have been, with the reason it is none. */
  function noSale(channel: OutsideChannel, place: AppPlace, entry: TakingsEntry, what: DaySource & { asDay: string | null }, one: Standing): AppDocument {
    const { family, booked, own } = one.state;
    const figures = triedFigures(one, what.day);
    const lines = new Map(Object.entries(figures).filter((line): line is [string, [number, number]] => typeof line[1] !== 'number'));
    const [net, tax] = [...lines.values()].reduce(([n, t], [a, b]) => [n + a, t + b], [0, 0]);
    const nth = Math.max(0, ...booked.filter((part) => part.past !== true && part.row === 'order' && part.aspect.startsWith('sale')).map((part) => Number(part.aspect.split('.')[1] ?? 1))) + 1;
    const aspect = own.find((part) => part.row === 'order' && part.aspect.startsWith('sale'))?.aspect ?? (nth === 1 ? 'sale' : `sale.${String(nth)}`);
    const part: OutsidePart = { connectionId: place.connectionId, tableName: entry.orders.id, rowKey: one.key, aspect, figures: figures as PartFigures, owner: ownerOf(place.place, entry.word.id, one.key) };
    const named = { number: family!.order.label.slice(0, 64), day: what.asDay ?? what.day, currency: what.currency };
    return { ...documentOf(place, { ...nothingBooked(), lines, net, tax, total: net + tax }, named, [part]), never: ONLY_TRIED };
  }

  /** The day's payments and sales, listed by the database once more: whether the same ones, and the same sums, were read here. */
  async function countsWrong(rows: Rows, entry: TakingsEntry, loaded: readonly LoadedFamily[], day: string, place: AppPlace): Promise<{ check: 'day-payments' | 'day-sales'; rows: NamedRow[] } | null> {
    const counted = await rows.counted(day);
    const labels = new Map(loaded.map((one) => [one.key, one.family?.order.label]));
    const scales = new Map(loaded.map((one) => [one.key, currencyScale(one.currency)]));
    const compare = (check: 'day-payments' | 'day-sales', listed: NonNullable<typeof counted.sales>, read: ReadonlyMap<string, { order: string; sum: number }>, minor: boolean) => {
      const wrong = new Set<string>();
      const there = new Set<string>();
      for (const one of listed) {
        there.add(one.key);
        const mine = read.get(one.key);
        if (mine === undefined || mine.sum !== minorOf(one.sum, scales.get(one.order) ?? currencyScale(place.currency), minor)) wrong.add(one.order);
      }
      for (const [key, one] of read) if (!there.has(key)) wrong.add(one.order);
      return wrong.size === 0 ? null : { check, rows: [...wrong].map((key) => nameOf(place, entry, key, labels.get(key))) };
    };
    const paid = new Map(loaded.flatMap((one) => [...(one.family?.payments ?? []), ...one.trials].filter((row) => row.day === day).map((row) => [row.key, { order: one.key, sum: row.amount }] as const)));
    const payments = compare('day-payments', counted.payments, paid, rows.minor);
    if (payments !== null || counted.sales === null) return payments;
    const sold = new Map(loaded.filter((one) => (one.family?.order.is === 'sold' || one.onlyTried !== null) && one.family?.order.soldDay === day && one.dated).map((one) => [one.key, { order: one.key, sum: one.family!.order.total }] as const));
    return compare('day-sales', counted.sales, sold, false);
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

  interface OpenOrder {
    entry: TakingsEntry;
    key: string;
    currency: string;
    /** What was open of it, and what it was then. Empty: nothing was. */
    figures: Figures;
    /** Money given back by then that is only a figure, by payment. */
    less: [string, number][];
  }

  /** Orders with anything open on the evening before the first day, as they stood then. */
  async function openAt(channel: OutsideChannel, place: AppPlace, wishes: Wishes): Promise<OpenOrder[]> {
    const out: OpenOrder[] = [];
    const { start } = wishes;
    const lessFrom = shiftDay(start, -FAR_DAYS);
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, wishes.clock, wishes.real);
      const keys = [...new Set([...(await rows.openBefore(start, FAR_DAYS)), ...(await rows.givenBack({ from: lessFrom, to: shiftDay(start, -1) }))])];
      const { column, in: sold } = entry.word.sold.when;
      const classOf = (state: string): OrderFigures['is'] => (sold.includes(state) ? 'sold' : entry.word.kept?.includes(state) === true ? 'kept' : 'none');
      const lessColumns = entry.word.money?.less ?? [];
      for (let at = 0; at < keys.length; at += BATCH) {
        const loaded = (await rows.families(keys.slice(at, at + BATCH))).filter((one) => !one.tried && one.family !== null);
        // The rows say what is so now; the log says what was changed since that evening.
        const orders = await rows.saidBefore(entry.orders, loaded.filter((one) => one.family!.order.is !== 'sold').map((one) => one.key), start);
        const given = loaded.flatMap((one) => one.family!.payments.filter((row) => row.undated !== 0 && row.day !== null && row.day < start).map((row) => ({ ...row, scale: currencyScale(one.currency) })));
        const payments = await rows.saidBefore(entry.payments, given.map((one) => one.key), start);
        const less = new Map(
          given.map((one) => {
            const said = payments.get(one.key);
            const were = said === undefined || !lessColumns.some((name) => name in said) ? one.less : lessColumns.reduce((sum, name) => sum + (name in said ? minorOf(said[name], one.scale) : 0), 0);
            return [one.key, Math.max(0, were - (one.less - one.undated))] as const;
          }),
        );
        for (const one of loaded) {
          const family = one.family!;
          const was = orders.get(one.key)?.[column];
          let then = typeof was === 'string' ? classOf(was) : thenByRows(family, start, one.soldOnce, true);
          if (then === 'sold' && (one.soldOnce === null || one.soldOnce >= start)) then = 'none';
          const stood = asItStood(family, start, { then, less, lessFrom, soldOnce: one.soldOnce });
          const rules = rulesOf(place, wishes, [], { entry, day: one.soldOnce ?? family.order.soldDay });
          const open = stood === null ? 0 : leftOpen(sumOf(eventsOf(stood, rules)));
          const figures = open === 0 ? {} : { ...tidy(openSplit(family.order, open, rules, wishes.depositTax)), [THEN]: thenFigure(then) };
          const mine = family.payments.flatMap((row): [string, number][] => ((less.get(row.key) ?? 0) === 0 ? [] : [[row.key, less.get(row.key)!]]));
          if (open !== 0 || mine.length > 0) out.push({ entry, key: one.key, currency: one.currency, figures, less: mine });
        }
        await breathe();
      }
    }
    return out;
  }
  async function openingCurrencies(channel: OutsideChannel, place: AppPlace, wishes: Wishes): Promise<string[]> {
    if (place.takings.every((entry) => (entry.currency as { column?: string }).column === undefined)) return [];
    return [...new Set((await openAt(channel, place, wishes)).map((one) => one.currency))];
  }

  /** One month of the payments and refunds from before the start, as they are now. */
  async function listed(channel: OutsideChannel, place: AppPlace, source: string, answers: BooksAnswers): Promise<AppDocumentAnswer> {
    const wishes = await wishesOf(channel, place, answers);
    return { ok: true, document: await early.document(channel, place, oldTakings(meta, place, wishes), source, wishes.start) };
  }
  /** Orders open on the evening before the first day: written down, so the days after count from there. */
  async function opening(channel: OutsideChannel, place: AppPlace, currency: string, answers: BooksAnswers): Promise<AppDocumentAnswer> {
    const wishes = await wishesOf(channel, place, answers);
    return { ok: true, document: openingOf(channel, place, wishes, currency, await openAt(channel, place, wishes), await cardsAt(place, wishes)) };
  }
  /**
   * Gift cards since the first day: what was left on them the evening before
   * (what is left now, less what was done with them since), and each row since.
   * `from`: the app it came from; null for one that was brought over with its
   * value, which the books hold already. No sample, and nothing done with one.
   */
  async function cardsSince(place: AppPlace, wishes: Wishes): Promise<CardsSince | null> {
    const { cards } = place;
    if (cards?.way == null || place.currency === null) return null;
    const scale = currencyScale(place.currency);
    const tables = createTables(meta, place, wishes.clock);
    const columns = [cards.amount, cards.at, cards.card, cards.way.column, ...(cards.source === null ? [] : [cards.source])];
    const start = new Map<string, number>();
    // A day ahead: a clock that is a little off leaves no row out.
    const since = await tables.byWeek(cards.ledger, cards.at, { from: wishes.start, to: shiftDay(dayAt(now(), wishes.clock), 1) }, columns);
    // One that lacks its day is named as such: it was no part of the start.
    since.push(...(await tables.byKeys(cards.ledger, await tables.undatedOf(cards.ledger, cards.amount, cards.at), columns)));
    for await (const rows of tables.newest(cards.cards, [cards.balance], (query) => query.where(tables.ref(`o.${cards.balance}`) as never, '<>', 0 as never))) {
      for (const row of rows) if (!(await tables.isSample(cards.cards, row))) start.set(tables.keyOf(cards.cards, row), minorOf(row[cards.balance], scale));
    }
    const tried = await sampleCards(place, tables, since);
    const rows: { key: string; day: string; amount: number; from: string | null }[] = [];
    let seen = 0;
    for (const row of since) {
      // The day of a moment in a zone takes its time, and a year has many rows.
      if ((seen += 1) % 500 === 0) await breathe();
      const card = String(row[cards.card]);
      if (tried.has(card) || (await tables.isSample(cards.ledger, row))) continue;
      const amount = minorOf(row[cards.amount], scale);
      start.set(card, (start.get(card) ?? 0) - amount);
      const day = tables.dayOf(cards.ledger, cards.at, row);
      const source = cards.source === null ? '' : String(row[cards.source] ?? '').split(':')[0]!;
      // Only what its way says was done elsewhere is another app's: the ledger's own days book every other row, whatever app it names.
      const elsewhere = source === '' || source === place.appKey ? null : source;
      const from = isBrought(place, row) ? null : wayOfCard(place, row) === 'elsewhere' ? elsewhere : place.appKey;
      if (day !== null) rows.push({ key: tables.keyOf(cards.ledger, row), day, amount, from });
    }
    const then = [...start.values()].filter((one) => one !== 0);
    return { count: then.length, total: then.reduce((sum, one) => sum + one, 0), brought: await broughtBefore(place, tables, wishes.start), rows };
  }
  /** The value brought over from another system by rows that name a day before the first. */
  async function broughtBefore(place: AppPlace, tables: Tables, start: string): Promise<number> {
    const { ledger, amount, at, card, way } = place.cards!;
    if (way?.brought === undefined) return 0;
    const rows = await tables.among(ledger, way.column, way.brought, [amount, at, card]);
    const tried = await sampleCards(place, tables, rows);
    let [sum, seen] = [0, 0];
    for (const row of rows) {
      if ((seen += 1) % 500 === 0) await breathe();
      const day = tables.dayOf(ledger, at, row);
      if (day === null || day >= start || tried.has(String(row[card])) || (await tables.isSample(ledger, row))) continue;
      sum += minorOf(row[amount], currencyScale(place.currency!));
    }
    return sum;
  }
  /** What of the start had been brought over when it was written down. Null: nobody wrote that down then. */
  async function broughtAtStart(send: string): Promise<number | null> {
    const part = (await repo.partsOf(send)).find((one) => one.aspect === 'cards');
    const brought = part?.figures?.[CARDS_BROUGHT];
    return part === undefined ? 0 : typeof brought === 'number' ? brought : null;
  }
  /** What is written down as the start: read until it says the same twice, for a card may be sold between its two tables being read. */
  async function cardsAt(place: AppPlace, wishes: Wishes): Promise<CardsSince | null> {
    let last = await cardsSince(place, wishes);
    for (let n = 0; last !== null && n < 4; n += 1) {
      const next = await cardsSince(place, wishes);
      if (next?.total === last.total && next.brought === last.brought) break;
      last = next;
    }
    return last;
  }
  function openingOf(channel: OutsideChannel, place: AppPlace, wishes: Wishes, currency: string, all: readonly OpenOrder[], cards: { count: number; total: number; brought: number } | null): AppDocument {
    const booked = nothingBooked();
    const parts: OutsidePart[] = [];
    for (const one of all.filter((open) => open.currency === currency)) {
      const owner = ownerOf(place.place, one.entry.word.id, one.key);
      for (const [rowKey, less] of one.less) parts.push({ connectionId: place.connectionId, tableName: one.entry.payments.id, rowKey, aspect: LESS, figures: { [LESS]: less }, owner });
      const lines = new Map(Object.entries(one.figures).filter((line): line is [string, [number, number]] => typeof line[1] !== 'number'));
      if (lines.size === 0) continue;
      const [net, tax] = [...lines.values()].reduce(([n, t], [a, b]) => [n + a, t + b], [0, 0]);
      addUp(booked, { ...nothingBooked(), lines, net, tax, total: net + tax });
      parts.push({ connectionId: place.connectionId, tableName: one.entry.orders.id, rowKey: one.key, aspect: 'open', figures: one.figures as PartFigures, owner });
    }
    if (cards !== null && (cards.count > 0 || cards.brought !== 0) && currency === place.currency) {
      const figures = cardFigures(cards.total, { is: 'other' }, rulesOf(place, wishes, []));
      const [net, tax] = (figures['cards'] as [number, number] | undefined) ?? [0, 0];
      addUp(booked, { ...nothingBooked(), lines: new Map(net === 0 && tax === 0 ? [] : [['cards', [net, tax]]]), net, tax, total: net + tax });
      parts.push({ connectionId: place.connectionId, tableName: place.cards!.cards.id, rowKey: CARDS, aspect: 'cards', figures: { cards: [net, tax], [CARDS_COUNT]: cards.count, [CARDS_BROUGHT]: cards.brought }, owner: null });
    }
    const open = parts.some((part) => part.aspect === 'open') || (cards !== null && cards.count > 0 && currency === place.currency);
    return { ...documentOf(place, booked, { number: `${channel.mark}-OPEN-${hash(`${place.place}~${currency}`, 6)}`, day: shiftDay(wishes.start, -1), currency }, parts), never: open ? OPENING : NOTHING_OPEN };
  }

  /** What was open, by currency: as it is written down, or as it would be with the first day of now, or another one. */
  async function openings(channel: OutsideChannel, place: AppPlace, answers: BooksAnswers, start?: string): Promise<BooksOpening[]> {
    const known = { place: place.place, app: place.appName };
    const written = start === undefined ? await repo.beginning(channel.id, OPENING, `${place.place}~open~`) : [];
    if (written.length > 0) {
      return Promise.all(
        written.map(async (send) => {
          const parts = await repo.partsOf(send.id);
          return { ...known, day: send.day, currency: send.currency, orders: parts.filter((part) => part.aspect === 'open').length, cards: cardsIn(parts), total: send.total, entry: send.id, ...sidesOf(place, send.currency, parts) };
        }),
      );
    }
    const wishes = await wishesOf(channel, place, answers);
    if (start !== undefined) wishes.start = start;
    const all = await openAt(channel, place, wishes);
    const cards = await cardsAt(place, wishes);
    return currenciesOf(place, all.map((one) => one.currency)).map((currency) => {
      const { day, decimals, lines, money, total, parts } = openingOf(channel, place, wishes, currency, all, cards);
      return { ...known, day, currency, orders: parts.filter((part) => part.aspect === 'open').length, cards: cardsIn(parts), total, entry: null, decimals, lines: lines.map(({ line, net, tax }) => ({ line, net, tax })), money };
    });
  }

  /** Both sides of an entry by the figures its rows were written down with. */
  function sidesOf(place: AppPlace, currency: string, parts: readonly OutsidePart[]): AppSides {
    const [lines, money] = [new Map<string, [number, number]>(), new Map<string, number>()];
    for (const [line, one] of parts.flatMap((part) => Object.entries(part.figures ?? {}))) {
      if (typeof one === 'number') {
        if (line.startsWith('m.')) money.set(line.slice(2), (money.get(line.slice(2)) ?? 0) + one);
      } else {
        const [net, tax] = lines.get(line) ?? [0, 0];
        lines.set(line, [net + (one[0] ?? 0), tax + (one[1] ?? 0)]);
      }
    }
    const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
    return {
      decimals: currencyScale(currency),
      lines: [...lines].filter(([, [net, tax]]) => net !== 0 || tax !== 0).sort(([a], [b]) => order(a, b)).map(([line, [net, tax]]) => ({ line: lineName(place.appKey, line), net, tax })),
      money: [...money].filter(([, amount]) => amount !== 0).sort(([a], [b]) => order(a, b)).map(([line, amount]) => ({ line, amount })),
    };
  }

  /** The number of the order each of these rows was written down for. A counted drawer belongs to none. */
  async function labels(place: AppPlace, parts: readonly OutsidePart[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const owned = parts.flatMap((part) => (part.owner == null ? [] : [{ part, of: orderOf(part.owner) }]));
    for (const entry of place.takings) {
      const mine = owned.filter((one) => one.of?.entry === entry.word.id);
      if (mine.length === 0) continue;
      const names = await createRows(meta, place, entry, { timezone: place.timezone, ends: 0 }).labels([...new Set(mine.map((one) => one.of!.key))]);
      for (const { part, of } of mine) out.set(rowRef(part), names.get(of!.key) ?? of!.key);
    }
    return out;
  }

  /** The one order a row of a day belongs to. */
  async function apart(place: AppPlace, send: OutsideSend, row: SendRow): Promise<SourceRef | null> {
    const what = daySourceOf(send.source);
    // What changed of one order of a day that was left out is nothing alone.
    if (what === null || what.alone !== null || what.asks) return null;
    const ref = (entry: string, key: string): SourceRef => ({ kind: send.kind, source: ownerOf(send.source, entry, key) });
    const written = (await repo.partsOf(send.id)).find((part) => part.connectionId === row.connectionId && part.tableName === row.tableName && part.rowKey === row.rowKey);
    const owner = written?.owner == null ? null : orderOf(written.owner);
    if (owner !== null) return ref(owner.entry, owner.key);
    // It joined since the day was written down.
    for (const entry of place.takings) {
      if (row.tableName === entry.orders.id) return ref(entry.word.id, row.rowKey);
      const [key] = row.tableName === entry.payments.id ? await createRows(meta, place, entry, { timezone: place.timezone, ends: 0 }).claimed([row.rowKey]) : [];
      if (key !== undefined) return ref(entry.word.id, key);
    }
    return null;
  }

  /** Whether rows of an entry that went say something else now, and no other entry will take the difference. */
  async function changed(channel: OutsideChannel, place: AppPlace, send: OutsideSend, answers: BooksAnswers): Promise<boolean> {
    const wishes = await wishesOf(channel, place, answers);
    const today = dayAt(now(), wishes.clock);
    const own = await repo.partsOf(send.id);
    const has = new Set(own.map((part) => `${part.owner ?? ''} ${part.tableName} ${part.rowKey}`));
    const orders = [...new Set(own.flatMap((part) => (part.owner === null ? [] : [part.owner])))].flatMap((owner) => orderOf(owner) ?? []);
    for (const entry of place.takings) {
      const rows = createRows(meta, place, entry, wishes.clock, wishes.real);
      const keys = orders.filter((one) => one.entry === entry.word.id).map((one) => one.key);
      for (let at = 0; at < keys.length; at += BATCH) {
        for (const one of await standings(channel, place, entry, rows, wishes, await rows.families(keys.slice(at, at + BATCH)), null, new Set())) {
          // It went as a sale and is sample data now, or is not there any more: no other entry says so.
          if (one.tried || one.family === null) {
            const held = tidy(sumOf(one.state.booked.filter((part) => part.dead !== true && !part.aspect.startsWith('open'))));
            const marks = (wishes.seen.ofRow.get(rowName(entry.orders.id, one.key)) ?? []).filter((mark) => mark.why === (one.tried ? 'sample' : 'row-gone'));
            if (Object.keys(held).length > 0 && !marks.some((mark) => Object.keys(plus(held, mark.figures as Figures)).length === 0)) return true;
            continue;
          }
          const goes = wishes.corrections && reached(one, today);
          const owner = ownerOf(place.place, entry.word.id, one.key);
          // The change of a day that was left out stands in an entry of its own; only what was entered by hand order by order does not.
          if (unbookedOf(one.state).some((left) => left.again && differs(left) && (left.asks === undefined ? !goes : left.asks.how === 'seen' || !asksOn(left.asks, left.asks.day ?? '', wishes.corrections)) && has.has(`${owner} ${tableNameOf(entry, left.event.row)} ${left.event.key}`))) return true;
        }
      }
    }
    const counted = countedKeys(place, own.filter((part) => part.owner === null));
    if (counted.size === 0) return false;
    const since = shiftDay(today, -FAR_DAYS);
    for (const one of await countedOf(channel, place, createTables(meta, place, wishes.clock), wishes, { span: null, keys: counted }, null, new Set())) {
      const left = one.is === 'there' ? countedLeft(one) : countedLeft({ says: {}, booked: one.booked });
      if (Object.keys(left).length > 0 && !(wishes.corrections && one.is === 'there' && one.day !== null && one.day >= since)) return true;
    }
    return false;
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
      /** At the rate its line is matched with, and what is paid before such a sale at the same. */
      const inside = (as: string): void => {
        add(as, 'sales', true, null, as, true);
        const rate = rates.get(lineName(place.appKey, as));
        if (deposits && rate !== undefined) add(`open.${String(Math.round(rate / 10))}`, 'debts', true, Math.round(rate / 10), 'open', false);
      };
      for (const { as, rate, place: where } of used.split) {
        if (rate === null) {
          inside(as);
          continue;
        }
        const bp = Math.round(rate / 10);
        add(`${as}.${String(bp)}${where === null ? '' : `.${where}`}`, 'sales', true, bp, as, true);
        if (deposits) add(`open.${String(bp)}`, 'debts', true, bp, 'open', false);
      }
      for (const part of entry.word.parts) {
        if (part.as === 'cards') money('cards');
        else if (part.net === undefined && part.tax === 'inside') inside(part.as);
        else if (part.net === undefined) add(part.as, 'sales', false, null, part.as, true);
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
    if (place.cards?.way != null) {
      money('cards');
      for (const way of place.cards.way.money) money(moneyLine(way, null, new Set()));
      add('cards-other', 'sales', answers.get('cards-tax') === 'sold', null, 'cards-other', false);
    }
    return [...out.values()];
  }

  /** The sales of a time that are not in the books, or not whole, for their money was never entered here. */
  async function notPaid(channel: OutsideChannel, place: AppPlace, span: Span, answers: BooksAnswers): Promise<{ entry: TakingsEntry; one: Standing; day: string; figures: Figures }[]> {
    const out: { entry: TakingsEntry; one: Standing; day: string; figures: Figures }[] = [];
    if (!place.takings.some((entry) => entry.word.unentered === 'ask')) return out;
    const wishes = await wishesOf(channel, place, answers);
    for (const entry of place.takings) {
      if (entry.word.unentered !== 'ask') continue;
      const rows = createRows(meta, place, entry, wishes.clock, wishes.real);
      const keys = await rows.soldIn(span);
      for (let at = 0; at < keys.length; at += BATCH) {
        for (const one of await standings(channel, place, entry, rows, wishes, (await rows.families(keys.slice(at, at + BATCH))).filter(isLive), null, new Set())) {
          const day = one.family?.order.soldDay ?? null;
          const figures = one.family === null || one.onlyTried !== null || one.apart || day === null || day < wishes.start ? {} : notEntered(one.family, one.state.rules);
          if (Object.keys(figures).length > 0) out.push({ entry, one, day: day!, figures });
        }
      }
    }
    return out;
  }

  /** The refunds in an entry that handed out another sum than they say came back, as their rows are now. */
  async function refundsNoted(channel: OutsideChannel, place: AppPlace, send: OutsideSend, answers: BooksAnswers): Promise<(NamedRow & { currency: string; off: RefundOff })[]> {
    const out: (NamedRow & { currency: string; off: RefundOff })[] = [];
    const parts = await repo.partsOf(send.id);
    for (const entry of place.takings) {
      if (entry.word.parts.every((part) => part.back === undefined)) continue;
      const mine = new Map<string, Set<string>>();
      for (const part of parts) {
        const of = part.owner === null || part.tableName !== tableNameOf(entry, 'refund') ? null : orderOf(part.owner);
        if (of?.entry === entry.word.id) mine.set(of.key, (mine.get(of.key) ?? new Set()).add(part.rowKey));
      }
      if (mine.size === 0) continue;
      const wishes = await wishesOf(channel, place, answers);
      const rows = createRows(meta, place, entry, wishes.clock, wishes.real);
      const keys = [...mine.keys()];
      for (let at = 0; at < keys.length; at += BATCH) {
        for (const one of await standings(channel, place, entry, rows, wishes, (await rows.families(keys.slice(at, at + BATCH))).filter(isLive), null, new Set())) {
          if (one.family === null) continue;
          for (const off of refundsOff(one.family, one.state.rules)) if (off.keys.some((key) => mine.get(one.key)!.has(key))) out.push({ ...nameOf(place, entry, one.key, one.family.order.label), currency: one.currency, off });
        }
      }
    }
    return out;
  }

  return { collect, document, before, listed, opening, openings, openedOf, cardsSince, broughtAtStart, notPaid, refundsNoted, apart, changed, lines, sidesOf, labels };
}
export type Days = ReturnType<typeof createDays>;
