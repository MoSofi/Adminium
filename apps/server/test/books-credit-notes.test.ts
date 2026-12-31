// SPDX-License-Identifier: MIT
/** What a credit note takes back of an invoice of several tax rates, and what is left of it for the last one. */
import { describe, expect, it } from 'vitest';

import { creditedLines, type CreditNote } from '../src/books/takings/credits.js';

/** 100.00 at 19 %, 200.00 at 7 %, and 50.00 exempt: 383.00 in all. */
const LINES = [
  { line: 'shop:exempt', net: 5000, tax: 0 },
  { line: 'shop:sales.1900', net: 10_000, tax: 1900 },
  { line: 'shop:sales.700', net: 20_000, tax: 1400 },
];
const TOTAL = 38_300;
const note = (key: string, amount: number, rate: number | null = null): CreditNote => ({ key, amount, rate });
const taken = (notes: readonly CreditNote[], key: string | null) => Object.fromEntries(creditedLines(LINES, TOTAL, notes, key).filter((one) => one.net !== 0 || one.tax !== 0).map((one) => [one.line.slice(5), [one.net, one.tax]]));

describe('a credit note of an invoice with several rates', () => {
  it('takes its amount back of the one rate it names', () => {
    expect(taken([note('1', 2140, 700)], '1')).toEqual({ 'sales.700': [2000, 140] });
    expect(taken([note('1', 1500, 0)], '1')).toEqual({ exempt: [1500, 0] });
  });

  it('is divided as the invoice is where it names none', () => {
    expect(taken([note('1', 3830)], '1')).toEqual({ exempt: [500, 0], 'sales.1900': [1000, 190], 'sales.700': [2000, 140] });
  });

  it('leaves the rest to the next, whichever way each is written', () => {
    const notes = [note('1', 3830), note('2', 2140, 700), note('3', 10_710, 1900), note('4', 999)];
    // The second rate is used up by the third note, so the fourth finds the two others alone.
    expect(taken(notes, '3')).toEqual({ 'sales.1900': [9000, 1710] });
    expect(Object.keys(taken(notes, '4')).sort()).toEqual(['exempt', 'sales.700']);
    const sums = new Map(LINES.map((one) => [one.line.slice(5), [0, 0]]));
    for (const key of ['1', '2', '3', '4', null]) {
      for (const [line, [net, tax]] of Object.entries(taken(notes, key))) sums.set(line, [sums.get(line)![0]! + net!, sums.get(line)![1]! + tax!]);
    }
    expect(Object.fromEntries(sums)).toEqual({ exempt: [5000, 0], 'sales.1900': [10_000, 1900], 'sales.700': [20_000, 1400] });
  });

  it('comes to its amount to the coin, and the last one to all that is left', () => {
    const notes = [note('1', 333, 700), note('2', 1001), note('3', 777, 1900), note('4', 5)];
    const sum = (key: string | null): number => Object.values(taken(notes, key)).reduce((all, [net, tax]) => all + net! + tax!, 0);
    expect(notes.map((one) => sum(one.key))).toEqual([333, 1001, 777, 5]);
    expect(sum(null)).toBe(TOTAL - 333 - 1001 - 777 - 5);
    expect(taken([...notes, note('5', TOTAL - 2116)], null)).toEqual({});
  });

  it('takes of the others what a rate does not have', () => {
    const over = taken([note('1', 12_000, 1900)], '1');
    expect(over['sales.1900']).toEqual([10_000, 1900]);
    expect(Object.values(over).reduce((all, [net, tax]) => all + net! + tax!, 0)).toBe(12_000);
  });

  it('is what it always was where no note names a rate', () => {
    // Cumulative: three thirds of an amount that does not divide leave nothing.
    const notes = [note('1', 12_767), note('2', 12_767), note('3', 12_766)];
    expect(['1', '2', '3'].map((key) => taken(notes, key))).toEqual([
      { exempt: [1667, 0], 'sales.1900': [3334, 633], 'sales.700': [6666, 467] },
      { exempt: [1666, 0], 'sales.1900': [3333, 634], 'sales.700': [6668, 466] },
      { exempt: [1667, 0], 'sales.1900': [3333, 633], 'sales.700': [6666, 467] },
    ]);
    expect(taken(notes, null)).toEqual({});
  });
});
