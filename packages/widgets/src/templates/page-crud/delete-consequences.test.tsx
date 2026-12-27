// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/** What a delete also touches, as people read it: the tables' names, whole counts, and by which column when a table is there twice. */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DeleteConsequences, referenceNames } from './DeleteConsequences.js';

afterEach(cleanup);

const one = (table: string, column: string, count: number, label?: string) => ({ relationId: `${table}.${column}`, table, column, count, ...(label === undefined ? {} : { label }) });

describe('what a delete also touches', () => {
  it('names each table as people know it', () => {
    expect(referenceNames([one('main.stock_po_lines', 'po_id', 2, 'Order lines'), one('main.stock_receipts', 'po_id', 0)])).toEqual(['Order lines', 'Stock receipts']);
  });

  it('says by which column when a table points at the row twice', () => {
    expect(referenceNames([one('public.jobs', 'customer_id', 2, 'Jobs'), one('public.jobs', 'paid_by_id', 1, 'Jobs')])).toEqual(['Jobs (Customer)', 'Jobs (Paid by)']);
  });

  it('never cuts the count off, and lets a long name go on in the next line', () => {
    render(<DeleteConsequences references={[one('main.stock_messages', 'po_id', 0, 'Messages from suppliers')]} />);
    expect(screen.getByText('0 rows').closest('[data-part="key-value-row"] > span')!.className).toContain('whitespace-nowrap');
    expect(screen.getByText('Messages from suppliers').className).toContain('overflow-wrap:anywhere');
    expect(document.body.textContent).not.toContain('po_id');
  });
});
