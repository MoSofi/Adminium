// SPDX-License-Identifier: MIT
/**
 * Payments, refunds and credit notes with a day from BEFORE the start of the
 * books. None of them is ever booked by itself: the owner's old books have
 * them, or nobody can tell. But one may be typed in later with an old day, or
 * an old one deleted and typed in anew with the day of today, and then money
 * is missing or there twice.
 *
 * So all of them are written down once, month by month, as they stood when the
 * books began: number, order or invoice, sum and day (`LISTED`). The proof
 * lays that list beside the rows of now and names what is not the same on
 * both sides. A person says what is so: they put its day right, and it goes
 * like any other, or say that they have seen to it.
 *
 * Books that began before there was such a list get it at their first look.
 */
import { createHash } from 'node:crypto';

import { currencyScale } from '@adminium/manifest';
import { outsideSendsRepo, type MetaDb, type OutsideChannel, type OutsidePart, type PartFigures } from '@adminium/meta';

import type { AppDocument, BooksWhy } from '../sources.js';
import type { AppPlace } from './places.js';
import { breathe, createRows, dayAt, shiftDay, type Clock, type OldRow, type Span } from './read.js';
import type { Unseen } from './seen.js';
import { FAR_DAYS, HAD, LISTED, NOTHING_OPEN, orderOf, ownerOf, type Wishes } from './standing.js';

