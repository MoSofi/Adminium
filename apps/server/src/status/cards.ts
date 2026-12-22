// SPDX-License-Identifier: MIT
/**
 * WHAT A STATUS PAGE ASKS ITS READER (`statusPages[].answers`), drawn from
 * the rows as they stand: one card for each thing that waits for an answer,
 * with its lines, and one for each that was answered, with what was said.
 *
 * ─── What proves which one was answered ───────────────────────────────────
 *
 * An open card carries a `proof`: `<ref>.<mac>`. The ref is a keyed hash of
 * the row for whoever reads the page, so the server finds the row again and
 * the page never names a key. The mac is a keyed hash over everything on the
 * card, as drawn: its version and seal, every word and amount, the pictures,
 * the lines in their order, the language and the words on the button. The
 * press sends the proof back, the server draws the card again under the row's
 * lock and compares: a word changed at the same total is another card. Both
 * are bound to the link (or to the member of staff), so a proof is worth
 * nothing on another page. The choices are sent in the order of the lines,
 * so a line of anything else cannot even be named.
 *
 * Drawing is pure; the rows are read by {@link readCards}. Nothing here writes.
 */
import { createHmac, hkdfSync } from 'node:crypto';

import { ANSWER_LINES_MAX, STATUS_LINES_MAX, ratioText, toRatio } from '@adminium/manifest';
import { buttonWords, localeOf } from '@adminium/legal-kit';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import { venueClock } from '../crud/venue-time.js';
import { yesNoAsBoolean } from '../crud/yes-no.js';
import { fileIdsIn } from '../files/column-values.js';
import { rowKeyOf } from '../payments/payables.js';
import { openColumn, say, valueOf, type Facts, type StatusValue } from './draw.js';
import type { LiveAnswers, LiveStatusPage } from './pages.js';

type Db = Kysely<SourceDatabase>;

/** The most things one page asks about, and the most answered ones it goes on showing. */
export const OPEN_CARDS_MAX = 20;
const ANSWERED_CARDS_MAX = 10;
/** The most pictures of one line. */
const LINE_PICTURES_MAX = 6;

/** An amount in millionths: every column of money has fewer places, and a sum is exact. */
export function micro(value: unknown): bigint | null {
  const exact = toRatio(value);
  return exact === null ? null : BigInt(ratioText(exact, 6).replace('.', ''));
}

/** Millionths as a decimal: two places at least, and no zeros past them. */
export function amountText(value: bigint): string {
  const digits = (value < 0n ? -value : value).toString().padStart(7, '0');
  const places = digits.slice(-6).replace(/0{1,4}$/, '');
  return `${value < 0n ? '-' : ''}${digits.slice(0, -6)}.${places}`;
}

/** The key proofs and refs are made with: its own, never the link's. */
export const answerKey = (secret: string): Buffer => Buffer.from(hkdfSync('sha256', secret, 'adminium-status-answer-v1', 'answer', 32));

const mac = (key: Buffer, parts: readonly unknown[]): string => createHmac('sha256', key).update(JSON.stringify(parts), 'utf8').digest('base64url');

/** Who a page is drawn for: the holder of one link, or one member of staff. */
export type CardScope = `link:${string}` | `user:${string}`;

/** A row's name on one page, for one reader. */
export const refOf = (key: Buffer, scope: CardScope, table: ResolvedTable, row: Row): string => mac(key, ['ref', scope, table.id, rowKeyOf(table, row)]).slice(0, 22);

/** Something asked, with the rows it is made of. */
export interface CardRows {
  asked: Row;
  /** The row it hangs from. */
  parent: Row;
  /** In the order they are shown. */
  lines: Row[];
  /** What was agreed to by link before, under the same row: counted where a limit says how much a link may. */
  byLink?: bigint | undefined;
}

export interface CardLine {
  title: StatusValue | null;
  note: StatusValue | null;
  marks: StatusValue[];
  /** Handles of its pictures, which open for this link alone and for ten minutes. */
  pictures: string[];
  net: StatusValue | null;
  tax: StatusValue | null;
  gross: StatusValue | null;
  /** The exact amount a yes adds; null for a line that only says something. */
  adds: { net: string; tax: string; gross: string } | null;
}

export interface OpenCard {
  state: 'open';
  proof: string;
  /** The same in every language while the very same thing is asked: the page keeps its reader's choices by it. */
  same: string;
  title: string;
  /** What it is about, where a page has several: the first value of its line. */
  about: StatusValue | null;
  version: StatusValue | null;
  validUntil: StatusValue | null;
  show: { label: string; value: StatusValue }[];
  lines: CardLine[];
  currency: string | null;
  /** The lines say net and tax too. */
  taxed: boolean;
  /** Agreed to earlier on the same row. */
  before: string | null;
  /** Over this an answer is given in person. */
  upTo: string | null;
  /** The business's terms, linked above the button. */
  terms: string | null;
  /** The button's words: with something to pay, and with nothing. */
  button: { pay: string; free: string };
}

