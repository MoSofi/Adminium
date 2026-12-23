// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON ANSWERS BACK: `tells` ON A LEDGER'S ACTION, `hears` ON A POSTING.
 *
 * A posting hands a row to an add-on's ledger. What became of it is on the
 * add-on's own row: a part set aside is here, or on order until Friday; a
 * stop was driven to. The action says what may be told of that row (`tells`:
 * its table, the columns, and which of several rows counts), and the posting
 * says into which columns of its own row they go (`hears`).
 *
 * The posting is the link between the two rows, and the app's row holds it: a
 * column of its own (`receipt`) where the posting writes the receipt its round
 * began with. An answer is given only to the row that holds it, so nothing is
 * ever told to a new row that came to an old one's key: after a delete, a
 * restore, an app removed and installed again. The columns that hear, and that
 * one, are Adminium's to write and nobody else's. They are
 * written after the add-on's save, as a save of their own, whoever moved the
 * add-on's row: its ledger, a person on its page, a timed move.
 *
 * What one manifest can see of it by itself is checked here. Whether a
 * column told and the one that hears it fit is said by `hearingIssues`, with
 * both tables at hand.
 *
 * Pure: no I/O, and nothing imported from the manifest's own schema file.
 */
import { z } from 'zod';

import { formulaColumns, type FormulaExpr } from './formula.js';
import { personalColumn } from './public-access.js';
import { refSchema, type ReferenceIssue } from './refs.js';
import { settledUntold, settledUntoldMessage } from './settled.js';

/** The most columns an action tells of its row. */
export const TELLS_MAX = 12;
/** The most columns one posting hears. */
export const HEARS_MAX = 8;

export const tellsSchema = z
  .object({
    /** The table whose row answers for the posting: one the action writes, so its rows carry their receipt. */
    table: refSchema,
    columns: z.array(refSchema).min(1).max(TELLS_MAX),
    /** Which of a posting's rows counts, when the ledger may write several: those with this column filled, or empty. */
    only: z.object({ column: refSchema, set: z.boolean() }).strict().optional(),
  })
  .strict()
  .refine((tells) => new Set(tells.columns).size === tells.columns.length, { message: 'a column is told once', path: ['columns'] });
export type Tells = z.infer<typeof tellsSchema>;

/** Column of the posting's own table → column the action tells. */
export const hearsSchema = z.record(refSchema, refSchema).refine((hears) => Object.keys(hears).length >= 1 && Object.keys(hears).length <= HEARS_MAX, { message: `a posting hears 1 to ${String(HEARS_MAX)} columns` });
export type Hears = z.infer<typeof hearsSchema>;

interface AnswerColumn {
  ref: string;
  type: string;
  role?: string | undefined;
  nullable?: boolean | undefined;
  enum?: readonly string[] | undefined;
  default?: unknown;
  rules?: Readonly<Record<string, unknown>> | undefined;
}

/** What a column can be told as: two columns fit when these are the same. Null: a column that is never told. */
const KINDS: Readonly<Record<string, string>> = {
  text: 'text',
  enum: 'text',
  int: 'number',
  bigint: 'number',
  decimal: 'decimal',
  money: 'decimal',
  float: 'decimal',
  bool: 'yes or no',
  date: 'date',
  timestamptz: 'moment',
  time: 'time',
};

/** Why a column of the add-on's row cannot be told, or null. */
export function untellable(table: { ref: string; columns: readonly AnswerColumn[] }, ref: string): string | null {
  const column = table.columns.find((one) => one.ref === ref);
  if (column === undefined) return `"${table.ref}" has no column "${ref}"`;
  if (column.role === 'pk' || KINDS[column.type] === undefined) return `"${table.ref}.${ref}" is ${column.role === 'pk' ? "the row's key" : `a column of type ${column.type}`}, which means nothing on another table: tell a text, a number, a yes or no, a date or a time`;
  // The code a shared link opens its row with stays on its own table.
  if ((column.rules?.['code'] as { hiddenFromStaff?: unknown } | undefined)?.hiddenFromStaff === true) return `"${table.ref}.${ref}" is the code a shared link opens its row with, so it is told to nobody`;
  // The row it is written to is read by people who may not read this one.
  if (column.rules?.['secret'] === true) return `"${table.ref}.${ref}" is a secret, so it is told to nobody`;
  if (personalColumn(table as Parameters<typeof personalColumn>[0], ref) !== null) return `"${table.ref}.${ref}" is personal data, so it stays on its own table: the app links the person itself`;
  if (settledUntold(table.columns, ref)) return settledUntoldMessage(table.ref, ref);
  return null;
}

