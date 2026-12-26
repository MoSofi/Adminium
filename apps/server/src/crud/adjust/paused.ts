// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON THE OWNER SWITCHED OFF FOR THE APP, AND STILL CONNECTED — pure.
 *
 * An add-on that cannot answer because something is wrong (its code did not
 * load, an update is half way) refuses a save that would ask it: nobody
 * knows the price. One the owner switched off is another matter. They said
 * that it takes no part for a while, and the shop goes on selling:
 *
 *  - an order that uses nothing of the add-on is saved as if the add-on were
 *    not connected;
 *  - an order that has something of it already (a code, a voucher, an offer
 *    that applied) keeps it as it stands, and can be paid, placed and
 *    cancelled. What it used is written down as waiting, and worked out once
 *    when the add-on is on again;
 *  - nothing new of the add-on is put on: a code, a card, a reduction by hand
 *    is refused in a sentence;
 *  - what would need the reduction worked out again is refused in a sentence
 *    too: a reduction is never lost, and never left on fewer things than it
 *    was given for.
 */
import type { AdjustOutput } from '@adminium/add-on-contracts';
import { toRatio } from '@adminium/manifest';

import { PostingRefusedError } from '../../errors.js';
import type { Row } from '../mask.js';
import { moved, type AdjustPart } from './rule.js';

export const ADD_ON_OFF_WORDS = 'The add-on behind this is switched off right now, so nothing new of it can be used here.';
export const ADD_ON_KEEPS_WORDS = 'This keeps what it has from an add-on that is switched off right now. It can still be paid or cancelled, but not changed like this until the add-on is on again.';

/** Something new of an add-on that is switched off. */
export const addOnOff = (more: Record<string, unknown> = {}): PostingRefusedError => new PostingRefusedError(ADD_ON_OFF_WORDS, { reason: 'add-on-off', ...more });
/** A change only the add-on could work out, of a row that has something of it. */
export const addOnKeeps = (more: Record<string, unknown> = {}): PostingRefusedError => new PostingRefusedError(ADD_ON_KEEPS_WORDS, { reason: 'add-on-keeps', ...more });

/** A row of an order that a save changed or took away, as it was and as it is; `after` null: it is gone. */
export interface ChangedRow {
  as: 'line' | 'codes' | 'refund';
  /** Which part of the rule, for a line. */
  part?: number | undefined;
  before: Row;
  after: Row | null;
}

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';
/** Whether a stored reduction takes anything off. */
export const takesOff = (value: unknown): boolean => {
  const ratio = toRatio(value);
  return ratio !== null && ratio.n !== 0n;
};

/**
 * Whether a line only became more of the same thing: its price and its
 * quantity no lower, and everything else its price rests on as it was. What
 * was taken off it still fits, as it does when another line is added.
 */
export function onlyGrew(part: Pick<AdjustPart, 'inputs' | 'price' | 'quantity'>, before: Row, after: Row): boolean {
  const figures = [part.price, ...(part.quantity === undefined ? [] : [part.quantity])];
  if (moved(part.inputs.filter((column) => !figures.includes(column)), after, before).length > 0) return false;
  return figures.every((column) => {
    const [was, is] = [toRatio(before[column]), toRatio(after[column])];
    return was !== null && is !== null && is.n * was.d >= was.n * is.d;
  });
}

/** Whether a row of the codes typed on an order holds a code that counts: typed, and not taken off again. */
export const typedOn = (codes: { typed: string; removed?: string | undefined }, row: Row | null): boolean => row !== null && !empty(row[codes.typed]) && (codes.removed === undefined || empty(row[codes.removed]) || row[codes.removed] === false || row[codes.removed] === 0);

/**
 * What an order comes to with some of it given back, where nobody can be
 * asked: known where nothing was taken off it, where nothing of it is left,
 * and where no line of it is given back. Null for anything between: which
 * part of a reduction goes with a part of the order is the add-on's to say.
 */
export function answerUnasked(input: { order: string; lines: readonly { key: string; discount: string }[]; zero: string; left: 'all' | 'some' | 'none' }): AdjustOutput | null {
  const reduced = takesOff(input.order) || input.lines.some((line) => takesOff(line.discount));
  const answer = (order: string, lines: AdjustOutput['lines']): AdjustOutput => ({ lines, order: { discount: order }, applied: [], uses: [], refused: [] });
  if (!reduced || input.left === 'none') return answer(input.zero, []);
  return input.left === 'all' ? answer(input.order, input.lines.map((line) => ({ ...line }))) : null;
}
