// SPDX-License-Identifier: MIT
/**
 * An app's invoices as sources for the books, one by one: the invoice, each
 * payment of it, what was given back, its credit notes, and the whole of one
 * that was voided after it went.
 */
import { createHash } from 'node:crypto';

import type { AccountingParty } from '@adminium/add-on-contracts';
import { BUILTIN_LOCALE_IDS } from '@adminium/i18n';
import { currencyScale } from '@adminium/manifest';
import { booksRepo, outsideSendsRepo, paymentAttemptsRepo, refundsRepo, type BooksSeen, type MetaDb, type OutsideChannel, type OutsidePart, type OutsideSend, type PartFigures } from '@adminium/meta';
import type { Kysely } from 'kysely';

import { sampleKeyOf, sampleKeysOf } from '../../apps/sample-ledger.js';
import type { SourceDatabase } from '../../connections/manager.js';
import type { ResolvedTable } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { translatorFor } from '../../i18n/server-i18n.js';
import { calendarDay, pkOfRowKey, rowKeyOf } from '../../payments/payables.js';
import { isErasedAddress } from '../../privacy/erase-values.js';
import { erasedNameOf } from '../../privacy/sources.js';
import type { SourceRef } from '../../outside-sends/service.js';
import { movedBack, realMoney } from '../moved.js';
import { collectiveQuestion, rowRef, type AppDocument, type AppDocumentAnswer, type AppSides, type BooksAnswers, type BooksCheck, type BooksLine, type BooksProof, type BooksUndated, type BooksWhy, type NamedCustomer } from '../sources.js';
import { createBefore, type OldRows } from './before.js';
import { rateBp, share } from './figures.js';
import type { AppPlace, InvoicesEntry } from './places.js';
import { whyOfEntry } from './proof.js';
import { breathe, dayAt, minorOf, moneyLine, rateOf, shiftDay, type Clock, type OldRow, type Span } from './read.js';
import { againOf, isAgain, isEqual, lastOf, noLists, put, seenRow, type Unseen } from './seen.js';
import { ONLY_TRIED, rowName } from './standing.js';

/** One from before the start whose payments the owner books alone. */
export const OLD_INVOICE = 'old-invoice';
/** So many without a day are read at once and named, and so many looked through. */
const UNDATED_PAGE = 500;
const UNDATED_LOOKED = 10_000;
const sumIn = (figures: PartFigures): number => Object.values(figures).reduce<number>((sum, one) => sum + (typeof one === 'number' ? one : (one[0] ?? 0) + (one[1] ?? 0)), 0);
/** So long the words for a removed customer are kept, and so short a cut of them still counts. */
const NAMES_KEPT_MS = 60_000;
const ERASED_CUT = 8;
const NEAR_DAYS = 60;
const FAR_DAYS = 400;
const HOUR_MS = 3_600_000;

/** Seen to for one of these, a row goes like any other once something is there to go. */
const STAYS_FREE: ReadonlySet<string> = new Set(['changed', 'left-out', 'test-payment', 'before-start', 'not-as-then']);

/** `nth` 0: a payment that is itself written with a minus. */
type InvoiceSource = { of: 'invoice' | 'void' | 'payment' | 'credit'; key: string } | { of: 'refund'; key: string; nth: number };

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' || typeof value === 'bigint' ? String(value) : '');
const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true' || value === 't';
const hash = (one: string): string => createHash('sha256').update(one).digest('hex').slice(0, 8).toUpperCase();
/** One line of text without control characters, or none. */
// eslint-disable-next-line no-control-regex -- control characters are exactly what goes.
const plain = (value: unknown, most: number): string | null => text(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, most) || null;

export function invoiceSourceOf(ref: SourceRef): (InvoiceSource & { place: string }) | null {
  const [place, ...rest] = ref.source.split('~');
  if (place === undefined || rest.length === 0) return null;
  if (ref.kind === 'credit' && rest[0] === 'void' && rest.length > 1) return { place, of: 'void', key: rest.slice(1).join('~') };
  if (ref.kind === 'refund') {
    const nth = Number(rest.at(-1));
    return rest.length < 2 || !Number.isInteger(nth) ? null : { place, of: 'refund', key: rest.slice(0, -1).join('~'), nth };
  }
  return ref.kind === 'invoice' || ref.kind === 'payment' || ref.kind === 'credit' ? { place, of: ref.kind, key: rest.join('~') } : null;
}