/** Everything wrong with what an action tells: its table, its columns, the column its rows are picked by. */
export function tellsIssues(tells: Tells, ctx: { action: string; tables: ReadonlyMap<string, { ref: string; columns: readonly AnswerColumn[] }>; written: readonly string[]; inserts: (table: string) => boolean }): ReferenceIssue[] {
  const table = ctx.tables.get(tells.table);
  if (table === undefined) return [{ path: ['table'], message: `"${tells.table}" is not one of this add-on's own tables: an action tells of a row it wrote` }];
  // Its rows are found by the receipt they carry, which only a row an answer adds has.
  if (!ctx.written.includes(tells.table) || !ctx.inserts(tells.table)) return [{ path: ['table'], message: `the action "${ctx.action}" adds no row to "${tells.table}", so it has none there to tell of` }];
  const out: ReferenceIssue[] = [];
  tells.columns.forEach((ref, c) => {
    const why = untellable(table, ref);
    if (why !== null) out.push({ path: ['columns', c], message: why });
  });
  if (tells.only !== undefined) {
    const column = table.columns.find((one) => one.ref === tells.only!.column);
    if (column === undefined) out.push({ path: ['only', 'column'], message: `"${tells.table}" has no column "${tells.only.column}"` });
    else if (column.nullable !== true) out.push({ path: ['only', 'column'], message: `"${tells.table}.${tells.only.column}" is never empty, so it picks no row out: name a column that may be empty` });
  }
  return out;
}

/** The columns Adminium alone writes for the postings of a table that hear: what each hears, and its receipt. One named twice is listed twice. */
export function heardColumns(postings: readonly { hears?: Hears | undefined; receipt?: string | undefined }[] | undefined): string[] {
  return (postings ?? []).flatMap((posting) => [...Object.keys(posting.hears ?? {}), ...(posting.receipt === undefined ? [] : [posting.receipt])]);
}

/** The columns a posting reads, with the ones each formula among them is worked out from. */
function readThrough(columns: readonly AnswerColumn[], reads: readonly string[]): Set<string> {
  const out = new Set<string>();
  const waiting = [...reads];
  for (let ref = waiting.pop(); ref !== undefined; ref = waiting.pop()) {
    if (out.has(ref)) continue;
    out.add(ref);
    const formula = columns.find((one) => one.ref === ref)?.rules?.['formula'];
    if (formula !== undefined) waiting.push(...formulaColumns(formula as FormulaExpr));
  }
  return out;
}

/**
 * Everything wrong with the columns a table's postings hear, as far as the
 * table's own manifest can see. That no other rule decides one is said where
 * those rules are gathered.
 */
