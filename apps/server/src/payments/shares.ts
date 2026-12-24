// SPDX-License-Identifier: MIT
/**
 * ONE SUM TO GIVE BACK, TAKEN APART over the online payments of a record: a
 * withdrawal's (`withdrawals.ts`), or a part of the money after a move
 * (`refund-moves.ts`). First where it is marked owed already, so all the marks
 * together never say more than is owed; then the newest payment, as far as
 * each goes (`still-owed.ts`). Every refund that stands and was made since it
 * became due counts towards it, on whichever of them, and so does what a
 * person ticked off as paid another way.
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { paymentAttemptsRepo, sumAmounts, type MetaDb, type PayableRef, type PaymentAttempt } from '@adminium/meta';

import { isMarked, markedSince, openMark, smaller } from './owed.js';
import { owedLeft, owedOf } from './still-owed.js';

/** Its online payments that were taken and are on record, the newest first. */
export const paidOnline = async (meta: MetaDb, ref: PayableRef): Promise<PaymentAttempt[]> => (await onRecord(meta, ref)).filter((attempt) => attempt.paymentRef !== null);

/** The same with those the service gave no reference for: it cannot be asked for their money, and a person gives it. */
const onRecord = async (meta: MetaDb, ref: PayableRef): Promise<PaymentAttempt[]> => (await paymentAttemptsRepo(meta).forPayable(ref, 50)).filter((attempt) => attempt.state === 'recorded');

/** What the marks "Refund owed" that nobody saw to, set since it became due, still say of each payment. */
export async function openMarks(meta: MetaDb, attempts: readonly PaymentAttempt[], since: number): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const attempt of attempts) {
    if (openMark(attempt) === null || attempt.flaggedAt === null || attempt.flaggedAt < since) continue;
    const left = await owedLeft(meta, attempt);
    if (left !== null) out.set(attempt.id, left);
  }
  return out;
}

/** What one online payment of a purchase is still to give back. */
export interface Share {
  attempt: PaymentAttempt;
  amount: string;
  asks: boolean;
  /** The service named money it gave back that nobody heard of: a person looks. */
  unsure: boolean;
}

/** A sum due back of a record as a whole, and since when. */
export interface SumOwed {
  /** Decimal text in the currency's own places. */
  amount: string;
  since: number;
  /** The keys of the refunds that stood then, all of them a part of the sum (`DueBack.earlier`). */
  earlier?: readonly string[] | undefined;
}

/**
 * What is still to give back of it on each payment. `asks`: the service may
 * be asked for this part by itself. Not where it was asked already, and
 * nowhere once one of the payments was marked "Refund owed" for a person, or
 * its service named money nobody heard of. `keyOf`: the key Adminium's own
 * refund of it has on a payment. `left`: what none of them can give.
 * `unnamed`: also from payments without a reference of the service, last.
 */
export async function sharesOf(meta: MetaDb, ref: PayableRef, owed: SumOwed, keyOf: (attempt: PaymentAttempt) => string, unnamed = false): Promise<{ parts: Share[]; left: string }> {
  const attempts = await paidOnline(meta, ref);
  if (unnamed) attempts.push(...(await onRecord(meta, ref)).filter((attempt) => attempt.paymentRef === null && attempt.takenAmount !== null));
  const first = attempts[0];
  const whole = owed.amount;
  if (first === undefined || compareAmounts(whole, '0') !== 1) return { parts: [], left: whole };
  const scale = currencyScale(first.takenCurrency ?? first.currency);
  const less = (from: string, what: string): string => subtractAmounts(from, what, scale) ?? '0';
  /** What each payment gave of it since, and has left. */
  const each = await Promise.all(
    attempts.map(async (attempt) => {
      const { left, unsure } = await owedOf(meta, attempt, { amount: whole, since: owed.since, key: '', earlier: owed.earlier });
      const { amount: room, own } = await owedOf(meta, attempt, { amount: null, since: null, key: keyOf(attempt) });
      return { attempt, given: less(whole, left), room, own, unsure };
    }),
  );
  let left = less(whole, sumAmounts(each.map((one) => one.given)));
  const marks = await openMarks(meta, attempts, owed.since);
  const by = new Map<string, string>();
  const take = (id: string, most: string): void => {
    const part = smaller(left, most);
    by.set(id, sumAmounts([by.get(id) ?? '0', part]));
    left = less(left, part);
  };
  for (const { attempt, room } of each) if (marks.has(attempt.id)) take(attempt.id, smaller(marks.get(attempt.id)!, room));
  for (const { attempt, room } of each) take(attempt.id, less(room, by.get(attempt.id) ?? '0'));
  const marked = attempts.some((attempt) => markedSince(attempt, owed.since) || isMarked(attempt));
  const unsure = each.some((one) => one.unsure);
  const shares = each.flatMap(({ attempt, own }) => {
    const amount = subtractAmounts(by.get(attempt.id)!, '0', scale) ?? '0';
    return compareAmounts(amount, '0') === 1 ? [{ attempt, amount, asks: !marked && !unsure && own === null, unsure }] : [];
  });
  return { parts: shares, left };
}

