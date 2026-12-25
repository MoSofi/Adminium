// SPDX-License-Identifier: MIT
/** The links an app's totals go over, and which of them the manifest gives no index to. */
import { describe, expect, it } from 'vitest';

import { totalLinksWithoutIndex, type Manifest } from '../src/index.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const link = (more: Record<string, unknown> = {}) => ({ ref: 'bill_id', type: 'fk', references: 'bills', ...more });
const total = (ref: string, from: string) => ({ ref, type: 'decimal', scale: 2, rules: { rollup: { from, via: 'bill_id', sum: 'amount' } } });
const app = (lines: Record<string, unknown>): Manifest =>
  ({ kind: 'app', requiredSchema: { tables: [{ ref: 'bills', columns: [id, total('owed', 'lines'), total('again', 'lines')] }, { ref: 'lines', columns: [id, link(), { ref: 'amount', type: 'decimal', scale: 2 }], ...lines }] } }) as unknown as Manifest;

describe('the links totals go over', () => {
  it('one without an index is named once, with every total over it', () => {
    expect(totalLinksWithoutIndex(app({}))).toEqual([{ table: 'lines', column: 'bill_id', totals: ['bills.owed', 'bills.again'] }]);
  });

  it.each([
    ['an index of its own', { columns: [id, link({ index: true })] }],
    ['a unique column', { columns: [id, link({ unique: true })] }],
    ['the key', { columns: [link({ role: 'pk' })] }],
    ['an index that begins with it', { indexes: [['bill_id', 'amount']] }],
    ['a unique set that begins with it', { unique: [['bill_id', 'amount']] }],
  ])('%s carries it', (_, lines) => {
    expect(totalLinksWithoutIndex(app(lines))).toEqual([]);
  });

  it('an index that only holds it further on does not', () => {
    expect(totalLinksWithoutIndex(app({ indexes: [['amount', 'bill_id']] }))).toHaveLength(1);
  });

  it('a manifest with no tables, and a total over a table that is not there, have none', () => {
    expect(totalLinksWithoutIndex({ kind: 'app' } as unknown as Manifest)).toEqual([]);
    expect(totalLinksWithoutIndex(app({ ref: 'others' }))).toEqual([]);
  });
});
