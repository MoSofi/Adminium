// SPDX-License-Identifier: MIT
/**
 * The figures one save moved, merged before they are told: a row once, from
 * where the first step of the save found it, and by the posting that tells of
 * the same row when there is one.
 */
import { describe, expect, it } from 'vitest';

import type { ResolvedTable } from '../src/crud/identifiers.js';
import type { PostedOutcome } from '../src/crud/ledger-write.js';
import { mergedMoves, toldByPostings, type SettledMove } from '../src/crud/settled-moves.js';

const table = (id: string) => ({ id, name: id, primaryKey: ['id'] }) as unknown as ResolvedTable;
const STOCK = table('stock');
const move = (id: unknown, was: Record<string, unknown>, more: Partial<SettledMove> = {}): SettledMove => ({ table: STOCK, pk: { id }, was, changed: Object.keys(was), ...more });
const call = (more: Partial<PostedOutcome>): PostedOutcome => ({ written: [], ...more }) as unknown as PostedOutcome;

describe('the moves of one save', () => {
  it('are one a row, from the first, whichever way its key is spelled', () => {
    const merged = mergedMoves([move(1, { low: 0 }), move('1', { low: 1, left: 4 }), move(2, { low: 0 })]);
    expect(merged.map((one) => [one.pk['id'], one.was, one.changed])).toEqual([[1, { low: 0, left: 4 }, ['low', 'left']], [2, { low: 0 }, ['low']]]);
  });

  it('are told by the posting that moved the same row, from the figures as the settle found them', () => {
    const posting = call({ announced: [{ table: STOCK, pk: { id: 1 }, was: { low: 1, left: 3 }, changed: ['left'] }] });
    const left = toldByPostings([move(1, { low: 0 }), move(2, { low: 0 })], [posting]);
    expect(left.map((one) => one.pk['id'])).toEqual([2]);
    expect(posting.announced).toEqual([{ table: STOCK, pk: { id: 1 }, was: { low: 0, left: 3 }, changed: ['left'] }]);
  });

  it('are told by the posting that wrote the same row, and are left alone where it made one', () => {
    const wrote = call({ written: [{ table: STOCK, row: { id: 1, low: 1 }, before: { id: 1, low: 1 } }, { table: STOCK, row: { id: 2, low: 1 }, before: null }] });
    const left = toldByPostings([move(1, { low: 0 }), move(2, { low: 0 })], [wrote]);
    expect(left.map((one) => one.pk['id'])).toEqual([2]);
    expect(wrote.written[0]!.before).toEqual({ id: 1, low: 0 });
    expect(wrote.announced).toEqual([{ table: STOCK, pk: { id: 1 }, was: { low: 0 }, changed: ['low'] }]);
  });

  it('of a row the save made start from its totals of no rows', () => {
    const posting = call({ announced: [{ table: STOCK, pk: { id: 1 }, was: { left: 3 }, changed: ['left'] }] });
    expect(toldByPostings([move(1, { left: null }, { made: true, unfed: { left: 0 } })], [posting])).toEqual([]);
    expect(posting.announced![0]!.was).toEqual({ left: 0 });
  });
});
