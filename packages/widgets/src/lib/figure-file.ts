// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A figure's answer as a table to download (its ⋯ › Download › CSV or Excel): the same rows its "Show data" table
 * shows, but the figures as plain numbers and the periods as ISO dates, so a spreadsheet can count with them. A single
 * number (a stat card) is one row: its value, and the period before when it carries one.
 */
import { chartTableOf, type ChartTable, type ChartTableWords } from './chart-table.js';
import { asMetricDelta } from './shapes.js';

const plain = (value: number): string => String(value);

export function figureTableOf(data: unknown, title: string, words: ChartTableWords): ChartTable | null {
  const table = chartTableOf(data, { words, number: plain, money: plain, percent: plain, period: (iso) => iso });
  if (table !== null && table.rows.length > 0) return table;
  const metric = asMetricDelta(data);
  if (metric === null) return null;
  const value = metric.value;
  const before = metric.prior ?? null;
  return before === null
    ? { headers: [title], rows: [[plain(value)]], numeric: [true] }
    : { headers: [title, words.prior], rows: [[plain(value), plain(before)]], numeric: [true, true] };
}