export interface AnsweredCard {
  state: 'answered' | 'expired';
  title: string;
  about: StatusValue | null;
  version: StatusValue | null;
  /** What was said: null for one that ran out, and for one answered in a way no record tells. */
  said: { at: string; channel: string; gross: string | null; tax: string | null; currency: string | null; lines: { title: string; chosen: boolean; gross: string | null }[] } | null;
}

export type StatusCard = OpenCard | AnsweredCard;

const pkColumn = (table: ResolvedTable): string => table.primaryKey[0]!;
const same = (a: unknown, b: unknown): boolean => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);

/** Whether what is asked may still be answered by its own day, on the business's clock. */
export function stillValid(answers: LiveAnswers, asked: Row, now: number, zone: string): boolean {
  const { validUntil } = answers.word;
  if (validUntil === undefined) return true;
  const held = asked[validUntil];
  if (held === null || held === undefined || held === '') return true;
  if (answers.table.columns.get(validUntil)?.logicalType === 'date') {
    const day = readDay(held);
    // The day itself still counts. A value that is no day closes it: never open by mistake.
    return day !== null && venueClock(new Date(now), zone).day <= day;
  }
  const until = readInstant(held);
  return until !== null && now <= until.getTime();
}

/** Whether the row it hangs from is where an answer is still wanted. */
export function stillWanted(answers: LiveAnswers, parent: Row): boolean {
  const { while: only } = answers.word;
  return only === undefined || only.in.includes(String(parent[only.column] ?? ''));
}

/** The lines of one thing asked, in their order; locked against a change until the answer is saved when `held`. */
export async function linesOfAsked(db: Db, answers: LiveAnswers, asked: Row, held = false): Promise<Row[]> {
  const { lines } = answers;
  const { via, orderBy } = answers.word.lines;
  let query = db
    .selectFrom(lines.id)
    .selectAll()
    .where(db.dynamic.ref(via), '=', asked[pkColumn(answers.table)] as never)
    .limit(ANSWER_LINES_MAX + 1);
  if (orderBy !== undefined) query = query.orderBy(db.dynamic.ref(orderBy));
  query = query.orderBy(db.dynamic.ref(pkColumn(lines)));
  return (await (held ? query.forUpdate() : query).execute()) as Row[];
}

/** The rows a page's questions hang from: its own row, or its lines. */
export async function parentsOf(db: Db, live: LiveStatusPage, row: Row): Promise<Row[]> {
  if (live.answers?.from !== 'line') return [row];
  const { lines, page, table } = live;
  if (lines === null || page.lines === undefined) return [];
  return (await db
    .selectFrom(lines.id)
    .selectAll()
    .where(db.dynamic.ref(page.lines.via), '=', row[pkColumn(table)] as never)
    .orderBy(db.dynamic.ref(pkColumn(lines)))
    .limit(STATUS_LINES_MAX)
    .execute()) as Row[];
}

/** What was agreed to by link under each of some rows so far, where the page has a limit for that. */
export async function agreedByLink(db: Db, answers: LiveAnswers, keys: readonly unknown[]): Promise<Map<string, bigint>> {
  const out = new Map<string, bigint>();
  if (answers.upTo === null || keys.length === 0) return out;
  const { row } = answers.word.record;
  const { ref } = db.dynamic;
  const kept = (await db.selectFrom(answers.record.id).select([ref(row), ref('gross')] as never).where(ref(row), 'in', keys as never).where(ref('kind'), '=', 'answered' as never).where(ref('channel'), '=', 'link' as never).execute()) as Row[];
  for (const one of kept) out.set(String(one[row]), (out.get(String(one[row])) ?? 0n) + (micro(one['gross']) ?? 0n));
  return out;
}

