// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { figureTableOf } from './figure-file.js';

const words = {
  period: 'Period', value: 'Value', prior: 'Period before', category: 'Category', share: 'Share', row: 'Row', from: 'From', to: 'To',
  min: 'Lowest', q1: 'Lower quarter', median: 'Middle', q3: 'Upper quarter', max: 'Highest', open: 'Open', high: 'High', low: 'Low', close: 'Close', place: 'Place',
};

describe('a figure as a table to download', () => {
  it('keeps the figures as plain numbers and the periods as dates', () => {
    const table = figureTableOf({ points: [{ t: '2026-11-01T00:00:00.000Z', v: 1234.5 }, { t: '2026-12-01T00:00:00.000Z', v: 99 }] }, 'Sales', words);
    expect(table?.rows).toEqual([
      ['2026-11-01T00:00:00.000Z', '1234.5'],
      ['2026-12-01T00:00:00.000Z', '99'],
    ]);
    expect(table?.numeric).toEqual([false, true]);
  });

  it('writes a single number as one row, with the period before when it has one', () => {
    expect(figureTableOf({ value: 312 }, 'Orders', words)).toEqual({ headers: ['Orders'], rows: [['312']], numeric: [true] });
    expect(figureTableOf({ value: 312, prior: 289 }, 'Orders', words)).toEqual({ headers: ['Orders', 'Period before'], rows: [['312', '289']], numeric: [true, true] });
  });

  it('has nothing to write for an answer that is no figure', () => {
    expect(figureTableOf('text', 'x', words)).toBeNull();
    expect(figureTableOf({ rows: [] }, 'x', words)).toBeNull();
  });
});