export function createInvoices(deps: { meta: MetaDb; now: () => number }) {
  const { meta, now } = deps;
  const repo = outsideSendsRepo(meta);
  const store = booksRepo(meta);
  const early = createBefore(meta);
  /** When the invoices from before the start were last looked through, by channel, app and start. */
  const looked = new Map<string, number>();

  const startOfRule = async (channel: OutsideChannel): Promise<string> => {
    const since = (await store.rules(channel.id)).find((one) => one.rule === 'invoices')?.sinceDay ?? channel.startDay;
    return since > channel.startDay ? since : channel.startDay;
  };

  const ref = (place: AppPlace, column: string) => (place.db as Kysely<Record<string, Record<string, unknown>>>).dynamic.ref(column);
  const from = (place: AppPlace, table: ResolvedTable) => (place.db as Kysely<SourceDatabase>).selectFrom(table.id).selectAll();
  async function among(place: AppPlace, table: ResolvedTable, column: string, keys: readonly unknown[]): Promise<Row[]> {
    const out: Row[] = [];
    for (let at = 0; at < keys.length; at += 200) out.push(...((await from(place, table).where(ref(place, column) as never, 'in', keys.slice(at, at + 200) as never).execute()) as Row[]));
    return out;
  }
  async function byKey(place: AppPlace, table: ResolvedTable, key: string): Promise<Row | null> {
    const pk = pkOfRowKey(table, key);
    if (pk === null) return null;
    let query = from(place, table);
    for (const [column, value] of Object.entries(pk)) query = query.where(ref(place, column) as never, '=', value as never);
    return ((await query.executeTakeFirst()) as Row | undefined) ?? null;
  }
  /** Rows by a day of theirs, both ends in it. */
  const within = async (place: AppPlace, table: ResolvedTable, column: string, span: { from: string; to: string }): Promise<Row[]> =>
    (await from(place, table).where(ref(place, column) as never, '>=', span.from as never).where(ref(place, column) as never, '<', shiftDay(span.to, 1) as never).execute()) as Row[];

  /** Rows with no day at all, the newest first: no span finds them. */
  async function* undatedOf(place: AppPlace, table: ResolvedTable, column: string, only?: { column: string; in: readonly string[] }): AsyncGenerator<Row[]> {
    const [pk, ...others] = table.primaryKey;
    let last: unknown = null;
    for (;;) {
      let query = from(place, table).where(ref(place, column) as never, 'is', null as never);
      if (only !== undefined) query = query.where(ref(place, only.column) as never, 'in', [...only.in] as never);
      if (last !== null) query = query.where(ref(place, pk!) as never, '<', last as never);
      const rows = (await query.orderBy(ref(place, pk!) as never, 'desc').limit(UNDATED_PAGE).execute()) as Row[];
      if (rows.length > 0) yield rows;
      if (rows.length < UNDATED_PAGE || others.length > 0) return;
      last = rows.at(-1)![pk!];
      await breathe();
    }
  }
  const currencyOf = (place: AppPlace, entry: InvoicesEntry, doc: Row): string => text(doc[entry.word.document.currency]).toUpperCase() || (place.currency ?? '');

  /** Lines of the proof that somebody has seen to, by row. */
  async function marksOf(channel: OutsideChannel, place: AppPlace) {
    const byRow = new Map<string, BooksSeen[]>();
    for (const mark of await store.seen(channel.id, place.place)) byRow.set(rowName(mark.tableName, mark.rowKey), [...(byRow.get(rowName(mark.tableName, mark.rowKey)) ?? []), mark]);
    // What was said last stands last, also of two that were said in the same moment.
    for (const marks of byRow.values()) marks.sort((a, b) => a.nth - b.nth);
    const of = (table: ResolvedTable | string, key: string): readonly BooksSeen[] => byRow.get(rowName(typeof table === 'string' ? table : table.id, key)) ?? [];
    return {
      of,
      /** Somebody saw to a row that had not gone: it does not go by itself any more, or it might be there twice. */
      kept: (table: ResolvedTable, key: string): BooksSeen | undefined => of(table, key).findLast((mark) => !STAYS_FREE.has(mark.why) && !isAgain(mark)),
      /** The same for what follows from an invoice that went: taken back by hand. */
      changed: (table: ResolvedTable, key: string): BooksSeen | undefined => {
        const last = of(table, key).findLast((mark) => mark.why === 'changed' || isAgain(mark));
        return last?.why === 'changed' ? last : undefined;
      },
    };
  }

  const clockOf = (place: AppPlace): Clock => ({ timezone: place.timezone, ends: 0 });
  const stands = (entry: InvoicesEntry, doc: Row): 'sent' | 'void' | 'none' => {
    const { when, void: voided } = entry.word.document;
    if (when.in.includes(text(doc[when.column]))) return 'sent';
    return voided?.in.includes(text(doc[voided.column])) === true ? 'void' : 'none';
  };
  async function tried(place: AppPlace, table: ResolvedTable, row: Row): Promise<boolean> {
    const samples = await sampleKeysOf(meta, place.db as never, place.connectionId, table);
    const key = samples.size === 0 ? null : sampleKeyOf(table, row);
    return key !== null && samples.has(key);
  }
  /** What was taken online for a payment row, and what moved back of it. */
  async function online(place: AppPlace, entry: InvoicesEntry, table: ResolvedTable, row: Row, docKey: string) {
    const key = `row:${table.id}:${rowKeyOf(table, row)}`;
    const attempt = (await paymentAttemptsRepo(meta).forPayable({ kind: 'profile', connectionId: place.connectionId, tableName: entry.document.id, rowKey: docKey }, 50)).find((one) => one.recordedKey === key) ?? null;
    return attempt === null ? null : { attempt, moved: movedBack(attempt, await refundsRepo(meta).forAttempts([attempt.id])) };
  }

  const paidParts = (entry: InvoicesEntry) => {
    const said = entry.word.payments;
    const part = said === undefined ? undefined : entry.parts.get(said.part);
    return said === undefined || part === undefined ? null : { said, ...part };
  };
  const creditParts = (entry: InvoicesEntry) => {
    const said = entry.word.credits;
    const part = said === undefined ? undefined : entry.parts.get(said.part);
    return said === undefined || part === undefined ? null : { said, ...part };
  };

  async function* collect(channel: OutsideChannel, place: AppPlace, fresh: (kind: string, sources: readonly string[]) => Promise<string[]>, corrections: boolean): AsyncGenerator<SourceRef> {
    const entry = place.invoices;
    if (entry === null) return;
    const start = await startOfRule(channel);
    const today = dayAt(now(), clockOf(place));
    if (today < start) return;
    const { document } = entry;
    const { day } = entry.word.document;
    const marks = await marksOf(channel, place);
    const free = (table: ResolvedTable) => (row: Row): boolean => marks.kept(table, rowKeyOf(table, row)) === undefined;
    const name = (key: string): string => `${place.place}~${key}`;
    const real = async (table: ResolvedTable, rows: readonly Row[]): Promise<Row[]> => {
      const samples = await sampleKeysOf(meta, place.db as never, place.connectionId, table);
      return samples.size === 0 ? [...rows] : rows.filter((row) => !samples.has(sampleKeyOf(table, row) ?? ''));
    };
    const latest = (days: number): string => (shiftDay(today, -days) < start ? start : shiftDay(today, -days));
    // One dated ahead is an invoice all the same: its day is what stands on it.
    const ahead = shiftDay(today, FAR_DAYS);

    // Those from before the start that were still open: the books have them, and a payment will need them.
    const paid = paidParts(entry);
    const credits = creditParts(entry);
    const at = `${channel.id} ${place.place} ${start}`;
    const whole = now() - (looked.get(at) ?? 0) >= HOUR_MS;
    if (whole) {
      yield* early.collect({ name: `${place.place}~invoices` }, start, today, fresh);
      const old = (await real(document, await within(place, document, day, { from: shiftDay(start, -FAR_DAYS), to: shiftDay(start, -1) }))).filter((row) => stands(entry, row) === 'sent' && free(document)(row));
      const missing = new Set(await fresh('invoice', old.map((row) => name(rowKeyOf(document, row)))));
      const left = old.filter((row) => missing.has(name(rowKeyOf(document, row))));
      const payments = paid === null ? [] : await among(place, paid.table, paid.link, left.map((row) => row[document.primaryKey[0]!]));
      for (const row of left) {
        const scale = currencyScale(text(row[entry.word.document.currency]));
        const before = payments.filter((one) => String(one[paid!.link]) === rowKeyOf(document, row) && !(paid!.said.unless !== undefined && yes(one[paid!.said.unless])) && (calendarDay(one[paid!.said.day]) ?? start) < start);
        const came = before.reduce((sum, one) => sum + minorOf(one[paid!.said.amount], scale) - (paid!.said.less ?? []).reduce((less, column) => less + minorOf(one[column], scale), 0), 0);
        if (came < minorOf(row[entry.word.document.total], scale)) yield { kind: 'invoice', source: name(rowKeyOf(document, row)) };
      }
    }

    const span = { from: latest(whole ? FAR_DAYS : NEAR_DAYS), to: ahead };
    const docs = await real(document, await within(place, document, day, span));
    /** Those nobody has written down. One that was given up before it went, and is there again, is a new one. */
    const unknown = async (kind: string, sources: readonly string[]): Promise<string[]> => {
      for (let i = 0; i < sources.length; i += 200) await repo.forgetWritten(channel.id, 'gone', sources.slice(i, i + 200));
      return fresh(kind, sources);
    };
    const sources = docs.filter((row) => stands(entry, row) === 'sent' && free(document)(row)).map((row) => name(rowKeyOf(document, row)));
    for (const source of await unknown('invoice', sources)) yield { kind: 'invoice', source };
    await breathe();

    // Whatever hangs on an invoice comes after it. One whose invoice is not in the books yet waits for it.
    const wants = async (rows: readonly Row[], link: string): Promise<{ row: Row; doc: Row }[]> => {
      const found = new Map((await among(place, document, document.primaryKey[0]!, [...new Set(rows.map((row) => row[link]).filter((one) => one !== null && one !== undefined))])).map((row) => [rowKeyOf(document, row), row]));
      return rows.flatMap((row) => {
        const doc = found.get(String(row[link]));
        return doc === undefined || stands(entry, doc) === 'none' ? [] : [{ row, doc }];
      });
    };
    const bases = async (some: readonly { doc: Row }[]): Promise<string[]> => fresh('invoice', some.filter((one) => stands(entry, one.doc) === 'sent' && free(document)(one.doc)).map((one) => name(rowKeyOf(document, one.doc))));
    if (paid !== null) {
      const rows = await real(paid.table, await within(place, paid.table, paid.said.day, span));
      const mine = await wants(rows.filter((row) => free(paid.table)(row) && (paid.said.unless === undefined || !yes(row[paid.said.unless]))), paid.link);
      for (const source of await bases(mine)) yield { kind: 'invoice', source };
      const signed = mine.map(({ row, doc }) => ({ source: name(rowKeyOf(paid.table, row)), key: rowKeyOf(paid.table, row), amount: minorOf(row[paid.said.amount], currencyScale(text(doc[entry.word.document.currency]))) }));
      for (const source of await unknown('payment', signed.filter((one) => one.amount >= 0).map((one) => one.source))) yield { kind: 'payment', source };
      // One written with a minus is money given back. One that went with another sign is shown as changed instead.
      const back = signed.filter((one) => one.amount < 0);
      const went = new Set((back.length === 0 ? [] : await repo.booked(channel.id, place.connectionId, paid.table.id, back.map((one) => one.key))).filter((part) => part.aspect === 'payment' && part.code !== 'gone').map((part) => part.rowKey));
      for (const source of await unknown('refund', back.filter((one) => !went.has(one.key)).map((one) => `${one.source}~0`))) yield { kind: 'refund', source };
      for (const { row, doc } of mine) {
        const scale = currencyScale(text(doc[entry.word.document.currency]));
        const less = (paid.said.less ?? []).reduce((sum, column) => sum + minorOf(row[column], scale), 0);
        if (less <= 0) continue;
        const key = rowKeyOf(paid.table, row);
        const booked = (await repo.booked(channel.id, place.connectionId, paid.table.id, [key])).filter((part) => part.aspect.startsWith('back'));
        const told = booked.filter((part) => !(part.state === 'left-out' && part.code === 'gone')).reduce((sum, part) => sum + Number(part.figures?.['back'] ?? 0), 0);
        // One that waits takes in what came since.
        if (less > told && booked.every((part) => ['approved', 'looking', 'putting', 'unsure', 'sent', 'left-out'].includes(part.state))) yield { kind: 'refund', source: `${name(key)}~${String(booked.length + 1)}` };
      }
    }
    if (credits !== null) {
      const mine = await wants((await real(credits.table, await within(place, credits.table, credits.said.day, span))).filter(free(credits.table)), credits.link);
      for (const source of await bases(mine)) yield { kind: 'invoice', source };
      for (const source of await unknown('credit', mine.map(({ row }) => name(rowKeyOf(credits.table, row))))) yield { kind: 'credit', source };
    }
    if (corrections) {
      const gone = docs.filter((row) => stands(entry, row) === 'void').map((row) => rowKeyOf(document, row)).filter((key) => marks.changed(document, key) === undefined);
      for (const source of await unknown('credit', gone.map((key) => name(`void~${key}`)))) {
        const base = await repo.bySource(channel.id, 'invoice', name(source.slice(name('void~').length)));
        if (base?.state === 'sent') yield { kind: 'credit', source };
      }
    }
    if (whole) looked.set(at, now());
  }

  interface Said {
    number: string;
    currency: string;
    decimals: number;
    day: string;
    due: string | null;
    net: number;
    tax: number;
    total: number;
    lines: { line: string; text: string; net: number; tax: number }[];
    /** The check that does not hold. */
    wrong: BooksCheck | null;
  }
  /** The line of a sale without tax. A rate of 0 % that the law names (`solar-zero-rate`) is a rate and no exemption: a sale at 0 %. */
  const without = (note: string): string => (/reverse/i.test(note) ? 'reverse-charge' : /zero-rate/i.test(note) ? 'sales.0' : 'exempt');
  const words = (line: string): string => (line.startsWith('sales.') ? `sales ${String(Number(line.slice(6)) / 100)}%` : line.replace('-', ' '));

  async function read(place: AppPlace, entry: InvoicesEntry, doc: Row): Promise<Said | null> {
    const said = entry.word.document;
    const currency = currencyOf(place, entry, doc);
    const day = calendarDay(doc[said.day]);
    if (!/^[A-Z]{3}$/.test(currency) || day === null) return null;
    const scale = currencyScale(currency);
    const [net, tax, total] = [minorOf(doc[said.net], scale), minorOf(doc[said.tax], scale), minorOf(doc[said.total], scale)];
    const note = said.note === undefined ? '' : text(doc[said.note]);
    const lines = new Map<string, [number, number]>();
    const add = (line: string, n: number, t: number): void => {
      const [a, b] = lines.get(line) ?? [0, 0];
      lines.set(line, [a + n, b + t]);
    };
    const part = said.lines === undefined ? undefined : entry.parts.get(said.lines.part);
    let wrong: BooksCheck | null = null;
    if (said.lines !== undefined && part !== undefined) {
      const { net: n, tax: t, rate, exempt } = said.lines;
      const rows = await among(place, part.table, part.link, [doc[entry.document.primaryKey[0]!]]);
      for (const row of rows) {
        const reason = exempt === undefined ? '' : text(row[exempt]);
        const taxed = minorOf(row[t], scale);
        const at = rateOf(row[rate]);
        add(taxed === 0 && at === 0 && (note !== '' || reason !== '') ? without(note === '' ? reason : note) : `sales.${String(rateBp(at))}`, minorOf(row[n], scale), taxed);
      }
      // Tax worked out on the whole and tax worked out line by line may differ by a coin a line, never by more.
      const [byNet, byTax] = [...lines.values()].reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
      const most = [...lines].filter(([line]) => line.startsWith('sales.')).sort(([, a], [, b]) => b[1] - a[1])[0];
      if (byTax !== tax && most !== undefined && Math.abs(tax - byTax) <= rows.length) add(most[0], 0, tax - byTax);
      else if (byTax !== tax) wrong = 'invoice-lines';
      if (byNet !== net && Math.abs(net - byNet) <= rows.length) add('rounding', net - byNet, 0);
      else if (byNet !== net) wrong = 'invoice-lines';
    } else {
      const at = said.rate === undefined ? 0 : rateOf(doc[said.rate]);
      add(tax === 0 && at === 0 && note !== '' ? without(note) : `sales.${String(rateBp(at))}`, net, tax);
    }
    if (net + tax !== total) wrong = 'invoice-total';
    const name = (line: string): string => (line === 'rounding' ? line : `${place.appKey}:${line}`);
    return {
      number: text(doc[said.number]),
      currency,
      decimals: scale,
      day,
      due: said.due === undefined ? null : calendarDay(doc[said.due]),
      net,
      tax,
      total,
      lines: [...lines].filter(([, [n, t]]) => n !== 0 || t !== 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([line, [n, t]]) => ({ line: name(line), text: `${place.appName}: ${words(line)}`, net: n, tax: t })),
      wrong,
    };
  }

  /** What the name of a removed customer may read, in every language: the install's may be another one by now. */
  let erased: { until: number; names: Promise<readonly string[]> } | null = null;
  const erasedNames = (): Promise<readonly string[]> => {
    if (erased === null || now() >= erased.until || now() < erased.until - NAMES_KEPT_MS) {
      const names = Promise.all(BUILTIN_LOCALE_IDS.map((locale) => erasedNameOf(meta, locale)));
      const mine = { until: now() + NAMES_KEPT_MS, names };
      erased = mine;
      names.catch(() => {
        if (erased === mine) erased = null;
      });
    }
    return erased.names;
  };
  /** Whether a name is only what an erasure left: "Erased person", cut to its column or put together of two, or a value of its own. */
  const isErased = async (name: string): Promise<boolean> =>
    /^erased-[0-9a-f]{12}$/.test(name) || (await erasedNames()).some((one) => name.replaceAll(one, '').trim() === '' || (name.length >= ERASED_CUT && one.startsWith(name)));

  /** Who it is for, by the columns the app names for its invoices. `removed`: nobody any more, their details were erased. */
  async function partyOf(place: AppPlace, entry: InvoicesEntry, doc: Row): Promise<AccountingParty | 'removed' | null> {
    if (entry.party === null) return null;
    const rows = new Map<string, Row | null>();
    const value = async (key: string): Promise<string> => {
      const at = entry.party![key];
      if (at === undefined) return '';
      if (at.via === null) return text(doc[at.column]);
      if (!rows.has(at.via)) rows.set(at.via, doc[at.via] === null || doc[at.via] === undefined ? null : await byKey(place, at.table, String(doc[at.via])));
      return text(rows.get(at.via)?.[at.column]);
    };
    const name = plain((await value('customerName')) || (await value('customerContact')), 256);
    if (name === null) return null;
    if (await isErased(name)) return 'removed';
    const email = await value('customerEmail');
    const country = (await value('customerCountry')).toUpperCase();
    return {
      name,
      email: email.length >= 3 && email.length <= 320 && !isErasedAddress(email) ? email : null,
      taxNumber: plain(await value('customerTaxNumber'), 64),
      address: (await value('customerLines')).split(/\r?\n/).flatMap((line) => plain(line, 256) ?? []).slice(0, 6),
      country: /^[A-Z]{2}$/.test(country) ? country : null,
    };
  }

  const GONE: AppDocumentAnswer = { ok: false, why: 'gone' };

  /**
   * Who a document is made out to. Where nobody is left to name, it waits for
   * a person: every removed customer would share one contact otherwise. They
   * may say that this one goes to the collective contact.
   */
  async function namedFor(channel: OutsideChannel, id: string | null, found: AccountingParty | 'removed' | null, credit: boolean): Promise<{ party: AccountingParty | null; check: BooksCheck | null }> {
    if (found !== null && found !== 'removed') return { party: found, check: null };
    const said = id !== null && (await store.answers(channel.id)).some((one) => one.question === collectiveQuestion(id) && one.answer !== null);
    if (!said) return { party: null, check: found === null ? 'party' : credit ? 'credit-customer-removed' : 'customer-removed' };
    const { t } = await translatorFor(meta, null);
    return { party: { name: t('addOns:books.collectiveContact', { defaultValue: 'Various customers' }), email: null, taxNumber: null, address: [], country: null }, check: null };
  }

  async function document(channel: OutsideChannel, place: AppPlace, what: InvoiceSource & { asDay: string | null; id: string | null }, answers: BooksAnswers): Promise<AppDocumentAnswer> {
    const entry = place.invoices;
    if (entry === null) return GONE;
    const start = await startOfRule(channel);
    const mine = answers.get('old-invoices') === 'mine';
    const send = what.id === null ? null : await repo.send(what.id);
    const today = dayAt(now(), clockOf(place));
    const part = (table: ResolvedTable, key: string, aspect: string, figures: PartFigures): OutsidePart => ({ connectionId: place.connectionId, tableName: table.id, rowKey: key, aspect, figures });
    const base = (key: string): SourceRef => ({ kind: 'invoice', source: `${place.place}~${key}` });

    if (what.of === 'invoice' || what.of === 'void') {
      const doc = await byKey(place, entry.document, what.key);
      if (doc === null || (await tried(place, entry.document, doc))) return GONE;
      const said = await read(place, entry, doc);
      if (said === null || stands(entry, doc) !== (what.of === 'invoice' ? 'sent' : 'void')) return GONE;
      const { wrong, ...figures } = said;
      const label = { connectionId: place.connectionId, tableName: entry.document.id, rowKey: what.key, label: said.number };
      const whose = await namedFor(channel, what.id, await partyOf(place, entry, doc), what.of === 'void');
      const { party } = whose;
      if (what.of === 'void') {
        // What its credit notes left of it: the books must come to nothing in all.
        const left = await uncredited(place, entry, doc, said, null);
        if (left.total === 0) return GONE;
        const made: AppDocument = { ...figures, ...left, due: null, number: `${channel.mark}-${hash(`void~${place.place}~${what.key}`)}`, day: what.asDay ?? send?.day ?? today, party, money: [], parts: [part(entry.document, what.key, 'void', { net: left.net, tax: left.tax })], needs: base(what.key) };
        return whose.check === null ? { ok: true, document: made } : { ok: false, why: 'failed', check: whose.check, rows: [label], document: made };
      }
      const old = said.day < start;
      const made: AppDocument = { ...figures, day: what.asDay ?? said.day, party, money: [], parts: [part(entry.document, what.key, 'invoice', { net: said.net, tax: said.tax })], ...(old && mine ? { never: OLD_INVOICE } : old ? { lookOnly: true } : {}) };
      const check = wrong ?? (old ? null : whose.check);
      return check === null ? { ok: true, document: made } : { ok: false, why: 'failed', check, rows: [label], document: made };
    }

    const at = what.of === 'credit' ? creditParts(entry) : paidParts(entry);
    const row = at === null ? null : await byKey(place, at.table, what.key);
    const doc = row === null || at === null || row[at.link] === null || row[at.link] === undefined ? null : await byKey(place, entry.document, String(row[at.link]));
    if (at === null || row === null || doc === null || stands(entry, doc) === 'none' || (await tried(place, at.table, row)) || (await tried(place, entry.document, doc))) return GONE;
    const docKey = rowKeyOf(entry.document, doc);
    const said = await read(place, entry, doc);
    if (said === null) return GONE;
    const theirs = said.day < start && mine ? { never: OLD_INVOICE } : {};
    const found = await partyOf(place, entry, doc);
    // Money goes to the invoice that is there: it names nobody of its own.
    const head = { due: null, currency: said.currency, decimals: said.decimals, party: found === 'removed' ? null : found };
    const nth = what.of === 'refund' ? what.nth : 1;
    const word = `${channel.mark}-${hash(`${what.of}~${place.place}~${what.key}${what.of === 'refund' ? `~${String(nth)}` : ''}`)}`;

    if (what.of === 'credit') {
      const { said: columns } = creditParts(entry)!;
      const day = calendarDay(row[columns.day]);
      const left = await uncredited(place, entry, doc, said, what.key);
      if (day === null || left.total === 0 || day < start) return GONE;
      const whose = await namedFor(channel, what.id, found, true);
      const made: AppDocument = { ...head, party: whose.party, ...left, number: text(row[columns.number]) || word, day: what.asDay ?? day, money: [], parts: [part(at.table, what.key, 'credit', { net: left.net, tax: left.tax })], needs: base(docKey), ...theirs };
      if (whose.check === null || made.never !== undefined) return { ok: true, document: made };
      return { ok: false, why: 'failed', check: whose.check, rows: [{ connectionId: place.connectionId, tableName: at.table.id, rowKey: what.key, label: made.number }], document: made };
    }

    const { said: columns } = paidParts(entry)!;
    if (columns.unless !== undefined && yes(row[columns.unless])) return GONE;
    const taken = await online(place, entry, at.table, row, docKey);
    const tested = taken !== null && !realMoney(taken.attempt);
    if (tested && what.of !== 'payment') return GONE;
    const line = moneyLine(row[columns.method], (columns.provider === undefined ? '' : text(row[columns.provider])) || taken?.attempt.provider, new Set(['online']));
    const make = (amount: number, day: string, aspect: string, figures: PartFigures, needs: SourceRef): AppDocumentAnswer => ({
      ok: true,
      document: { ...head, number: word, day: what.asDay ?? day, lines: [], money: [{ line, amount }], net: amount, tax: 0, total: amount, parts: [part(at.table, what.key, aspect, figures)], needs, ...theirs, ...(tested ? { never: ONLY_TRIED } : {}) },
    });
    const day = calendarDay(row[columns.day]);
    if (what.of === 'payment') {
      const amount = minorOf(row[columns.amount], said.decimals);
      return day === null || amount <= 0 || day < start ? GONE : make(amount, day, 'payment', { paid: amount }, base(docKey));
    }
    if (nth === 0) {
      const amount = -minorOf(row[columns.amount], said.decimals);
      return day === null || amount <= 0 || day < start ? GONE : make(amount, day, 'payment', { paid: -amount }, base(docKey));
    }
    const less = (columns.less ?? []).reduce((sum, column) => sum + minorOf(row[column], said.decimals), 0);
    const before = (await repo.booked(channel.id, place.connectionId, at.table.id, [what.key])).filter((one) => one.aspect.startsWith('back') && one.sendId !== what.id && !(one.state === 'left-out' && one.code === 'gone'));
    const amount = less - before.reduce((sum, one) => sum + Number(one.figures?.['back'] ?? 0), 0);
    if (amount <= 0) return GONE;
    const moved = taken?.moved.filter((one) => one.way === 'back').map((one) => dayAt(one.at, clockOf(place))).sort().at(-1);
    const seen = send?.day ?? moved ?? today;
    if (seen < start) return GONE;
    return make(amount, seen, nth === 1 ? 'back' : `back.${String(nth)}`, { back: amount }, day !== null && day < start ? base(docKey) : { kind: 'payment', source: `${place.place}~${what.key}` });
  }

  /**
   * A credit note split as its invoice is, the last one taking all that is
   * left; or, for no note, what every note left of the invoice.
   */
  async function uncredited(place: AppPlace, entry: InvoicesEntry, doc: Row, said: Said, key: string | null): Promise<Pick<Said, 'lines' | 'net' | 'tax' | 'total'>> {
    const credits = creditParts(entry);
    const rows = credits === null ? [] : await among(place, credits.table, credits.link, [doc[entry.document.primaryKey[0]!]]);
    const inTime = rows
      .map((row) => ({ key: rowKeyOf(credits!.table, row), day: calendarDay(row[credits!.said.day]) ?? '', amount: minorOf(row[credits!.said.amount], said.decimals) }))
      .sort((a, b) => (a.day === b.day ? a.key.localeCompare(b.key, 'en', { numeric: true }) : a.day < b.day ? -1 : 1));
    let before = 0;
    let upTo = said.total;
    if (key !== null) {
      for (const one of inTime) {
        upTo = before + one.amount;
        if (one.key === key) break;
        before = upTo;
      }
    } else before = inTime.reduce((sum, one) => sum + one.amount, 0);
    const slice = (of: { net: number; tax: number }, to: number): [number, number] => {
      const gross = share(of.net + of.tax, to, said.total);
      const tax = share(of.tax, to, said.total);
      return [gross - tax, tax];
    };
    const lines = said.lines.map((one) => {
      const [a, b] = [slice(one, upTo), slice(one, before)];
      return { ...one, net: a[0] - b[0], tax: a[1] - b[1] };
    });
    // Rounding each line by itself may leave a coin: the largest line takes it.
    const off = upTo - before - lines.reduce((sum, one) => sum + one.net + one.tax, 0);
    const largest = [...lines].sort((a, b) => Math.abs(b.net) - Math.abs(a.net))[0];
    if (largest !== undefined) largest.net += off;
    const kept = lines.filter((one) => one.net !== 0 || one.tax !== 0);
    const [net, tax] = [kept.reduce((sum, one) => sum + one.net, 0), kept.reduce((sum, one) => sum + one.tax, 0)];
    return { lines: kept, net, tax, total: net + tax };
  }

  /** Whether an invoice or a payment that went says something else now, and nothing books the difference. */
  async function changed(channel: OutsideChannel, place: AppPlace, send: OutsideSend, what: InvoiceSource): Promise<boolean> {
    const entry = place.invoices;
    if (entry === null) return false;
    const [part] = await repo.partsOf(send.id);
    const booked = Number(part?.figures?.['net'] ?? 0) + Number(part?.figures?.['tax'] ?? 0);
    /** It went with a day since the start, and carries one from before it now: the books are not to have it. */
    const before = async (row: Row, column: string): Promise<boolean> => {
      const day = calendarDay(row[column]);
      if (day === null || day >= send.day) return false;
      const start = await startOfRule(channel);
      return day < start && send.day >= start;
    };
    if (what.of === 'void') {
      // Brought back after its credit went: the books have nothing of it, and a number goes only once.
      const doc = await byKey(place, entry.document, what.key);
      const said = doc === null ? null : await read(place, entry, doc);
      return doc !== null && said !== null && (stands(entry, doc) === 'sent' || (stands(entry, doc) === 'void' && (await uncredited(place, entry, doc, said, null)).total !== booked));
    }
    if (what.of === 'credit') {
      const credits = creditParts(entry);
      const row = credits === null ? null : await byKey(place, credits.table, what.key);
      const doc = row === null || row[credits!.link] === null ? null : await byKey(place, entry.document, String(row[credits!.link]));
      const said = doc === null ? null : await read(place, entry, doc);
      return doc === null || said === null || stands(entry, doc) === 'none' || (await before(row!, credits!.said.day)) || (await uncredited(place, entry, doc, said, what.key)).total !== booked;
    }
    if (what.of === 'invoice') {
      const doc = await byKey(place, entry.document, what.key);
      const said = doc === null ? null : await read(place, entry, doc);
      if (doc === null || said === null) return true;
      if (stands(entry, doc) === 'void') return !(await store.rules(channel.id)).some((one) => one.rule === 'corrections' && one.gear !== 'off');
      return stands(entry, doc) === 'none' || said.currency !== send.currency || said.net !== Number(part?.figures?.['net'] ?? said.net) || said.tax !== Number(part?.figures?.['tax'] ?? said.tax);
    }
    const paid = paidParts(entry);
    const row = paid === null ? null : await byKey(place, paid.table, what.key);
    if (paid === null || row === null) return true;
    const doc = await byKey(place, entry.document, String(row[paid.link]));
    const scale = currencyScale(text(doc?.[entry.word.document.currency]) || place.currency);
    if (what.of === 'payment' || (what.of === 'refund' && what.nth === 0)) return (paid.said.unless !== undefined && yes(row[paid.said.unless])) || minorOf(row[paid.said.amount], scale) !== Number(part?.figures?.['paid'] ?? 0) || (await before(row, paid.said.day));
    const less = (paid.said.less ?? []).reduce((sum, column) => sum + minorOf(row[column], scale), 0);
    const told = (await repo.booked(channel.id, place.connectionId, paid.table.id, [what.key])).filter((one) => one.aspect.startsWith('back') && !(one.state === 'left-out' && one.code === 'gone')).reduce((sum, one) => sum + Number(one.figures?.['back'] ?? 0), 0);
    return less < told;
  }

  /** A line about a row that is in no entry, and cannot be. */
  const bare = (place: AppPlace, entry: InvoicesEntry, table: ResolvedTable, row: Row, doc: Row | null, kind: string, amount: string, why: BooksWhy, day: string | null): Unseen | null => {
    const currency = doc === null ? (place.currency ?? '') : currencyOf(place, entry, doc);
    const sum = minorOf(row[amount], currencyScale(currency));
    const key = rowKeyOf(table, row);
    return sum === 0 ? null : { connectionId: place.connectionId, tableName: table.id, rowKey: key, label: doc === null ? key : text(doc[entry.word.document.number]), currency, figures: { [kind]: sum }, why, entry: null, day };
  };
  /** The payments and credit notes there are, as one list: where they stand, and what they say. */
  const hanging = (entry: InvoicesEntry) => {
    const [paid, credits] = [paidParts(entry), creditParts(entry)];
    return [
      ...(paid === null ? [] : [{ kind: 'payment' as const, table: paid.table, link: paid.link, day: paid.said.day, amount: paid.said.amount, counts: (row: Row): boolean => paid.said.unless === undefined || !yes(row[paid.said.unless]) }]),
      ...(credits === null ? [] : [{ kind: 'credit' as const, table: credits.table, link: credits.link, day: credits.said.day, amount: credits.said.amount, counts: (): boolean => true }]),
    ];
  };
  const docsOf = async (place: AppPlace, entry: InvoicesEntry, rows: readonly Row[], link: string): Promise<Map<string, Row>> =>
    new Map((await among(place, entry.document, entry.document.primaryKey[0]!, [...new Set(rows.map((row) => row[link]).filter((one) => one !== null && one !== undefined))])).map((doc) => [rowKeyOf(entry.document, doc), doc]));

  /** The payments and credit notes that can carry an old day. `mine`: the owner books the old invoices alone, with all that hangs on them. */
  function oldOf(place: AppPlace, entry: InvoicesEntry, start: string, mine: boolean): OldRows {
    const all = hanging(entry);
    const { document } = entry;
    const name = (key: string): string => `${place.place}~invoices~${key}`;
    const docsBehind = async (owners: readonly string[]): Promise<Map<string, Row>> =>
      new Map((await among(place, document, document.primaryKey[0]!, [...new Set(owners)].map((owner) => pkOfRowKey(document, owner.slice(name('').length))?.[document.primaryKey[0]!]).filter((one) => one !== undefined))).map((doc) => [name(rowKeyOf(document, doc)), doc]));
    const theirs = (doc: Row | undefined): boolean => mine && (doc === undefined || (calendarDay(doc[entry.word.document.day]) ?? start) < start);
    return {
      name: `${place.place}~invoices`,
      clock: clockOf(place),
      kindOf: (table) => (all.find((one) => one.table.id === table)?.kind === 'credit' ? 'credit' : 'payment'),
      async read(which) {
        const out: OldRow[] = [];
        for (const { table, link, day, amount, counts } of all) {
          const rows = 'from' in which ? await within(place, table, day, which) : await among(place, table, table.primaryKey[0]!, (which.get(table.id) ?? []).map((key) => pkOfRowKey(table, key)?.[table.primaryKey[0]!]).filter((one) => one !== undefined));
          for (const row of rows) {
            const [on, sum] = [calendarDay(row[day]), minorOf(row[amount], 3)];
            if (on !== null && sum !== 0 && row[link] !== null && counts(row)) out.push({ table: table.id, key: rowKeyOf(table, row), owner: name(String(row[link])), sum, when: { on } });
          }
        }
        return out;
      },
      async money(rows) {
        const docs = await docsBehind(rows.map((one) => one.owner));
        const samples = new Map<string, Set<string>>();
        for (const { table } of [...all, { table: document }]) samples.set(table.id, await sampleKeysOf(meta, place.db as never, place.connectionId, table));
        const isSample = (table: ResolvedTable, key: string): boolean => samples.get(table.id)!.has(sampleKeyOf(table, pkOfRowKey(table, key) ?? {}) ?? '');
        return rows.flatMap((one) => {
          const doc = docs.get(one.owner);
          const { kind, table } = all.find((some) => some.table.id === one.table)!;
          if (doc === undefined || theirs(doc) || !('on' in one.when) || one.when.on >= start || isSample(document, rowKeyOf(document, doc)) || isSample(table, one.key)) return [];
          const currency = currencyOf(place, entry, doc);
          return [{ ...one, kind, label: text(doc[entry.word.document.number]), currency, amount: Math.round(one.sum / 10 ** (3 - currencyScale(currency))) }];
        });
      },
      async labels(owners) {
        const docs = await docsBehind(owners);
        return new Map(owners.flatMap((owner) => (theirs(docs.get(owner)) ? [] : [[owner, text(docs.get(owner)?.[entry.word.document.number]) || owner.slice(name('').length)] as const])));
      },
    };
  }
  /** Those of them that went to the books with a later day, for the same invoice: they are named as changed, and a number goes only once. */
  async function bookedAlone(channel: OutsideChannel, place: AppPlace, rows: readonly Unseen[]): Promise<ReadonlySet<Unseen>> {
    const out = new Set<Unseen>();
    for (const table of new Set(rows.map((row) => row.tableName))) {
      const some = new Map(rows.filter((row) => row.tableName === table).map((row) => [row.rowKey, row]));
      for (const part of await repo.booked(channel.id, place.connectionId, table, [...some.keys()])) {
        if (part.state !== 'sent' || (part.aspect !== 'payment' && part.aspect !== 'credit')) continue;
        const row = some.get(part.rowKey)!;
        const needs = (await repo.send(part.sendId))?.needsId ?? null;
        const invoice = needs === null ? null : await repo.send(needs);
        if (invoice === null || row.byHand?.parts?.[0]?.aspect === `${place.place}~invoices~${invoice.source.slice(place.place.length + 1)}`) out.add(row);
      }
    }
    return out;
  }
  /** One month of them, as they are now. */
  async function listed(channel: OutsideChannel, place: AppPlace, source: string): Promise<AppDocumentAnswer> {
    const start = await startOfRule(channel);
    return place.invoices === null ? GONE : { ok: true, document: await early.document(channel, place, oldOf(place, place.invoices, start, false), source, start) };
  }

  /** Invoices, payments and credit notes without a day: the newest first. */
  async function undated(channel: OutsideChannel, place: AppPlace): Promise<BooksUndated> {
    const entry = place.invoices!;
    const lists = noLists();
    const marks = await marksOf(channel, place);
    const { document } = entry;
    const said = entry.word.document;
    let more = false;
    const all = async (rows: AsyncGenerator<Row[]>, name: (some: readonly Row[]) => Promise<void>): Promise<void> => {
      let looked = 0;
      const before = lists.differ.length;
      for await (const some of rows) {
        await name(some);
        looked += some.length;
        if (lists.differ.length - before < UNDATED_PAGE && looked < UNDATED_LOOKED) continue;
        more = true;
        return;
      }
    };
    const add = (row: Unseen | null, table: ResolvedTable): void => {
      if (row !== null) put(lists, row, marks.of(table, row.rowKey));
    };
    await all(undatedOf(place, document, said.day, said.when), async (some) => {
      for (const doc of some) if (!(await tried(place, document, doc))) add(bare(place, entry, document, doc, doc, 'invoice', said.total, 'incomplete', null), document);
    });
    for (const one of hanging(entry)) {
      await all(undatedOf(place, one.table, one.day), async (some) => {
        const docs = await docsOf(place, entry, some, one.link);
        for (const row of some) {
          const doc = docs.get(String(row[one.link])) ?? null;
          if (!one.counts(row) || (await tried(place, one.table, row)) || (doc !== null && (await tried(place, document, doc)))) continue;
          add(bare(place, entry, one.table, row, doc, one.kind, one.amount, doc === null ? 'no-order' : stands(entry, doc) === 'none' ? 'not-sent' : 'incomplete', null), one.table);
        }
      });
    }
    return { place: place.place, app: place.appName, of: 'invoices', rows: lists.differ, seen: lists.seen, real: [], more };
  }

  /**
   * The invoices of a time against what arrived in the books: the invoices,
   * their payments and credit notes of these days, and every entry of them.
   * `only`: these rows alone, by their keys.
   */
  async function proof(channel: OutsideChannel, place: AppPlace, asked: Span, answers: BooksAnswers, only?: ReadonlySet<string>): Promise<BooksProof> {
    const entry = place.invoices!;
    const lists = noLists();
    const out = { place: place.place, app: place.appName, of: 'invoices' as const, currency: place.currency, cards: null };
    const start = await startOfRule(channel);
    const span = { from: asked.from < start ? start : asked.from, to: asked.to };
    if (span.to < span.from) return { ...out, orders: 0, equal: true, ...lists };
    const today = dayAt(now(), clockOf(place));
    const corrections = (await store.rules(channel.id)).some((one) => one.rule === 'corrections' && one.gear !== 'off');
    const marks = await marksOf(channel, place);
    const { document: table } = entry;
    const name = (key: string): string => `${place.place}~${key}`;
    const refs = new Map<string, SourceRef>();
    const add = (kind: string, source: string): void => void refs.set(`${kind} ${source}`, { kind, source });
    const wanted = (of: ResolvedTable) => (row: Row): boolean => only === undefined || only.has(rowKeyOf(of, row));

    const docs = (await within(place, table, entry.word.document.day, span)).filter((row) => stands(entry, row) !== 'none' && wanted(table)(row));
    for (const doc of docs) {
      const key = rowKeyOf(table, doc);
      if (stands(entry, doc) === 'sent' && !/^[A-Z]{3}$/.test(currencyOf(place, entry, doc)) && !(await tried(place, table, doc))) {
        const row = bare(place, entry, table, doc, doc, 'invoice', entry.word.document.total, 'incomplete', calendarDay(doc[entry.word.document.day]));
        if (row !== null) put(lists, row, marks.of(table, key));
        continue;
      }
      add('invoice', name(key));
      if (stands(entry, doc) === 'void' && corrections) add('credit', name(`void~${key}`));
    }
    const paid = paidParts(entry);
    for (const one of hanging(entry)) {
      const rows = (await within(place, one.table, one.day, span)).filter((row) => one.counts(row) && wanted(one.table)(row));
      const of = await docsOf(place, entry, rows, one.link);
      for (const row of rows) {
        const key = rowKeyOf(one.table, row);
        const doc = of.get(String(row[one.link])) ?? null;
        if (doc === null || stands(entry, doc) === 'none') {
          // It hangs on nothing that the books have or will have.
          const named = (await tried(place, one.table, row)) || (doc !== null && (await tried(place, table, doc))) ? null : bare(place, entry, one.table, row, doc, one.kind, one.amount, doc === null ? 'no-order' : 'not-sent', calendarDay(row[one.day]));
          if (named !== null) put(lists, named, marks.of(one.table, key));
          if ((await repo.bySource(channel.id, one.kind, name(key))) === null) continue;
        }
        if (one.kind === 'credit') {
          add('credit', name(key));
          continue;
        }
        const minus = minorOf(row[one.amount], 6) < 0;
        add(minus ? 'refund' : 'payment', minus ? `${name(key)}~0` : name(key));
        if ((paid!.said.less ?? []).some((column) => minorOf(row[column], 6) !== 0)) add('refund', `${name(key)}~${String((await repo.booked(channel.id, place.connectionId, one.table.id, [key])).filter((part) => part.aspect.startsWith('back')).length + 1)}`);
      }
    }
    for (const send of await repo.entriesIn(channel.id, ['invoice', 'payment', 'refund', 'credit'], `${place.place}~`, span.from, span.to)) add(send.kind, send.source);

    let seen = 0;
    for (const ref of refs.values()) {
      const what = invoiceSourceOf(ref);
      if (what === null || (only !== undefined && !only.has(what.key))) continue;
      if ((seen += 1) % 50 === 0) await breathe();
      const send = await repo.bySource(channel.id, ref.kind, ref.source);
      const of = what.of === 'invoice' || what.of === 'void' ? table : what.of === 'credit' ? creditParts(entry)!.table : paid!.table;
      const line = (why: BooksWhy, document: AppDocument | null, figures?: PartFigures): Unseen => ({
        connectionId: place.connectionId,
        tableName: of.id,
        rowKey: what.key,
        label: document?.number ?? send?.number ?? what.key,
        currency: document?.currency ?? send?.currency ?? '',
        figures: figures ?? (document!.money.length > 0 ? Object.fromEntries(document!.money.map((one) => [`m.${one.line}`, one.amount])) : { [ref.kind]: [document!.net, document!.tax] }),
        why,
        entry: send?.id ?? null,
        day: send?.day ?? document?.day ?? null,
      });
      const say = (row: Unseen): void => put(lists, row, marks.of(of, what.key));
      if (send?.state === 'sent') {
        const differs = await changed(channel, place, send, what);
        // The books were put right by hand for what was said last, and for nothing before it.
        const last = lastOf(marks.of(of, what.key), send.id);
        const marked = last === undefined ? [] : [last];
        if (!differs && last === undefined) continue;
        const answer = await document(channel, place, { ...what, asDay: null, id: send.id }, answers);
        const now = answer.ok || answer.why === 'failed' ? (answer.document ?? null) : null;
        if (!differs) {
          const [whole, taxed] = [send.total, send.tax ?? 0];
          if (now !== null) put(lists, { ...line('by-hand', null, { [ref.kind]: [whole - taxed, taxed] }), currency: send.currency, label: send.number, byHand: againOf(what.key, send.id), sums: { went: whole, now: now.total } }, marked, false);
          continue;
        }
        // What it is now less what went: another change is another line.
        const [total, tax] = [(now?.total ?? 0) - send.total, (now?.tax ?? 0) - (send.tax ?? 0)];
        put(lists, { ...line('changed', null, { [ref.kind]: [total - tax, tax] }), currency: now?.currency ?? send.currency, label: send.number, ...(now === null || now.currency !== send.currency ? {} : { sums: { went: send.total, now: now.total } }) }, marked);
        continue;
      }
      const answer = await document(channel, place, { ...what, asDay: null, id: send?.id ?? null }, answers);
      const now = answer.ok || answer.why === 'failed' ? answer.document : null;
      // Nothing is there that the books should have: not any more, not yet, or never.
      if (now === null || (now.never !== undefined && now.never !== ONLY_TRIED)) continue;
      if (now.never === ONLY_TRIED) say(line('test-payment', now));
      else if (send === null || (send.state === 'left-out' && send.code === 'gone')) {
        // A void needs no entry where the invoice itself never went.
        if (what.of === 'void' && (await repo.bySource(channel.id, 'invoice', name(what.key)))?.state !== 'sent') continue;
        const mark = what.of === 'void' ? marks.changed(of, what.key) : what.of === 'refund' && what.nth !== 0 ? undefined : marks.kept(of, what.key);
        const row = line(now.day < shiftDay(today, -FAR_DAYS) ? 'too-old' : 'next-look', now);
        if (mark === undefined) say(row);
        else if (mark.currency === row.currency && Math.abs(sumIn(mark.figures)) === Math.abs(sumIn(row.figures))) lists.seen.push(seenRow(mark, row.day));
        else say({ ...row, why: 'by-hand' });
      } else if (send.state !== 'left-out' || send.reason !== null) say(line(whyOfEntry(send.state), now));
    }
    const old = (await early.named(channel, place, oldOf(place, entry, start, answers.get('old-invoices') === 'mine'), start, today)).filter((row) => only === undefined || only.has(row.rowKey));
    const booked = await bookedAlone(channel, place, old.filter((row) => row.why === 'before-start'));
    for (const row of old) if (!booked.has(row)) put(lists, row, marks.of(row.tableName, row.rowKey));
    return { ...out, orders: docs.length, equal: isEqual(lists), ...lists };
  }

  /** The invoice each of these rows is, or hangs on: by the invoice's key. */
  async function behind(place: AppPlace, entry: InvoicesEntry, rows: readonly { table: string; key: string }[]): Promise<{ of: Map<string, string>; docs: Map<string, Row> }> {
    const of = new Map<string, string>();
    for (const at of [paidParts(entry), creditParts(entry)]) {
      const keys = at === null ? [] : [...new Set(rows.filter((one) => one.table === at.table.id).map((one) => one.key))];
      if (at === null || keys.length === 0) continue;
      for (const row of await among(place, at.table, at.table.primaryKey[0]!, keys)) if (row[at.link] !== null && row[at.link] !== undefined) of.set(`${at.table.id} ${rowKeyOf(at.table, row)}`, String(row[at.link]));
    }
    for (const one of rows) if (one.table === entry.document.id) of.set(`${one.table} ${one.key}`, one.key);
    const docs = new Map((await among(place, entry.document, entry.document.primaryKey[0]!, [...new Set(of.values())])).map((row) => [rowKeyOf(entry.document, row), row]));
    return { of, docs };
  }

  /** The number of the invoice each of these rows belongs to. */
  async function labels(place: AppPlace, parts: readonly OutsidePart[]): Promise<Map<string, string>> {
    const entry = place.invoices;
    if (entry === null) return new Map();
    const { of, docs } = await behind(place, entry, parts.map((part) => ({ table: part.tableName, key: part.rowKey })));
    return new Map(
      parts.flatMap((part): [string, string][] => {
        const number = text(docs.get(of.get(rowRef(part)) ?? '')?.[entry.word.document.number]);
        return number === '' ? [] : [[rowRef(part), number]];
      }),
    );
  }

  /** Whose the invoices behind these entries are, with every cell that says so. */
  async function customers(place: AppPlace, sends: readonly OutsideSend[]): Promise<Map<string, NamedCustomer>> {
    const out = new Map<string, NamedCustomer>();
    const entry = place.invoices;
    if (entry === null || entry.party === null) return out;
    const tableOf = (what: InvoiceSource): ResolvedTable | undefined => (what.of === 'invoice' || what.of === 'void' ? entry.document : what.of === 'credit' ? creditParts(entry)?.table : paidParts(entry)?.table);
    const wanted = sends.flatMap((send) => {
      const what = invoiceSourceOf(send);
      const table = what === null ? undefined : tableOf(what);
      return what === null || table === undefined ? [] : [{ send, table: table.id, key: what.key }];
    });
    const { of, docs } = await behind(place, entry, wanted);
    const [name, contact] = [entry.party['customerName'], entry.party['customerContact']];
    const read = new Map<string, Row>();
    for (const at of [name, contact]) {
      if (at === undefined || at.via === null) continue;
      const keys = [...new Set([...docs.values()].map((doc) => doc[at.via!]).filter((one) => one !== null && one !== undefined))];
      for (const row of await among(place, at.table, at.table.primaryKey[0]!, keys)) read.set(`${at.table.id} ${rowKeyOf(at.table, row)}`, row);
    }
    for (const one of wanted) {
      const key = of.get(`${one.table} ${one.key}`);
      const doc = key === undefined ? undefined : docs.get(key);
      if (key === undefined || doc === undefined) continue;
      for (const at of [name, contact]) {
        if (at === undefined) continue;
        const row = at.via === null ? doc : read.get(`${at.table.id} ${String(doc[at.via])}`);
        const said = row === undefined ? null : plain(row[at.column], 256);
        if (said === null) continue;
        const cell = { connectionId: place.connectionId, tableName: entry.document.id, rowKey: key };
        out.set(one.send.id, { name: said, from: at.via === null ? [{ ...cell, column: at.column }] : [{ ...cell, column: at.via }, { ...cell, tableName: at.table.id, rowKey: String(doc[at.via]), column: at.column }] });
        break;
      }
    }
    return out;
  }

  /** Both sides of an entry that went: what its rows say, as long as that is still what went. */
  async function sides(channel: OutsideChannel, place: AppPlace, send: OutsideSend, what: InvoiceSource, answers: BooksAnswers): Promise<AppSides | null> {
    const answer = await document(channel, place, { ...what, asDay: null, id: send.id }, answers);
    const now = answer.ok || answer.why === 'failed' ? answer.document : undefined;
    if (now === undefined || now.total !== send.total || now.currency !== send.currency || (send.tax !== null && now.tax !== send.tax)) return null;
    return { decimals: now.decimals, lines: now.lines.map(({ line, net, tax }) => ({ line, net, tax })), money: now.money.map(({ line, amount }) => ({ line, amount })) };
  }

  /** What can stand in an invoice and in its payments. */
  async function lines(place: AppPlace): Promise<BooksLine[]> {
    const entry = place.invoices;
    if (entry === null) return [];
    const out: BooksLine[] = [];
    const add = (line: string, group: BooksLine['group'], taxed: boolean, rate: number | null, key: string, app: string | null): void => void out.push({ line, group, taxed, rateBp: rate, words: { key, app } });
    const said = entry.word.document;
    const part = said.lines === undefined ? undefined : entry.parts.get(said.lines.part);
    const [table, column] = said.lines !== undefined && part !== undefined ? [part.table, said.lines.rate] : [entry.document, said.rate];
    const distinct = async (from: ResolvedTable, columns: readonly string[]): Promise<Row[]> => (await (place.db as Kysely<SourceDatabase>).selectFrom(from.id).select(columns.map((one) => ref(place, one)) as never).distinct().limit(400).execute()) as Row[];
    if (column !== undefined) for (const bp of new Set((await distinct(table, [column])).map((row) => rateBp(rateOf(row[column]))))) add(`${place.appKey}:sales.${String(bp)}`, 'sales', true, bp, 'sales', place.appName);
    if (said.note !== undefined || said.lines?.exempt !== undefined) for (const line of ['reverse-charge', 'exempt']) add(`${place.appKey}:${line}`, 'sales', true, 0, line, place.appName);
    if (said.lines !== undefined) add('rounding', 'sales', false, null, 'rounding', null);
    const paid = paidParts(entry);
    if (paid !== null) {
      const columns = [paid.said.method, ...(paid.said.provider === undefined ? [] : [paid.said.provider])];
      for (const line of new Set((await distinct(paid.table, columns)).map((row) => moneyLine(row[paid.said.method], paid.said.provider === undefined ? null : row[paid.said.provider], new Set(['online']))))) {
        add(line, line === 'cards' ? 'debts' : 'money', false, null, line.startsWith('online:') ? 'online' : line, null);
      }
    }
    return out;
  }

  return { collect, document, listed, changed, proof, undated, lines, labels, customers, sides };
}
export type Invoices = ReturnType<typeof createInvoices>;
