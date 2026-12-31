// SPDX-License-Identifier: MIT
/**
 * What a person has seen to by hand. A line of the proof is known by what it
 * says: with another figure it is another line, and stands there again.
 *
 * Where a figure can go to the books by itself later on, it counts as entered
 * by hand from then on (`parts`): so it never goes twice, and only what
 * changes after it is new. All the rest is only no longer listed.
 */
import { createHash } from 'node:crypto';

import type { BooksSeen, BooksSeenLine, BooksSeenPart, PartFigures } from '@adminium/meta';

import type { BooksProof, BooksWhy, ProvedRow, SeenRow } from '../sources.js';

export type ProofLists = Record<'differ' | 'waiting' | 'apart' | 'tried' | 'open' | 'unentered', ProvedRow[]> & Record<'seen' | 'real', SeenRow[]>;
export const noLists = (): ProofLists => ({ differ: [], waiting: [], apart: [], tried: [], open: [], unentered: [], seen: [], real: [] });
export const isEqual = (lists: ProofLists): boolean => lists.differ.length + lists.waiting.length + lists.apart.length + lists.tried.length === 0;

const LIST: Record<Exclude<BooksWhy, 'real-sale'>, Exclude<keyof ProofLists, 'seen' | 'real'>> = {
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
  'before-start': 'differ',
  'not-as-then': 'differ',
  'no-order': 'differ',
  'not-sent': 'differ',
  'other-currency': 'differ',
  'by-hand': 'differ',
  'left-out': 'apart',
  'test-payment': 'tried',
  open: 'open',
  'no-way': 'differ',
  'cards-differ': 'differ',
  'not-entered': 'unentered',
};
/** What goes by itself, or with a yes, is nobody's to see to by hand. */
export const canBeSeenTo = (row: Pick<ProvedRow, 'why'>): boolean => row.why !== 'real-sale' && LIST[row.why] !== 'waiting' && LIST[row.why] !== 'open' && LIST[row.why] !== 'unentered';
/** These would go by themselves once a date is entered or corrections are switched on: seen to, they count as entered. */
export const COUNTS: ReadonlySet<BooksWhy> = new Set<BooksWhy>(['corrections-off', 'too-old', 'incomplete', 'no-order', 'no-way', 'cards-differ', 'by-hand']);

const sorted = (figures: PartFigures): [string, unknown][] => Object.entries(figures).sort(([a], [b]) => (a < b ? -1 : 1));
/** A sum of old money. Until 0.4.31 it was written as one number: what was seen to then stays seen to. */
const OLD_MONEY: ReadonlySet<string> = new Set(['before-start', 'not-as-then']);
const OF_MONEY: ReadonlySet<string> = new Set(['payment', 'refund', 'credit']);
const eachSum = (why: string, figures: PartFigures, to: (sum: PartFigures[string]) => PartFigures[string]): PartFigures =>
  OLD_MONEY.has(why) ? Object.fromEntries(Object.entries(figures).map(([name, sum]) => [name, OF_MONEY.has(name) ? to(sum) : sum])) : figures;
const asOne = (sum: PartFigures[string]): PartFigures[string] => (Array.isArray(sum) && sum[1] === 0 ? sum[0]! : sum);
const asTwo = (sum: PartFigures[string]): PartFigures[string] => (typeof sum === 'number' ? [sum, 0] : sum);

function digestOf(row: Pick<Unseen, 'why' | 'entry' | 'currency' | 'figures' | 'byHand'>): string {
  // Which days a difference on gift cards came up on is kept beside it, and says nothing new.
  const parts = (row.why === 'cards-differ' ? [] : (row.byHand?.parts ?? [])).map((part) => [part.row, part.key, part.aspect, sorted(part.figures)]);
  return createHash('sha256').update(JSON.stringify([row.why, row.entry, row.currency, sorted(eachSum(row.why, row.figures, asOne)), parts])).digest('hex');
}

export type Unseen = Omit<ProvedRow, 'seen'>;

const AGAIN = 'again';
/** What a line carries that says: this entry is right as it went, though somebody had put the books right by hand meanwhile. */
export const againOf = (key: string, entry: string): NonNullable<ProvedRow['byHand']> => ({ owner: null, parts: [{ row: AGAIN, key, aspect: entry, figures: {} }] });
export const isAgain = (mark: BooksSeen): boolean => mark.parts?.[0]?.row === AGAIN;
/** What was last said of an entry that went: that it is changed, or that it is right again. */
export const lastOf = (marks: readonly BooksSeen[], entry: string): BooksSeen | undefined =>
  marks.findLast((mark) => (isAgain(mark) ? mark.parts![0]!.aspect === entry : mark.why === 'changed' && digestOf({ why: 'changed', entry, currency: mark.currency, figures: mark.figures }) === mark.seen));
export const seenRow = (mark: BooksSeen, day: string | null = null): SeenRow => ({
  connectionId: mark.connectionId,
  tableName: mark.tableName,
  rowKey: mark.rowKey,
  label: mark.label,
  currency: mark.currency,
  figures: eachSum(mark.why, mark.figures, asTwo),
  why: mark.why as BooksWhy,
  entry: null,
  day,
  seen: mark.seen,
  id: mark.id,
  by: mark.setName,
  at: mark.setAt,
  note: mark.note,
});

/**
 * Puts a line into its list; into `seen`, where somebody saw to this very one.
 * `marks`: of the same row. One whose figures count as entered already
 * (`counted`) says nothing of the same figures coming up once more.
 */
export function put(lists: ProofLists, row: Unseen, marks: readonly BooksSeen[] = [], counted = true): void {
  const seen = digestOf(row);
  const mark = marks.findLast((one) => one.seen === seen && !(counted && one.parts !== null));
  if (mark !== undefined) lists.seen.push({ ...seenRow(mark, row.day), entry: row.entry });
  else if (row.why !== 'real-sale') lists[LIST[row.why]].push({ ...row, seen });
}

/** A line as it is kept once somebody has seen to it. */
export const lineOf = (app: Pick<BooksProof, 'place'>, scope: BooksSeenLine['scope'], row: ProvedRow): BooksSeenLine => ({
  place: app.place,
  scope,
  why: row.why,
  connectionId: row.connectionId,
  tableName: row.tableName,
  rowKey: row.rowKey,
  owner: row.byHand?.owner ?? null,
  label: row.label,
  currency: row.currency,
  figures: row.figures,
  parts: COUNTS.has(row.why) ? (row.byHand?.parts ?? null) : null,
  seen: row.seen,
});
export type { BooksSeenPart };