/** The same as money, for a person to look for. */
export interface OldMoney extends OldRow {
  kind: 'payment' | 'refund' | 'credit';
  label: string;
  currency: string;
  amount: number;
}
/** What of an app can carry an old day. */
export interface OldRows {
  /** The app, and what of it. */
  name: string;
  clock: Clock;
  kindOf(table: string): OldMoney['kind'];
  /** The rows of a time, or these by their keys. */
  read(which: Span | ReadonlyMap<string, readonly string[]>): Promise<OldRow[]>;
  /** Those of them that are money from before the start: no sample, no try. */
  money(rows: readonly OldRow[]): Promise<OldMoney[]>;
  /** How the orders or invoices of these are called now. One that is not in the answer is the owner's own matter. */
  labels(owners: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

const SUM = 'r.sum';
const ON = 'r.on';
const AT = 'r.at';
/** The figure with the amount says its currency. */
const AMOUNT = 'c.';
const DAY_MS = 86_400_000;

export const dayOfRow = ({ when }: Pick<OldRow, 'when'>, clock: Clock): string => ('on' in when ? when.on : dayAt(when.at, clock));
const figuresOf = ({ sum, when, currency, amount }: OldMoney): PartFigures => ({ [SUM]: sum, ...('on' in when ? { [ON]: Date.parse(`${when.on}T00:00:00Z`) / DAY_MS } : { [AT]: when.at }), [`${AMOUNT}${currency.toLowerCase()}`]: amount });
function rowOf(part: Pick<OutsidePart, 'tableName' | 'rowKey' | 'owner' | 'figures'>): OldRow {
  const figures = part.figures as Record<string, number>;
  return { table: part.tableName, key: part.rowKey, owner: part.owner ?? '', sum: figures[SUM]!, when: ON in figures ? { on: new Date(figures[ON]! * DAY_MS).toISOString().slice(0, 10) } : { at: figures[AT]! } };
}
const idOf = (one: Pick<OldRow, 'table' | 'key'>): string => `${one.table} ${one.key}`;

/** The months in which such a row is looked for: no further back than anything else. */
function monthsOf(start: string, today: string): Span[] {
  const out: Span[] = [];
  for (let from = `${shiftDay(today < start ? start : today, -FAR_DAYS).slice(0, 7)}-01`; from < start; ) {
    const next = `${shiftDay(from, 31).slice(0, 7)}-01`;
    out.push({ from, to: shiftDay(next < start ? next : start, -1) });
    from = next;
  }
  return out;
}

export function createBefore(meta: MetaDb) {
  const repo = outsideSendsRepo(meta);
  const sourceOf = (rows: Pick<OldRows, 'name'>, month: Span): string => `${rows.name}~${month.from.slice(0, 7)}`;

  /** The months that are not written down yet, the last first: it is the one that somebody still works on. */
  async function* collect(rows: Pick<OldRows, 'name'>, start: string, today: string, fresh: (kind: string, sources: readonly string[]) => Promise<string[]>): AsyncGenerator<{ kind: string; source: string }> {
    for (const source of await fresh(LISTED, monthsOf(start, today).reverse().map((month) => sourceOf(rows, month)))) yield { kind: LISTED, source };
  }

  /** One month of the list, as it stands now. */
  async function document(channel: OutsideChannel, place: AppPlace, rows: OldRows, source: string, start: string): Promise<AppDocument> {
    const from = `${source.split('~').at(-1)!}-01`;
    const month = monthsOf(start, from).find((one) => one.from === from);
    const parts = month === undefined ? [] : (await rows.money(await rows.read(month))).map((one): OutsidePart => ({ connectionId: place.connectionId, tableName: one.table, rowKey: one.key, aspect: HAD, figures: figuresOf(one), owner: one.owner }));
    const currency = place.currency ?? 'EUR';
    const word = createHash('sha256').update(source).digest('hex').slice(0, 8).toUpperCase();
    return { number: `${channel.mark}-LIST-${word}`, day: shiftDay(start, -1), due: null, currency, decimals: currencyScale(currency), party: null, lines: [], money: [], net: 0, tax: 0, total: 0, parts, never: NOTHING_OPEN };
  }

  /** What is not in the list and carries an old day, and what is in it and is not there any more as it was. */
  async function named(channel: OutsideChannel, place: AppPlace, rows: OldRows, start: string, today: string): Promise<Unseen[]> {
    const out: Unseen[] = [];
    const same = (a: OldRow | undefined, b: OldRow): boolean => a !== undefined && a.owner === b.owner && a.sum === b.sum && (('at' in a.when && 'at' in b.when && a.when.at === b.when.at) || dayOfRow(a, rows.clock) === dayOfRow(b, rows.clock));
    const keysOf = (some: readonly OldRow[]): Map<string, string[]> => some.reduce((all, { table, key }) => all.set(table, [...(all.get(table) ?? []), key]), new Map<string, string[]>());
    const line = (one: Omit<OldMoney, keyof OldRow> & OldRow, why: BooksWhy): Unseen => ({
      connectionId: place.connectionId,
      tableName: one.table,
      rowKey: one.key,
      label: one.label,
      currency: one.currency,
      // As every other sum of a line: net and tax. What the tax of old money is, nobody here can say.
      figures: { [one.kind]: [one.amount, 0] },
      why,
      entry: null,
      day: dayOfRow(one, rows.clock),
      // A number may be given twice: the same one of another order is another line.
      byHand: { owner: null, parts: [{ row: one.kind, key: one.key, aspect: one.owner, figures: {} }] },
    });
    for (const month of monthsOf(start, today)) {
      const list = await repo.bySource(channel.id, LISTED, sourceOf(rows, month));
      if (list === null) continue;
      const parts = new Map((await repo.partsOf(list.id)).map((part) => [idOf({ table: part.tableName, key: part.rowKey }), part]));
      const had = new Map([...parts].map(([id, part]) => [id, rowOf(part)]));
      const now = new Map((await rows.read(month)).map((one) => [idOf(one), one]));
      await breathe();
      // Where the clock of the books was set anew, a row of the first or last night stands in the month beside it.
      let since = [...now].flatMap(([id, one]) => (same(had.get(id), one) ? [] : [one]));
      for (const [table, keys] of keysOf(since)) {
        const beside = new Map((await repo.booked(channel.id, place.connectionId, table, keys)).filter((part) => part.aspect === HAD).map((part) => [part.rowKey, rowOf(part)]));
        since = since.filter((one) => one.table !== table || !same(beside.get(one.key), one));
      }
      let gone = [...had].flatMap(([id, one]) => (same(now.get(id), one) ? [] : [one]));
      if (gone.length > 0) {
        const beside = new Map((await rows.read(keysOf(gone))).map((one) => [idOf(one), one]));
        gone = gone.filter((one) => !same(beside.get(idOf(one)), one));
      }
      if (since.length > 0) out.push(...(await rows.money(since)).map((one) => line(one, 'before-start')));
      const labels = gone.length === 0 ? new Map<string, string>() : await rows.labels([...new Set(gone.map((one) => one.owner))]);
      for (const one of gone) {
        const [currency, amount] = Object.entries(parts.get(idOf(one))!.figures as Record<string, number>).find(([name]) => name.startsWith(AMOUNT))!;
        const label = labels.get(one.owner);
        if (label !== undefined) out.push(line({ ...one, kind: rows.kindOf(one.table), label, currency: currency.slice(AMOUNT.length).toUpperCase(), amount }, 'not-as-then'));
      }
      await breathe();
    }
    return out;
  }

  return { collect, document, named };
}

/** The payments and refunds of an app's orders. */
export function oldTakings(meta: MetaDb, place: AppPlace, { clock, start, real }: Pick<Wishes, 'clock' | 'start' | 'real'>): OldRows {
  const kinds = place.takings.map((entry) => ({ entry, rows: createRows(meta, place, entry, clock, real) }));
  const owned = (owners: readonly string[], entry: string): Map<string, string> => new Map(owners.flatMap((owner) => (orderOf(owner)?.entry === entry ? [[orderOf(owner)!.key, owner] as const] : [])));
  return {
    name: `${place.place}~days`,
    clock,
    kindOf: (table) => (place.takings.some((entry) => entry.payments.id === table) ? 'payment' : 'refund'),
    async read(which) {
      const out = new Map<string, OldRow>();
      for (const { entry, rows } of kinds) for (const { order, ...one } of await rows.asSaid(which)) if (!out.has(idOf(one))) out.set(idOf(one), { ...one, owner: ownerOf(place.place, entry.word.id, order) });
      return [...out.values()];
    },
    async money(some) {
      const out: OldMoney[] = [];
      const wanted = new Map(some.map((one) => [idOf(one), one]));
      for (const { entry, rows } of kinds) {
        const orders = [...owned(some.map((one) => one.owner), entry.word.id).keys()];
        for (let at = 0; at < orders.length; at += 200) {
          for (const { family, tried, currency } of await rows.families(orders.slice(at, at + 200))) {
            if (family === null || tried) continue;
            const add = (kind: OldMoney['kind'], table: string, key: string, day: string | null, amount: number): void => {
              const one = wanted.get(idOf({ table, key }));
              if (one !== undefined && day !== null && day < start && amount !== 0) out.push({ ...one, kind, label: family.order.label, currency, amount });
            };
            for (const one of family.payments) add('payment', entry.payments.id, one.key, one.day, one.minus ? -one.amount : one.amount);
            for (const one of family.refunds) if (!one.moved && one.done) add('refund', entry.refunds!.table.id, one.key, one.day, one.amount);
          }
          await breathe();
        }
      }
      return out;
    },
    async labels(owners) {
      const out = new Map(owners.map((owner) => [owner, orderOf(owner)?.key ?? owner]));
      for (const { entry, rows } of kinds) {
        const mine = owned(owners, entry.word.id);
        for (const [key, label] of await rows.labels([...mine.keys()])) out.set(mine.get(key)!, label);
      }
      return out;
    },
  };
}