/** Everything a page asks or asked: the open ones first, each with its rows. */
export async function readCards(db: Db, live: LiveStatusPage, parents: readonly Row[]): Promise<{ open: CardRows[]; answered: CardRows[] }> {
  const answers = live.answers;
  if (answers === null || parents.length === 0) return { open: [], answered: [] };
  const { word, table } = answers;
  const parentKey = pkColumn(answers.from === 'row' ? live.table : live.lines!);
  const under = (states: readonly string[], most: number) =>
    db
      .selectFrom(table.id)
      .selectAll()
      .where(db.dynamic.ref(word.via), 'in', parents.map((parent) => parent[parentKey]) as never)
      .where(db.dynamic.ref(word.state.column), 'in', [...states] as never)
      .orderBy(db.dynamic.ref(pkColumn(table)), 'desc')
      .limit(most)
      .execute() as Promise<Row[]>;
  const linked = await agreedByLink(db, answers, parents.map((parent) => parent[parentKey]));
  const withRows = async (rows: readonly Row[], lines: boolean): Promise<CardRows[]> => {
    const out: CardRows[] = [];
    for (const asked of rows) {
      const parent = parents.find((one) => same(one[parentKey], asked[word.via]));
      if (parent !== undefined) out.push({ asked, parent, lines: lines ? await linesOfAsked(db, answers, asked) : [], byLink: linked.get(String(parent[parentKey])) ?? 0n });
    }
    return out;
  };
  const order = (cards: CardRows[]) => cards.sort((a, b) => parents.indexOf(a.parent) - parents.indexOf(b.parent));
  return { open: order(await withRows(await under(word.state.open, OPEN_CARDS_MAX), true)), answered: order(await withRows(await under([word.state.to], ANSWERED_CARDS_MAX), false)) };
}

/** What drawing a card needs beside its rows. */
export interface CardFacts extends Facts {
  language: string;
  /** Over this an answer is given in person; null for no such limit. */
  upTo: bigint | null;
  /** The address of the business's terms, when it has one. */
  terms: string | null;
}

/** Whether a line is said yes or no to. */
export function choosable(answers: LiveAnswers, line: Row): boolean {
  const unless = answers.word.lines.choose?.unless;
  return unless === undefined || !unless.in.includes(String(line[unless.column] ?? ''));
}

/** What a yes to a line adds, exactly; null for one that is not chosen. A line with no amount yet has no answer: see `drawOpen`. */
export function lineAmounts(answers: LiveAnswers, line: Row): { net: bigint; tax: bigint; gross: bigint } | null {
  if (!choosable(answers, line)) return null;
  const { net, tax, gross } = answers.word.lines;
  const total = micro(line[gross]) ?? 0n;
  return { gross: total, net: net === undefined ? total : (micro(line[net]) ?? 0n), tax: tax === undefined ? 0n : (micro(line[tax]) ?? 0n) };
}

/** What a card is about, where a page has several: the first thing its line says. */
function aboutOf(live: LiveStatusPage, parent: Row, facts: Facts): StatusValue | null {
  if (live.answers?.from !== 'line' || live.lines === null) return null;
  const first = live.page.lines?.show[0];
  return first === undefined ? null : valueOf(live.lines, parent, first.column, first.personal === true, facts);
}

/** The words on the button in the reader's language: the ones that make a contract, or, where nothing chosen costs anything, plain agreement. */
export function buttonOf(answers: LiveAnswers, language: string, free: boolean): string {
  return buttonWords(free ? 'approve' : answers.word.button, localeOf(language));
}

