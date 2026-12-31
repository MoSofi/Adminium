// SPDX-License-Identifier: MIT
/**
 * An order as the books count it, read from the app's tables: its row, its
 * payments, its refunds, and what the payment service moved. Nothing here says
 * what goes on which day: `figures.ts` and `day.ts` do.
 */
import { currencyScale, ratioText, toRatio } from '@adminium/manifest';
import { auditRepo, paymentAttemptsRepo, refundsRepo, type MetaDb, type PaymentAttempt, type RefundRow } from '@adminium/meta';
import type { ExpressionBuilder, Kysely, SelectQueryBuilder } from 'kysely';

import { sampleKeyOf, sampleKeysOf } from '../../apps/sample-ledger.js';
import { asInstant } from '../../automations/conditions.js';
import type { SourceDatabase } from '../../connections/manager.js';
import type { ResolvedTable } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { venueClock, venueDay, wallTimeToInstant } from '../../crud/venue-time.js';
import { bindWriteValue } from '../../crud/write-values.js';
import { calendarDay, pkOfRowKey, rowKeyOf } from '../../payments/payables.js';
import { movedBack, NOT_REAL, realMoney, type Moved } from '../moved.js';
import type { BooksCheck } from '../sources.js';
import { CASH_OFF, filledBy, type Family, type OrderPart, type PaymentFigures, type RefundFigures, type RowKind } from './figures.js';
import type { AppPlace, TakingsEntry } from './places.js';

/** The rows of money the payment service told of stand under this name: they are in no table of the app. */
export const MOVED_TABLE = '@refunds';
const CHUNK = 200;