export function hearsIssues(
  table: { ref: string; columns: readonly AnswerColumn[]; states?: { column: string } | undefined; postings?: readonly { id: string; hears?: Hears | undefined; receipt?: string | undefined; reads: readonly string[] }[] | undefined },
): { posting: number; path: (string | number)[]; message: string }[] {
  const out: { posting: number; path: (string | number)[]; message: string }[] = [];
  const read = new Map((table.postings ?? []).flatMap((posting) => [...readThrough(table.columns, posting.reads)].map((column) => [column, posting.id] as const)));
  const heard = new Map<string, string>();
  (table.postings ?? []).forEach((posting, p) => {
    if (posting.hears !== undefined && posting.receipt === undefined) out.push({ posting: p, path: ['hears'], message: 'a posting that hears names a column of its own for its receipt ("receipt"): a whole number that may be empty, by which an answer finds this very row' });
    if (posting.hears === undefined && posting.receipt !== undefined) out.push({ posting: p, path: ['receipt'], message: 'a receipt is kept for the answers a posting hears: name what it hears ("hears"), or leave it out' });
    for (const [ref, receipt] of [...Object.keys(posting.hears ?? {}).map((one) => [one, false] as const), ...(posting.receipt === undefined ? [] : [[posting.receipt, true] as const])]) {
      const say = (message: string) => out.push({ posting: p, path: receipt ? ['receipt'] : ['hears', ref], message });
      const column = table.columns.find((one) => one.ref === ref);
      const before = heard.get(ref);
      heard.set(ref, posting.id);
      if (column === undefined) say(`"${table.ref}" has no column "${ref}"`);
      else if (before !== undefined) say(`"${table.ref}.${ref}" hears the posting "${before}" already: each answer has a column of its own`);
      else if (column.role === 'pk') say(`"${table.ref}.${ref}" is the row's key: an answer is never written there`);
      else if (table.states?.column === ref) say(`"${table.ref}.${ref}" keeps the row's state, which its own moves decide: hear the answer in a column beside it`);
      else if (receipt && column.type !== 'int' && column.type !== 'bigint') say(`"${table.ref}.${ref}" keeps the posting's receipt, a whole number, and is a column of type ${column.type}`);
      else if (KINDS[column.type] === undefined) say(`"${table.ref}.${ref}" is a column of type ${column.type}, and an answer is a text, a number, a yes or no, a date or a time`);
      else if (column.nullable !== true) say(`"${table.ref}.${ref}" is empty until the add-on answers: make it nullable`);
      else if (column.default !== undefined) say(`"${table.ref}.${ref}" is empty until the add-on answers, so it has no default`);
      else if (read.has(ref)) say(`"${table.ref}.${ref}" is read by the posting "${read.get(ref)!}": what an add-on answers is not handed back to one`);
    }
  });
  return out;
}

/** A column that tells, or hears, with the values it takes when it takes only some. */
export interface AnswerSide {
  type: string;
  values?: readonly string[] | undefined;
  /** The most characters it holds; absent when it says none. */
  maxLength?: number | undefined;
}

/**
 * Whether what a posting hears fits what the installed action tells: the
 * action tells of its row at all, the column is one it lists, the two hold
 * the same kind of value, and one that takes only some values takes every
 * value it may be told. One answer a column, so the others still go through.
 */
export function hearingIssues(hears: Hears, action: { name: string; tells?: Tells | undefined }, sides: { told: (column: string) => AnswerSide | undefined; hearing: (column: string) => AnswerSide | undefined }): { column: string; message: string }[] {
  const out: { column: string; message: string }[] = [];
  for (const [column, from] of Object.entries(hears)) {
    const say = (message: string) => out.push({ column, message });
    if (action.tells === undefined) {
      say(`the action "${action.name}" tells nothing of its rows, so "${column}" stays empty: it needs a newer version of the add-on`);
      continue;
    }
    if (!action.tells.columns.includes(from)) {
      say(`the action "${action.name}" does not tell "${from}": it tells ${action.tells.columns.map((one) => `"${one}"`).join(', ')}`);
      continue;
    }
    const told = sides.told(from);
    const hearing = sides.hearing(column);
    if (told === undefined || hearing === undefined) {
      say(`"${told === undefined ? from : column}" is not there`);
      continue;
    }
    const kinds = [KINDS[told.type], KINDS[hearing.type]];
    // A whole number is a decimal too; the other way round would cut it.
    if (kinds[0] === undefined || (kinds[0] !== kinds[1] && !(kinds[0] === 'number' && kinds[1] === 'decimal'))) {
      say(`"${from}" is told as ${told.type}, and "${column}" holds ${hearing.type}`);
      continue;
    }
    // By what the two columns say of themselves: a text that is cut short would say something else.
    if (kinds[0] === 'text' && hearing.values === undefined && hearing.maxLength !== undefined) {
      const longest = told.values === undefined ? told.maxLength : Math.max(...told.values.map((value) => [...value].length));
      if (longest !== undefined && longest > hearing.maxLength) say(`"${from}" may be ${String(longest)} characters long, and "${column}" holds ${String(hearing.maxLength)}`);
    }
    if (hearing.values === undefined) continue;
    const missing = told.values === undefined ? null : told.values.filter((value) => !hearing.values!.includes(value));
    if (missing === null) say(`"${column}" takes only some values, and "${from}" may hold any text`);
    else if (missing.length > 0) say(`"${from}" may be ${missing.map((value) => `"${value}"`).join(', ')}, which "${column}" does not take`);
  }
  return out;
}