/** One open card as its reader sees it, with the proof of it. Null when a column it needs may no longer be shown. */
export function drawOpen(live: LiveStatusPage, rows: CardRows, facts: CardFacts, reader: { key: Buffer; scope: CardScope; picture: (line: Row, file: string) => string }): OpenCard | null {
  const answers = live.answers!;
  const { word, table, lines } = answers;
  const l = word.lines;
  // An amount or a title the owner has closed since is not left out of what is agreed to: the whole card is.
  if (rows.lines.length === 0 || rows.lines.length > ANSWER_LINES_MAX || ![l.title, l.gross, ...(l.net === undefined ? [] : [l.net]), ...(l.tax === undefined ? [] : [l.tax])].every((column) => openColumn(lines, column, false))) return null;
  const value = (of: ResolvedTable, row: Row, column: string | undefined) => (column === undefined ? null : valueOf(of, row, column, false, facts));
  const files: string[][] = [];
  const own = [rows.asked['currency'], rows.lines[0]?.['currency']].find((one) => typeof one === 'string' && /^[A-Z]{3}$/.test(one)) as string | undefined;
  const currency = own ?? facts.currency;
  // Amounts of two currencies come to no sum.
  if (rows.lines.some((line) => typeof line['currency'] === 'string' && line['currency'] !== '' && line['currency'] !== currency)) return null;
  const inCurrency: Facts = { ...facts, currency };
  const card: OpenCard = {
    state: 'open',
    proof: '',
    same: '',
    title: say(word.title, facts.language),
    about: aboutOf(live, rows.parent, facts),
    version: value(table, rows.asked, word.version),
    validUntil: value(table, rows.asked, word.validUntil),
    show: (word.show ?? []).flatMap((entry) => {
      const shown = valueOf(table, rows.asked, entry.column, entry.personal === true, inCurrency);
      return shown === null ? [] : [{ label: say(entry.label, facts.language), value: shown }];
    }),
    lines: rows.lines.map((line) => {
      const adds = lineAmounts(answers, line);
      const pictures = l.pictures === undefined || lines.columns.get(l.pictures)?.file === undefined ? [] : fileIdsIn(line[l.pictures]).slice(0, LINE_PICTURES_MAX);
      files.push(pictures);
      return {
        title: value(lines, line, l.title),
        note: value(lines, line, l.note),
        marks: (l.marks ?? []).flatMap((column) => {
          const mark = value(lines, line, column);
          return mark === null ? [] : [mark];
        }),
        pictures: pictures.map((file) => reader.picture(line, file)),
        net: adds === null ? null : valueOf(lines, line, l.net ?? '', false, inCurrency),
        tax: adds === null ? null : valueOf(lines, line, l.tax ?? '', false, inCurrency),
        gross: adds === null ? null : valueOf(lines, line, l.gross, false, inCurrency),
        adds: adds === null ? null : { net: amountText(adds.net), tax: amountText(adds.tax), gross: amountText(adds.gross) },
      };
    }),
    currency,
    taxed: l.net !== undefined,
    before: word.before === undefined || !openColumn(answers.from === 'row' ? live.table : live.lines!, word.before, false) || (micro(rows.parent[word.before]) ?? 0n) === 0n ? null : amountText(micro(rows.parent[word.before])!),
    upTo: facts.upTo === null ? null : amountText(facts.upTo > (rows.byLink ?? 0n) ? facts.upTo - (rows.byLink ?? 0n) : 0n),
    terms: facts.terms,
    button: { pay: buttonOf(answers, facts.language, false), free: buttonOf(answers, facts.language, true) },
  };
  if (!card.lines.some((line) => line.adds !== null)) return null;
  // A line with no price yet is not agreed to as if it were free.
  if (rows.lines.some((line) => choosable(answers, line) && micro(line[l.gross]) === null)) return null;
  // Nor is an amount of no currency: 100 of what?
  if (currency === null && rows.lines.some((line) => (lineAmounts(answers, line)?.gross ?? 0n) !== 0n)) return null;
  const ref = refOf(reader.key, reader.scope, table, rows.asked);
  // The pictures by their files, not by handles that change at every look.
  const seen = { ...card, lines: card.lines.map((line, i) => ({ ...line, pictures: files[i] })) };
  card.same = mac(reader.key, ['same', reader.scope, ref, String(rows.asked[word.version]), String(rows.asked[word.seal] ?? '')]);
  card.proof = `${ref}.${mac(reader.key, ['card', reader.scope, ref, facts.language, String(rows.asked[word.version]), String(rows.asked[word.seal] ?? ''), rows.lines.map((line) => rowKeyOf(lines, line)), seen])}`;
  return card;
}

/** The latest record of an answer to one row, with its lines; null when it has none. */
async function recordOf(db: Db, answers: LiveAnswers, asked: Row): Promise<{ record: Row; lines: Row[] } | null> {
  const { record: names } = answers.word;
  const { ref } = db.dynamic;
  const record = (await db
    .selectFrom(answers.record.id)
    .selectAll()
    .where(ref(names.of), '=', asked[pkColumn(answers.table)] as never)
    .where(ref('kind'), '=', 'answered' as never)
    .orderBy(ref(pkColumn(answers.record)), 'desc')
    .limit(1)
    .executeTakeFirst()) as Row | undefined;
  if (record === undefined) return null;
  const lines = (await db.selectFrom(answers.recordLines.id).selectAll().where(ref(names.lines.via), '=', record[pkColumn(answers.record)] as never).orderBy(ref(pkColumn(answers.recordLines))).limit(ANSWER_LINES_MAX).execute()) as Row[];
  return { record, lines };
}

/** One that is answered, or that ran out, as the page goes on showing it. */
export async function drawClosed(db: Db, live: LiveStatusPage, rows: CardRows, state: 'answered' | 'expired', facts: CardFacts): Promise<AnsweredCard> {
  const answers = live.answers!;
  const kept = state === 'answered' ? await recordOf(db, answers, rows.asked) : null;
  const text = (value: unknown): string | null => {
    const held = micro(value);
    return held === null ? null : amountText(held);
  };
  return {
    state,
    title: say(answers.word.title, facts.language),
    about: aboutOf(live, rows.parent, facts),
    version: valueOf(answers.table, rows.asked, answers.word.version, false, facts),
    said:
      kept === null
        ? null
        : {
            at: readInstant(kept.record['said_at'])?.toISOString() ?? '',
            channel: String(kept.record['channel']),
            gross: text(kept.record['gross']),
            tax: text(kept.record['tax']),
            currency: typeof kept.record['currency'] === 'string' && kept.record['currency'] !== '' ? kept.record['currency'] : null,
            lines: kept.lines.map((line) => ({ title: String(line['title'] ?? ''), chosen: yesNoAsBoolean(line['chosen']) === true, gross: text(line['gross']) })),
          },
  };
}