/** When a day begins: at midnight of the place, or that many hours after. */
export interface Clock {
  timezone: string;
  ends: number;
}
export const shiftDay = (day: string, by: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

export function dayAt(at: number, clock: Clock): string {
  if (clock.ends === 0) return venueDay(new Date(at), clock.timezone);
  try {
    const { day, minute } = venueClock(new Date(at), clock.timezone);
    return minute < clock.ends * 60 ? shiftDay(day, -1) : day;
  } catch {
    return venueDay(new Date(at - clock.ends * 3_600_000), 'UTC');
  }
}
/** The first moment of a day. */
export function startOf(day: string, clock: Clock): number {
  try {
    const at = wallTimeToInstant(`${day}T${String(clock.ends).padStart(2, '0')}:00`, clock.timezone);
    if (at !== null) return at.getTime();
  } catch {
    // A zone no calendar knows: UTC stands, as for the day of a moment.
  }
  return Date.parse(`${day}T00:00:00Z`) + clock.ends * 3_600_000;
}

/** Whole minor units; nothing is nought. */
export function minorOf(value: unknown, scale: number, minor = false): number {
  const ratio = toRatio(value);
  if (ratio === null) return 0;
  return Number(ratioText(ratio, minor ? 0 : scale).replace('.', ''));
}
/** A rate in percent as thousandths of one. */
export const rateOf = (value: unknown): number => minorOf(value, 3);

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' || typeof value === 'bigint' ? String(value) : '');
/** A word of an app as part of a line's name. */
const slug = (value: unknown, most: number): string => text(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, most);

/** The line a way of paying goes to. */
export function moneyLine(method: unknown, provider: unknown, online: ReadonlySet<string>): string {
  const service = slug(provider, 28);
  if (service !== '') return `online:${service}`;
  const way = slug(method, 28);
  if (way === 'gift-card' || way === 'giftcard') return 'cards';
  if (way === 'bank' || way === 'bank-transfer' || way === 'transfer') return 'transfer';
  if (way === '' || online.has(text(method))) return 'online';
  return way;
}

/** A moment or a day of a row, on the books' clock. */
function whenOf(table: ResolvedTable, column: string, row: Row, clock: Clock): { day: string | null; at: number } {
  const value = row[column];
  if (table.columns.get(column)?.logicalType === 'date') {
    const day = calendarDay(value);
    return { day, at: day === null ? Number.MAX_SAFE_INTEGER : startOf(day, clock) };
  }
  const at = asInstant(value);
  return at === null ? { day: null, at: Number.MAX_SAFE_INTEGER } : { day: dayAt(at, clock), at };
}

export interface LoadedFamily {
  key: string;
  /** Null: the order is not there any more. */
  family: Family | null;
  /** Sample data, or an order of a rehearsal: never for the books. */
  tried: boolean;
  /** Payments that were only a try. The order has none of them, and whoever counts its rows needs them. */
  trials: readonly { key: string; day: string | null; amount: number }[];
  /** Nothing but such a payment stands for its money, so it is no sale: the day it would have been one on. */
  onlyTried: { day: string | null } | null;
  /** The same, and somebody says that it is a real sale. */
  saidReal: boolean;
  currency: string;
  /** Whether the day it was sold on is its own row's, and not its last payment's. */
  dated: boolean;
  /** The day it was once sold on, also where it was given up since. Null: never, or its rows do not say. */
  soldOnce: string | null;
  /** Its own rows say something that cannot be booked: another currency, a state the app does not name. */
  trouble: Extract<BooksCheck, 'currency' | 'order-state' | 'order-rate'> | null;
}

/** A question to an app's table, whose columns nobody knows before. */
type Asked = SelectQueryBuilder<never, never, Record<string, unknown>>;
/** So many rows of a list without a span are read at once. */
const PAGE = 500;

/** A row of a day as the database lists it. */
export interface CountedRow {
  key: string;
  order: string;
  sum: unknown;
}

/** Between two days, both in it. */
export interface Span {
  from: string;
  to: string;
}

/** A row as its table says it. The day stands on it (`on`), or is that of a moment (`at`) on the books' clock. */
export interface OldRow {
  table: string;
  key: string;
  /** Its order or its invoice. */
  owner: string;
  /** In thousandths, or as it is kept: only to be compared. */
  sum: number;
  when: { on: string } | { at: number };
}

/**
 * Lets everything else have a turn. A database that answers at once (SQLite)
 * would otherwise keep the whole server waiting until all days are read.
 */
export const breathe = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** The tables of one place, whatever stands in them. Made for one run: what a sample left is asked once. */
export function createTables(meta: MetaDb, place: AppPlace, clock: Clock) {
  const { db, dialect, connectionId } = place;
  const samples = new Map<string, Promise<Set<string>>>();
  const samplesOf = (table: ResolvedTable): Promise<Set<string>> => {
    const known = samples.get(table.id) ?? sampleKeysOf(meta, db, connectionId, table);
    samples.set(table.id, known);
    return known;
  };
  const isSample = async (table: ResolvedTable, row: Row): Promise<boolean> => {
    const known = await samplesOf(table);
    const key = known.size === 0 ? null : sampleKeyOf(table, row);
    return key !== null && known.has(key);
  };

  const ref = (column: string) => (db as Kysely<Record<string, Record<string, unknown>>>).dynamic.ref(column);
  const from = (table: ResolvedTable, columns: readonly (string | null | undefined)[]) =>
    (db as Kysely<SourceDatabase>).selectFrom(table.id).select([...new Set([...table.primaryKey, ...columns.filter((one): one is string => typeof one === 'string' && table.columns.has(one))])].map(ref) as never);

  /** The rows whose `column` is one of these, a few hundred at a time. */
  async function among(table: ResolvedTable, column: string, keys: readonly unknown[], columns: readonly (string | null | undefined)[]): Promise<Row[]> {
    const out: Row[] = [];
    for (let at = 0; at < keys.length; at += CHUNK) {
      out.push(...((await from(table, columns).where(ref(column) as never, 'in', keys.slice(at, at + CHUNK) as never).execute()) as Row[]));
      await breathe();
    }
    return out;
  }
  /** Keys come from every table of a comparison: one that this table can have no row for is not asked, for PostgreSQL refuses it. */
  const pks = (table: ResolvedTable, keys: readonly string[]): unknown[] => {
    const type = table.columns.get(table.primaryKey[0]!)?.logicalType;
    return keys.flatMap((key) => {
      if ((type === 'integer' || type === 'bigint') && !/^-?\d+$/.test(key)) return [];
      if (type === 'uuid' && !/^[0-9a-f-]{32,36}$/i.test(key)) return [];
      const pk = pkOfRowKey(table, key);
      return pk === null ? [] : [pk[table.primaryKey[0]!]];
    });
  };

  /** The rows with this moment in the span, by the column's own way of keeping one. */
  async function within(table: ResolvedTable, column: string, span: Span, columns: readonly (string | null | undefined)[], notNought: string | null = null): Promise<Row[]> {
    const resolved = table.columns.get(column);
    if (resolved === undefined) return [];
    const bound = (day: string): unknown => (resolved.logicalType === 'date' ? day : bindWriteValue(resolved, new Date(startOf(day, clock)).toISOString(), dialect));
    return (await from(table, columns)
      .where(ref(column) as never, '>=', bound(span.from) as never)
      .where(ref(column) as never, '<', bound(shiftDay(span.to, 1)) as never)
      .$if(notNought !== null, (query) => query.where(ref(notNought!) as never, '<>', 0 as never))
      .execute()) as Row[];
  }

  /** The same for a long time, a week at once. */
  async function byWeek(table: ResolvedTable, column: string, span: Span, columns: readonly (string | null | undefined)[]): Promise<Row[]> {
    const out: Row[] = [];
    for (let day = span.from; day <= span.to; day = shiftDay(day, 7)) {
      const to = shiftDay(day, 6);
      out.push(...(await within(table, column, { from: day, to: to < span.to ? to : span.to }, columns)));
      await breathe();
    }
    return out;
  }

  /** `day` as this column keeps a moment. */
  const boundOf = (table: ResolvedTable, column: string, day: string): unknown => {
    const resolved = table.columns.get(column);
    return resolved === undefined || resolved.logicalType === 'date' ? day : bindWriteValue(resolved, new Date(startOf(day, clock)).toISOString(), dialect);
  };

  /** Rows of a table, the newest first, so many at once. */
  async function* newest(table: ResolvedTable, columns: readonly string[], where: (query: Asked) => Asked): AsyncGenerator<Row[]> {
    const [pk, ...others] = table.primaryKey;
    let last: unknown = null;
    for (;;) {
      let query = where((db as Kysely<SourceDatabase>).selectFrom(`${table.id} as o` as never).select([...new Set([...table.primaryKey, ...columns])].map((one) => ref(`o.${one}`)) as never) as unknown as Asked);
      if (last !== null) query = query.where(ref(`o.${pk!}`) as never, '<', last as never);
      const rows = (await query.orderBy(ref(`o.${pk!}`) as never, 'desc').limit(PAGE).execute()) as Row[];
      if (rows.length > 0) yield rows;
      if (rows.length < PAGE || others.length > 0) return;
      last = rows.at(-1)![pk!];
      await breathe();
    }
  }

  /** Rows with a sum that say no day. */
  const undatedOf = async (table: ResolvedTable, amount: string, at: string): Promise<string[]> => {
    for await (const rows of newest(table, [], (query) => query.where(ref(`o.${at}`) as never, 'is', null as never).where(ref(`o.${amount}`) as never, '<>', 0 as never))) return rows.map((row) => rowKeyOf(table, row));
    return [];
  };

  /** These rows of a table, by their keys. */
  const byKeys = async (table: ResolvedTable, keys: readonly string[], columns: readonly string[]): Promise<Row[]> => (table.primaryKey.length === 1 ? among(table, table.primaryKey[0]!, pks(table, keys), columns) : []);

  return {
    keyOf: (table: ResolvedTable, row: Row): string => rowKeyOf(table, row),
    dayOf: (table: ResolvedTable, column: string, row: Row): string | null => whenOf(table, column, row, clock).day,
    ref, among, pks, within, byWeek, boundOf, newest, isSample, undatedOf, byKeys,
  };
}
export type Tables = ReturnType<typeof createTables>;

/** Reads one kind of takings. Made for one run: what a rehearsal or a sample left is asked once. `real`: orders with nothing but a test payment that somebody says are real sales, as `<entry>~<key>`. */
export function createRows(meta: MetaDb, place: AppPlace, entry: TakingsEntry, clock: Clock, real: Pick<ReadonlyMap<string, unknown>, 'has' | 'keys'> = new Map()) {
  const { db, dialect, connectionId } = place;
  const tables = createTables(meta, place, clock);
  const { ref, among, pks, within, byWeek, boundOf, newest, isSample } = tables;
  const { word, orders, payments, pay, refunds } = entry;
  const attempts = paymentAttemptsRepo(meta);
  const moves = refundsRepo(meta);
  const orderPk = orders.primaryKey[0]!;
  const keysOf = (rows: readonly Row[], column: string): string[] => rows.flatMap((row) => (row[column] === null || row[column] === undefined ? [] : [String(row[column])]));
  const linksOf = async (paymentKeys: readonly string[]): Promise<string[]> => keysOf(await among(payments, payments.primaryKey[0]!, pks(payments, [...new Set(paymentKeys)]), [pay.link]), pay.link);

  /** The payment row an attempt was written into, where it is one of these. */
  const recordedInto = (attempt: PaymentAttempt): string | null => {
    const mine = `row:${payments.id}:`;
    return attempt.payable.connectionId === connectionId && attempt.recordedKey?.startsWith(mine) === true ? attempt.recordedKey.slice(mine.length) : null;
  };

  /** Every order of which a row has its moment in the span. */
  async function touched(span: Span): Promise<string[]> {
    const keys = new Set<string>();
    const add = (some: readonly string[]) => some.forEach((key) => keys.add(key));
    for (const column of new Set([word.sold.at, word.rest?.at])) if (column !== undefined && column !== 'paid') add((await within(orders, column, span, [])).map((row) => rowKeyOf(orders, row)));
    add(keysOf(await within(payments, pay.at, span, [pay.link]), pay.link));
    if (refunds !== null) {
      const rows = await within(refunds.table, refunds.at, span, [refunds.payment, refunds.order]);
      if (refunds.done !== null) rows.push(...(await within(refunds.table, refunds.done, span, [refunds.payment, refunds.order])));
      if (refunds.order !== null) add(keysOf(rows, refunds.order));
      add(await linksOf(keysOf(refunds.order === null ? rows : rows.filter((row) => row[refunds.order!] === null), refunds.payment)));
    }
    const moved = await attempts.byIds(await moves.attemptsMovedBetween(startOf(span.from, clock), startOf(shiftDay(span.to, 1), clock)));
    add(await linksOf(moved.flatMap((one) => recordedInto(one) ?? [])));
    return [...keys];
  }

  /** Orders with money given back that is only a figure on a payment of that time. */
  async function givenBack(span: Span): Promise<string[]> {
    const less = (word.money?.less ?? []).filter((column) => payments.columns.has(column));
    if (less.length === 0) return [];
    const out = new Set<string>();
    for (const column of less) {
      for (const key of keysOf(await within(payments, pay.at, span, [pay.link], column), pay.link)) out.add(key);
      await breathe();
    }
    return [...out];
  }

  /**
   * Orders that say no day, or whose money or refunds do not: the newest first.
   * No span finds them, so whoever proves asks for them by name. What a day of
   * before the start stands beside is the owner's own matter, and not asked for.
   */
  async function* undated(start: string): AsyncGenerator<string[]> {
    const { when, at } = word.sold;
    const said = [...real.keys()].flatMap((one) => (one.startsWith(`${word.id}~`) ? [one.slice(word.id.length + 1)] : []));
    if (said.length > 0) yield said;
    /** Another payment of the same order, with a day: any, or one from before the start. */
    const dated = (query: Asked, link: string, before: boolean): Asked =>
      query.where((({ not, exists, selectFrom }: ExpressionBuilder<never, never>) => {
        const mine = (selectFrom(`${payments.id} as p` as never) as unknown as Asked).select(ref(`p.${pay.link}`) as never).whereRef(ref(`p.${pay.link}`) as never, '=', ref(link) as never);
        return not(exists((before ? mine.where(ref(`p.${pay.at}`) as never, '<', boundOf(payments, pay.at, start) as never) : mine.where(ref(`p.${pay.at}`) as never, 'is not', null as never)) as never));
      }) as never);
    for await (const rows of newest(orders, [], (query) => dated((at === 'paid' ? query : query.where(ref(`o.${at}`) as never, 'is', null as never)).where(ref(`o.${when.column}`) as never, 'in', [...when.in] as never), `o.${orderPk}`, false))) yield rows.map((row) => rowKeyOf(orders, row));
    const ofLate = (query: Asked): Asked =>
      at === 'paid'
        ? dated(query, `o.${pay.link}`, true)
        : query.where((({ exists, selectFrom }: ExpressionBuilder<never, never>) =>
            exists(
              (selectFrom(`${orders.id} as f` as never) as unknown as Asked)
                .select(ref(`f.${orderPk}`) as never)
                .whereRef(ref(`f.${orderPk}`) as never, '=', ref(`o.${pay.link}`) as never)
                .where((({ or, eb }: ExpressionBuilder<never, never>) => or([eb(ref(`f.${at}`) as never, 'is', null as never), eb(ref(`f.${at}`) as never, '>=', boundOf(orders, at, start) as never)])) as never) as never,
            )) as never);
    for await (const rows of newest(payments, [pay.link], (query) => ofLate(query.where(ref(`o.${pay.at}`) as never, 'is', null as never).where(ref(`o.${pay.link}`) as never, 'is not', null as never).where(ref(`o.${pay.amount}`) as never, '<>', 0 as never)))) yield [...new Set(keysOf(rows, pay.link))];
    if (refunds === null) return;
    for await (const rows of newest(refunds.table, [refunds.payment, ...(refunds.order === null ? [] : [refunds.order])], (query) => (refunds.done === null ? query : query.where(ref(`o.${refunds.done}`) as never, 'is', null as never)).where(ref(`o.${refunds.at}`) as never, 'is', null as never).where(ref(`o.${refunds.amount}`) as never, '<>', 0 as never))) {
      const own = refunds.order === null ? [] : keysOf(rows, refunds.order);
      yield [...new Set([...own, ...(await linksOf(keysOf(refunds.order === null ? rows : rows.filter((row) => row[refunds.order!] === null), refunds.payment)))])];
    }
  }

  /** Money that names no order of any kind. `span: null`: and says no day either. */
  async function* loose(span: Span | null): AsyncGenerator<{ key: string; day: string | null; figures: Record<string, number | [number, number]> }[]> {
    const none = (query: Asked): Asked => pay.links.reduce((asked, link) => asked.where(ref(`o.${link}`) as never, 'is', null as never), query.where(ref(`o.${pay.amount}`) as never, '<>', 0 as never));
    const inSpan = (query: Asked): Asked => (span === null ? query.where(ref(`o.${pay.at}`) as never, 'is', null as never) : query.where(ref(`o.${pay.at}`) as never, '>=', boundOf(payments, pay.at, span.from) as never).where(ref(`o.${pay.at}`) as never, '<', boundOf(payments, pay.at, shiftDay(span.to, 1)) as never));
    const { money } = word;
    const columns = [pay.amount, pay.at, pay.method, pay.reference, ...(pay.provider === null ? [] : [pay.provider]), ...[money?.tips, money?.minus?.column].filter((one): one is string => one !== undefined && payments.columns.has(one))];
    const scale = currencyScale(place.currency);
    for await (const rows of newest(payments, columns, (query) => none(inSpan(query)))) {
      const known = new Map((await attempts.byIds([...new Set(rows.map((row) => text(row[pay.reference])).filter((one) => one !== ''))])).map((one) => [one.id, one]));
      const out: { key: string; day: string | null; figures: Record<string, number | [number, number]> }[] = [];
      for (const row of rows) {
        const taken = known.get(text(row[pay.reference]));
        if ((taken !== undefined && !realMoney(taken)) || (await isSample(payments, row))) continue;
        const [tip, amount] = [money?.tips === undefined ? 0 : minorOf(row[money.tips], scale), minorOf(row[pay.amount], scale, pay.minor)];
        const way = money?.minus !== undefined && money.minus.in.includes(text(row[money.minus.column])) ? -1 : 1;
        const line = moneyLine(row[pay.method], (pay.provider === null ? '' : text(row[pay.provider])) || taken?.provider, pay.online);
        out.push({ key: rowKeyOf(payments, row), day: whenOf(payments, pay.at, row, clock).day, figures: { [`m.${line}`]: way * (amount + tip), ...(tip === 0 ? {} : { tips: [way * tip, 0] as [number, number] }) } });
      }
      yield out;
    }
  }

  const currencyOf = async (row: Row): Promise<string | null> => {
    const said = entry.currency as { connection?: true; fixed?: string; column?: string } | undefined;
    if (said?.fixed !== undefined) return said.fixed;
    if (said?.column !== undefined) return text(row[said.column]).toUpperCase() || null;
    return place.currency;
  };

  /** What was taken online for these payments: each with what moved back of it since. */
  async function online(rows: readonly Row[], ownRefunds: ReadonlySet<string>): Promise<Map<string, { attempt: PaymentAttempt; moved: (Moved & { row: RefundRow; tied: string | null })[] }>> {
    const byKey = new Map<string, PaymentAttempt>();
    const named = await attempts.byIds([...new Set(rows.map((row) => text(row[pay.reference])).filter((one) => one !== ''))]);
    for (const one of named) {
      const key = recordedInto(one);
      if (key !== null) byKey.set(key, one);
    }
    const byId = new Map(named.map((one) => [one.id, one]));
    for (const row of rows) {
      const key = rowKeyOf(payments, row);
      // Its row is written before the attempt says where: a server that stopped between the two leaves only the row to tell.
      const own = byId.get(text(row[pay.reference]));
      if (own !== undefined && !byKey.has(key)) byKey.set(key, own);
      if (byKey.has(key) || (pay.provider !== null ? text(row[pay.provider]) === '' : !pay.online.has(text(row[pay.method])))) continue;
      for (const one of await attempts.forPayable({ kind: 'profile', connectionId, tableName: orders.id, rowKey: String(row[pay.link]) }, 50)) {
        const into = recordedInto(one);
        if (into !== null) byKey.set(into, one);
      }
    }
    const all = await moves.forAttempts([...byKey.values()].map((one) => one.id));
    return new Map(
      [...byKey].map(([key, attempt]) => {
        const mine = all.filter((one) => one.attemptId === attempt.id);
        const moved = movedBack(attempt, mine).map((one) => {
          const row = mine.find((refund) => refund.id === one.ref.slice(one.ref.indexOf(':') + 1))!;
          const { appRow } = row;
          const tied = refunds !== null && appRow !== null && appRow.connectionId === connectionId && appRow.table === refunds.table.id && ownRefunds.has(appRow.rowKey) ? appRow.rowKey : null;
          return { ...one, row, tied };
        });
        return [key, { attempt, moved }];
      }),
    );
  }

  /** What a refund's row, or the one it links to, says came back of each part. Null: this app's say nothing of the kind. */
  function partsBack(row: Row | undefined, scale: number): RefundFigures['back'] {
    if (row === undefined || word.parts.every((part) => part.back === undefined)) return null;
    return word.parts.map(({ back }) => {
      if (back === undefined) return null;
      if (back.amount !== undefined) return { gross: minorOf(row[back.amount], scale), tax: null };
      const tax = minorOf(row[back.tax!], scale);
      return { gross: minorOf(row[back.net!], scale) + tax, tax };
    });
  }

  /** These orders with everything of theirs. */
  async function families(keys: readonly string[]): Promise<LoadedFamily[]> {
    const out: LoadedFamily[] = [];
    for (let at = 0; at < keys.length; at += CHUNK) out.push(...(await some(keys.slice(at, at + CHUNK))));
    return out;
  }

  async function some(keys: readonly string[]): Promise<LoadedFamily[]> {
    const { money, rest } = word;
    const wantedOrder = [word.number, word.sold.when.column, word.sold.at, word.total, word.paid?.column, money?.tipNow, money?.undone?.when.column, rest?.amount, rest?.at, ...(rest?.way ?? []), (entry.currency as { column?: string }).column, ...word.parts.flatMap((part) => [part.net, part.tax, part.rate, part.amount, part.place])];
    const orderRows = new Map((await among(orders, orderPk, pks(orders, keys), wantedOrder)).map((row) => [rowKeyOf(orders, row), row]));
    const less = money?.less ?? [];
    const paidRows = await among(payments, pay.link, pks(orders, keys), [pay.link, pay.amount, pay.at, pay.method, pay.provider, pay.reference, pay.currency, money?.tips, money?.minus?.column, ...less]);
    const paidOrder = new Map(paidRows.map((row) => [rowKeyOf(payments, row), String(row[pay.link])]));
    const cameBack = word.parts.flatMap((part) => [part.back?.net, part.back?.tax, part.back?.amount]);
    const back = refunds === null ? [] : [refunds.payment, refunds.order, refunds.amount, refunds.state, refunds.at, refunds.done, refunds.way, refunds.via?.column, word.refunds?.tax, ...(refunds.via === null ? cameBack : [])];
    const refundRows = new Map<string, Row>();
    if (refunds !== null) {
      const read = [...(await among(refunds.table, refunds.payment, pks(payments, [...paidOrder.keys()]), back)), ...(refunds.order === null ? [] : await among(refunds.table, refunds.order, pks(orders, keys), back))];
      for (const row of read) refundRows.set(rowKeyOf(refunds.table, row), row);
    }
    const via = new Map<string, Row>();
    if (refunds !== null && refunds.via !== null) {
      const { column, table, parts } = refunds.via;
      for (const row of await among(table, table.primaryKey[0]!, pks(table, [...new Set(keysOf([...refundRows.values()], column))]), [...Object.values(parts), ...cameBack])) via.set(rowKeyOf(table, row), row);
    }
    const paidOnline = await online(paidRows, new Set(refundRows.keys()));

    const out: LoadedFamily[] = [];
    for (const key of keys) {
      const row = orderRows.get(key);
      if (row === undefined) {
        out.push({ key, family: null, dated: false, soldOnce: null, tried: false, trials: [], onlyTried: null, saidReal: false, currency: place.currency ?? '', trouble: null });
        continue;
      }
      const said = await currencyOf(row);
      const currency = said ?? place.currency ?? '';
      const mine = paidRows.filter((one) => String(one[pay.link]) === key);
      const sample = await isSample(orders, row);
      // A payment that was only a try is no money, and takes nothing of a real order with it.
      const isTry = async (one: Row): Promise<boolean> => {
        const taken = paidOnline.get(rowKeyOf(payments, one));
        return (taken !== undefined && !realMoney(taken.attempt)) || (await isSample(payments, one));
      };
      const tryKeys = new Set((await Promise.all(mine.map(async (one) => ((await isTry(one)) ? [rowKeyOf(payments, one)] : [])))).flat());
      const scale = currencyScale(currency);
      let trouble: LoadedFamily['trouble'] = said === null ? 'currency' : null;
      const stands = text(row[word.sold.when.column]);
      const is = word.sold.when.in.includes(stands) ? 'sold' : word.kept?.includes(stands) === true ? 'kept' : 'none';
      if (is === 'none' && stands !== '' && word.none?.includes(stands) !== true) trouble = 'order-state';

      const parts = word.parts.map((part): OrderPart => {
        if (part.net !== undefined) {
          if (word.ownRate === true && part.rate !== undefined && text(row[part.rate]) === '') {
            const [net, tax] = [minorOf(row[part.net], scale), part.tax === undefined ? 0 : minorOf(row[part.tax], scale)];
            // A tax and no rate: nobody but its shop can say what it was.
            if (tax === 0) return { as: part.as, mode: 'inside', net, tax: 0, rate: 0, place: null };
            if (is !== 'none') trouble ??= 'order-rate';
          }
          const where = part.place === undefined ? '' : slug(row[part.place], 12);
          return { as: part.as, mode: 'split', net: minorOf(row[part.net], scale), tax: part.tax === undefined ? 0 : minorOf(row[part.tax], scale), rate: part.rate === undefined ? 0 : rateOf(row[part.rate]), place: where === '' ? null : where };
        }
        return { as: part.as, mode: part.as === 'cards' ? 'cards' : part.tax === 'inside' ? 'inside' : 'none', net: minorOf(row[part.amount!], scale), tax: 0, rate: 0, place: null };
      });

      const wentBack = money?.undone !== undefined && money.undone.when.in.some((one) => String(one) === text(row[money.undone!.when.column]) || (typeof row[money.undone!.when.column] === 'boolean' && Number(row[money.undone!.when.column]) === Number(one)));
      const movedRows: RefundFigures[] = [];
      const tied = new Map<string, (typeof paidOnline extends Map<string, infer V> ? V : never)['moved']>();
      const figures = mine.map((one): PaymentFigures => {
        const paymentKey = rowKeyOf(payments, one);
        const taken = paidOnline.get(paymentKey);
        const { day, at } = whenOf(payments, pay.at, one, clock);
        const line = moneyLine(one[pay.method], (pay.provider === null ? '' : text(one[pay.provider])) || taken?.attempt.provider, pay.online);
        if (pay.currency !== null && text(one[pay.currency]) !== '' && text(one[pay.currency]).toUpperCase() !== currency) trouble = 'currency';
        const gone = less.reduce((sum, column) => sum + minorOf(one[column], scale), 0);
        let told = 0;
        for (const move of taken?.moved ?? []) {
          if (move.currency.toUpperCase() !== currency) trouble = 'currency';
          const amount = minorOf(move.amount, scale);
          if (move.tied !== null) {
            tied.set(move.tied, [...(tied.get(move.tied) ?? []), move]);
            continue;
          }
          told += move.way === 'back' ? amount : -amount;
          movedRows.push({ key: move.ref, moved: true, payment: paymentKey, day: dayAt(move.at, clock), at: move.at, made: move.at, line, amount, done: true, counted: false, tax: null, only: null, weights: null, turns: move.way === 'returned' ? `back:${move.row.id}` : null });
        }
        return {
          key: paymentKey,
          day,
          at,
          line,
          amount: minorOf(one[pay.amount], scale, pay.minor),
          tip: money?.tips === undefined ? 0 : minorOf(one[money.tips], scale),
          less: gone,
          undated: Math.max(0, gone - Math.max(0, told)),
          minus: money?.minus !== undefined && money.minus.in.includes(text(one[money.minus.column])),
          undone: wentBack && money!.undone!.method.includes(text(one[pay.method])),
        };
      });

      const own = figures.filter((one) => !tryKeys.has(one.key));
      const trials = figures.filter((one) => tryKeys.has(one.key));
      // The app's own sum has them in it.
      const leftIn = word.paid?.refunds === 'left-in';
      let triedSum = trials.reduce((sum, one) => sum + (one.minus ? -one.amount : one.amount - (leftIn ? 0 : one.less)), 0);
      const lineOfPayment = new Map(figures.map((one) => [one.key, one.line]));
      const refundFigures: RefundFigures[] = [];
      for (const [refundKey, one] of refundRows) {
        const paymentKey = one[refunds!.payment] === null || one[refunds!.payment] === undefined ? null : String(one[refunds!.payment]);
        const of = refunds!.order === null || one[refunds!.order] === null ? (paymentKey === null ? undefined : paidOrder.get(paymentKey)) : String(one[refunds!.order]);
        if (of !== key) continue;
        const state = text(one[refunds!.state]);
        const moved = tied.get(refundKey) ?? [];
        const went = moved.find((move) => move.way === 'back');
        const done = refunds!.done === null || state !== 'done' ? null : whenOf(refunds!.table, refunds!.done, one, clock);
        const first = whenOf(refunds!.table, refunds!.at, one, clock);
        const asked = done !== null && done.day !== null ? done : first;
        const said = refunds!.via === null || one[refunds!.via.column] === null ? undefined : via.get(String(one[refunds!.via.column]));
        const came = paymentKey === null ? undefined : lineOfPayment.get(paymentKey);
        const way = refunds!.way === null || text(one[refunds!.way]) === '' ? undefined : text(one[refunds!.way]);
        const line = way === undefined || (pay.online.has(way) && came !== undefined) ? (came ?? 'online') : moneyLine(way, null, pay.online);
        const amount = minorOf(one[refunds!.amount], scale);
        if (paymentKey !== null && tryKeys.has(paymentKey)) {
          if (!leftIn && state !== 'not-sent') triedSum -= amount;
          continue;
        }
        refundFigures.push({
          key: refundKey,
          moved: false,
          payment: paymentKey,
          day: went === undefined ? asked.day : dayAt(went.at, clock),
          at: went?.at ?? asked.at,
          made: first.day === null ? (went?.at ?? asked.at) : first.at,
          line,
          amount,
          // One the service made stays made, also when it came back later: that is a movement of its own.
          done: went !== undefined || state === '' || state === 'done',
          counted: state !== 'not-sent',
          tax: word.refunds?.tax === undefined ? null : minorOf(one[word.refunds.tax], scale),
          only: word.refunds?.only ?? null,
          back: partsBack(refunds!.via === null ? one : said, scale) ?? null,
          backRow: said === undefined ? null : String(one[refunds!.via!.column]),
          weights: said === undefined || word.refunds?.parts === undefined ? null : Object.fromEntries(Object.entries(refunds!.via!.parts).map(([as, column]) => [as, minorOf(said[column], scale)])),
          turns: null,
        });
        for (const move of moved) {
          if (move.way === 'returned') movedRows.push({ key: move.ref, moved: true, payment: paymentKey, day: dayAt(move.at, clock), at: move.at, made: move.at, line, amount, done: true, counted: false, tax: null, only: null, weights: null, turns: refundKey });
        }
      }

      const total = minorOf(row[word.total], scale);
      const inTime = own.filter((one) => !one.minus).sort((a, b) => a.at - b.at);
      const owedAgain = word.refunds?.beforeSale === 'money';
      const full = filledBy({ payments: own, refunds: [...refundFigures, ...movedRows] }, total, owedAgain);
      const soldOn = word.sold.at === 'paid' ? null : whenOf(orders, word.sold.at, row, clock);
      const soldDay = soldOn?.day ?? null;
      const soldAt = soldOn === null ? full?.at : soldOn.day === null ? undefined : soldOn.at;
      const restWay = rest?.way.map((column) => text(row[column])).find((one) => one !== '');
      const restAmount = rest === undefined ? 0 : minorOf(row[rest.amount], scale);
      // Whoever tries things out goes on to the end: no state makes it a sale, only real money, money taken at the door, or somebody's word.
      const noMoney = is === 'sold' && trials.length > 0 && own.length === 0 && restAmount === 0;
      const saidReal = noMoney && real.has(`${word.id}~${key}`);
      const onlyTried = noMoney && !saidReal;
      out.push({
        key,
        dated: soldDay !== null,
        soldOnce: soldDay ?? (word.sold.at === 'paid' ? (full?.day ?? null) : null),
        tried: sample,
        trials: trials.map(({ key, day, amount }) => ({ key, day, amount })),
        onlyTried: onlyTried ? { day: soldDay ?? trials.map((one) => one.day).sort().at(-1) ?? null } : null,
        saidReal,
        currency,
        trouble,
        family: {
          order: {
            key,
            label: text(row[word.number]) || key,
            is: onlyTried ? 'none' : is,
            soldDay: soldDay ?? (full ?? inTime.at(-1))?.day ?? null,
            parts,
            total,
            tipNow: money?.tipNow === undefined || row[money.tipNow] === null ? null : minorOf(row[money.tipNow], scale) - trials.reduce((sum, one) => sum + one.tip, 0),
            paid: word.paid === undefined || row[word.paid.column] === null || row[word.paid.column] === undefined ? null : minorOf(row[word.paid.column], scale) - triedSum,
            triedIn: triedSum,
            paidLeftIn: leftIn,
            rest: rest === undefined || restAmount === 0 ? null : { amount: restAmount, line: moneyLine(restWay ?? 'cash', null, pay.online), day: whenOf(orders, rest.at, row, clock).day },
            cashOff: cashOffOf(currency),
            ...(owedAgain && soldAt !== undefined ? { owedAgainBefore: soldAt } : {}),
          },
          payments: own,
          refunds: [...refundFigures, ...movedRows],
        },
      });
    }
    return out;
  }

  /** The orders' own numbers. One that is gone is not in it. */
  async function labels(keys: readonly string[]): Promise<Map<string, string>> {
    return new Map((await among(orders, orderPk, pks(orders, keys), [word.number])).map((row) => [rowKeyOf(orders, row), text(row[word.number]) || rowKeyOf(orders, row)]));
  }

  /** Orders that may have had money or a sale left open on the evening before `start`. */
  async function openBefore(start: string, back: number): Promise<string[]> {
    const span = { from: shiftDay(start, -back), to: shiftDay(start, -1) };
    const cheap = [word.sold.when.column, word.sold.at, word.total, word.paid?.column];
    // A year of a busy shop is most of a million orders: they are gone through a few at a time, and read once.
    const sold = new Map<string, Row>();
    for (const row of word.sold.at === 'paid' ? [] : await byWeek(orders, word.sold.at, span, cheap)) {
      sold.set(rowKeyOf(orders, row), row);
      if (sold.size % CHUNK === 0) await breathe();
    }
    const others = new Set<string>();
    for (const row of await byWeek(payments, pay.at, span, [pay.link])) if (row[pay.link] !== null && row[pay.link] !== undefined && !sold.has(String(row[pay.link]))) others.add(String(row[pay.link]));
    const early = await among(orders, orderPk, pks(orders, [...others]), cheap);
    /** `inSpan`: it was found by its own day, which is before the start. */
    const settled = (row: Row, inSpan: boolean): boolean => {
      if (word.sold.at === 'paid' || word.paid === undefined || !word.sold.when.in.includes(text(row[word.sold.when.column]))) return false;
      if (word.rest !== undefined) return false;
      const day = inSpan ? null : whenOf(orders, word.sold.at, row, clock).day;
      return (inSpan || (day !== null && day < start)) && minorOf(row[word.paid.column], 6) === minorOf(row[word.total], 6);
    };
    // One paid in full may have been paid after the start: whoever counts it asks its payments.
    const late = new Set<string>();
    for (const row of await byWeek(payments, pay.at, { from: start, to: shiftDay(dayAt(Date.now(), clock), 1) }, [pay.link])) if (row[pay.link] !== null && row[pay.link] !== undefined) late.add(String(row[pay.link]));
    // And one that a payment was only tried on may look paid, and is not.
    for (const key of await attempts.triedOn(connectionId, orders.id, NOT_REAL)) late.add(key);
    const out = new Set<string>();
    let seen = 0;
    for (const [rows, inSpan] of [[early, false], [sold.values(), true]] as const) {
      for (const row of rows) {
        const key = rowKeyOf(orders, row);
        if (late.has(key) || !settled(row, inSpan)) out.add(key);
        if ((seen += 1) % CHUNK === 0) await breathe();
      }
    }
    return [...out];
  }

  /** The rates and places in use, and the ways of paying, since a day: what has to be matched. A rate of null: orders that say none, booked at the rate their line is matched with. */
  async function inUse(since: string): Promise<{ split: { as: string; rate: number | null; place: string | null }[]; ways: string[] }> {
    const bound = (table: ResolvedTable, column: string): unknown => {
      const resolved = table.columns.get(column);
      return resolved === undefined || resolved.logicalType === 'date' ? since : bindWriteValue(resolved, new Date(startOf(since, clock)).toISOString(), dialect);
    };
    const split = new Map<string, { as: string; rate: number | null; place: string | null }>();
    for (const part of word.parts) {
      if (part.net === undefined || part.rate === undefined || !orders.columns.has(part.rate)) continue;
      const columns = [part.rate, ...(part.place === undefined ? [] : [part.place])];
      let query = (db as Kysely<SourceDatabase>).selectFrom(orders.id).select(columns.map(ref) as never).distinct().where(ref(part.net) as never, '<>', 0 as never);
      if (word.sold.at !== 'paid') query = query.where(ref(word.sold.at) as never, '>=', bound(orders, word.sold.at) as never);
      for (const row of (await query.limit(400).execute()) as Row[]) {
        const where = part.place === undefined ? '' : slug(row[part.place], 12);
        const none = word.ownRate === true && text(row[part.rate]) === '';
        const one = { as: part.as, rate: none ? null : rateOf(row[part.rate]), place: none || where === '' ? null : where };
        split.set(JSON.stringify(one), one);
      }
    }
    const ways = new Set<string>();
    const columns = [pay.method, ...(pay.provider === null ? [] : [pay.provider])];
    for (const row of (await (db as Kysely<SourceDatabase>).selectFrom(payments.id).select(columns.map(ref) as never).distinct().where(ref(pay.link) as never, 'is not', null as never).where(ref(pay.at) as never, '>=', bound(payments, pay.at) as never).limit(400).execute()) as Row[]) {
      ways.add(moneyLine(row[pay.method], pay.provider === null ? null : row[pay.provider], pay.online));
    }
    // What was still due and paid as the order went out has its way on the order itself.
    if (word.rest !== undefined) {
      const { amount, at, way } = word.rest;
      for (const row of (await (db as Kysely<SourceDatabase>).selectFrom(orders.id).select(way.map(ref) as never).distinct().where(ref(amount) as never, '<>', 0 as never).where(ref(at) as never, '>=', bound(orders, at) as never).limit(400).execute()) as Row[]) {
        ways.add(moneyLine(way.map((column) => text(row[column])).find((one) => one !== '') ?? 'cash', null, pay.online));
      }
    }
    return { split: [...split.values()], ways: [...ways].sort() };
  }

  /** A second look at the payments and sales of one day, by the database itself: each row's key, its order and its sum. */
  async function counted(day: string): Promise<{ payments: CountedRow[]; sales: CountedRow[] | null }> {
    const span = { from: day, to: day };
    const paid = (await within(payments, pay.at, span, [pay.link, pay.amount])).filter((row) => row[pay.link] !== null && row[pay.link] !== undefined);
    const sold = word.sold.at === 'paid' ? null : (await within(orders, word.sold.at, span, [word.sold.when.column, word.total])).filter((row) => word.sold.when.in.includes(text(row[word.sold.when.column])));
    return {
      payments: paid.map((row) => ({ key: rowKeyOf(payments, row), order: String(row[pay.link]), sum: row[pay.amount] })),
      sales: sold === null ? null : sold.map((row) => ({ key: rowKeyOf(orders, row), order: rowKeyOf(orders, row), sum: row[word.total] })),
    };
  }

  /** The orders sold in a time, by their own day. */
  const soldIn = async (span: Span): Promise<string[]> => (word.sold.at === 'paid' ? [] : (await within(orders, word.sold.at, span, [word.sold.when.column])).filter((row) => word.sold.when.in.includes(text(row[word.sold.when.column]))).map((row) => rowKeyOf(orders, row)));

  /** What a table's rows said on the evening before a day, where the log of changes has it: of each column the first image from before a change since. */
  async function saidBefore(table: ResolvedTable, keys: readonly string[], start: string): Promise<Map<string, Record<string, unknown>>> {
    const out = new Map<string, Record<string, unknown>>();
    for (const one of keys.length === 0 ? [] : await auditRepo(meta).changesSince(connectionId, table.id, keys, startOf(start, clock))) {
      if (one.before !== null) out.set(one.entityId, { ...one.before, ...out.get(one.entityId) });
    }
    return out;
  }

  /**
   * Payments and refunds as their own rows say them, of a time or by their
   * keys: the order, the sum (only to be compared) and when. Which of them
   * were only a try, {@link families} knows.
   */
  async function asSaid(which: Span | ReadonlyMap<string, readonly string[]>): Promise<(Omit<OldRow, 'owner'> & { order: string })[]> {
    const find = (table: ResolvedTable, column: string, columns: readonly string[]): Promise<Row[]> => ('from' in which ? within(table, column, which, columns) : tables.byKeys(table, which.get(table.id) ?? [], columns));
    const said = (table: ResolvedTable, column: string, row: Row, order: unknown, sum: number): (Omit<OldRow, 'owner'> & { order: string })[] => {
      const at = table.columns.get(column)?.logicalType === 'date' ? null : asInstant(row[column]);
      const on = at === null ? calendarDay(row[column]) : null;
      const when = at !== null ? { at } : on !== null ? { on } : null;
      return when === null || order === null || order === undefined || sum === 0 ? [] : [{ table: table.id, key: rowKeyOf(table, row), order: String(order), sum, when }];
    };
    const minus = word.money?.minus;
    const out = (await find(payments, pay.at, [pay.link, pay.amount, pay.at, ...(minus === undefined ? [] : [minus.column])])).flatMap((row) =>
      said(payments, pay.at, row, row[pay.link], minorOf(row[pay.amount], 3, pay.minor) * (minus !== undefined && minus.in.includes(text(row[minus.column])) ? -1 : 1)),
    );
    if (refunds === null) return out;
    const { table, payment, order, amount, state, at, done } = refunds;
    const found = new Map<string, Row>();
    for (const column of done === null ? [at] : [at, done]) for (const row of await find(table, column, [payment, amount, state, at, ...(order === null ? [] : [order]), ...(done === null ? [] : [done])])) found.set(rowKeyOf(table, row), row);
    const rows = [...found.values()].filter((row) => ['', 'done'].includes(text(row[state])));
    const of = new Map((await among(payments, payments.primaryKey[0]!, pks(payments, [...new Set(keysOf(rows, payment))]), [pay.link])).map((row) => [rowKeyOf(payments, row), row[pay.link]]));
    for (const row of rows) {
      // Found by the day it was asked for, it may have gone in another month.
      const day = done !== null && whenOf(table, done, row, clock).day !== null ? done : at;
      const on = whenOf(table, day, row, clock).day;
      if ('from' in which && (on === null || on < which.from || on > which.to)) continue;
      out.push(...said(table, day, row, (order === null ? null : row[order]) ?? of.get(String(row[payment])), minorOf(row[amount], 3)));
    }
    return out;
  }

  /** The orders these payments are of now. */
  const claimed = async (paymentKeys: readonly string[]): Promise<string[]> => (paymentKeys.length === 0 ? [] : [...new Set(await linksOf(paymentKeys))]);

  return {
    /** Whether the payments' sum is kept in the smallest coin already. */
    minor: pay.minor,
    keyOf: tables.keyOf,
    byKeys: tables.byKeys,
    labels, counted, touched, undated, loose, givenBack, families, openBefore, inUse, saidBefore, claimed, soldIn, asSaid,
  };
}
export type Rows = ReturnType<typeof createRows>;

/** Where the smallest coin is a large one, half of it, in whole units of the currency. */
const COIN_HALVES: Readonly<Record<string, number>> = { CZK: 0.5, DKK: 0.25, HUF: 2, INR: 0.5, NOK: 0.5, SEK: 0.5 };
const cashOffOf = (currency: string): number => (COIN_HALVES[currency] === undefined ? CASH_OFF : COIN_HALVES[currency] * 10 ** currencyScale(currency));

/** The table a row of a send stands in. */
export function tableNameOf(entry: TakingsEntry, row: RowKind): string {
  if (row === 'moved') return MOVED_TABLE;
  if (row === 'order') return entry.orders.id;
  return row === 'payment' ? entry.payments.id : (entry.refunds?.table.id ?? MOVED_TABLE);
}

