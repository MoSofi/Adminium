// SPDX-License-Identifier: MIT
/**
 * What each credit note takes back of its invoice, by tax rate, and what they
 * leave of it. Whole minor units, and no reading or writing here.
 *
 * A note without a rate takes its amount back of the whole invoice: every rate
 * gives its part, as the invoice is divided. A note with one takes it back of
 * that rate alone. The last note takes all that is left of what it takes from,
 * so an invoice that is credited in full comes to nothing at every rate. An
 * add-on that draws the note works its tax out the same way, so the paper and
 * the books say one and the same.
 */
import { share } from './figures.js';

export interface CreditedLine {
  /** `<app>:sales.<hundredths of a percent>`, `<app>:exempt`, `<app>:reverse-charge` or `rounding`. */
  line: string;
  net: number;
  tax: number;
}

export interface CreditNote {
  key: string;
  amount: number;
  /** The one rate it takes back, in hundredths of a percent; null: as the invoice is divided. */
  rate: number | null;
}

const gross = (lines: readonly { net: number; tax: number }[]): number => lines.reduce((sum, one) => sum + one.net + one.tax, 0);

/** Whether a line of the invoice is one of this rate: what is sold without tax is of the rate 0. */
const isOf = (rate: number) => {
  const names = [`sales.${String(rate)}`, ...(rate === 0 ? ['exempt', 'reverse-charge'] : [])];
  return ({ line }: { line: string }): boolean => names.includes(line.slice(line.lastIndexOf(':') + 1));
};

/** Each line's part between two amounts of a whole, both counted from its start. */
function between<L extends { net: number; tax: number }>(lines: readonly L[], whole: number, from: number, to: number): L[] {
  const upTo = (of: L, amount: number): [number, number] => {
    const all = share(of.net + of.tax, amount, whole);
    const tax = share(of.tax, amount, whole);
    return [all - tax, tax];
  };
  const out = lines.map((one) => {
    const [a, b] = [upTo(one, to), upTo(one, from)];
    return { ...one, net: a[0] - b[0], tax: a[1] - b[1] };
  });
  // Rounding each line by itself may leave a coin: the largest line takes it.
  const largest = [...out].sort((a, b) => Math.abs(b.net) - Math.abs(a.net))[0];
  if (largest !== undefined) largest.net += to - from - gross(out);
  return out;
}

const less = <L extends { net: number; tax: number }>(lines: readonly L[], taken: readonly { net: number; tax: number }[]): L[] =>
  lines.map((one, n) => ({ ...one, net: one.net - (taken[n]?.net ?? 0), tax: one.tax - (taken[n]?.tax ?? 0) }));

/** One note's lines, in the invoice's own order; or, for null, what every note left of it. `notes`: in the order they were written. */
export function creditedLines<L extends CreditedLine>(lines: readonly L[], total: number, notes: readonly CreditNote[], key: string | null): L[] {
  // The invoice as the last note of one rate left it, and what notes of no rate took of that since.
  let base = [...lines];
  let whole = total;
  let before = 0;
  let left = base;
  for (const note of notes) {
    let took: L[];
    if (note.rate === null) {
      took = between(base, whole, before, before + note.amount);
      before += note.amount;
    } else {
      const ofRate = isOf(note.rate);
      const [mine, others] = [left.map((one) => (ofRate(one) ? one : { ...one, net: 0, tax: 0 })), left.map((one) => (ofRate(one) ? { ...one, net: 0, tax: 0 } : one))];
      const there = gross(mine);
      // More than there is of the rate: the rest is of what else there is.
      const most = Math.min(note.amount, Math.max(there, 0));
      const [first, rest] = [between(mine, there, 0, most), between(others, gross(others), 0, note.amount - most)];
      took = first.map((one, n) => ({ ...one, net: one.net + rest[n]!.net, tax: one.tax + rest[n]!.tax }));
    }
    if (note.key === key) return took;
    left = less(left, took);
    if (note.rate !== null) [base, whole, before] = [left, gross(left), 0];
  }
  return key === null ? between(base, whole, before, whole) : between(base, whole, before, before);
}
