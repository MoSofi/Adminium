// SPDX-License-Identifier: MIT
/**
 * A REFUND WHOSE ANSWER WAS LOST, ASKED AGAIN.
 *
 * It may have been made. A payment service knows a request it has seen by its
 * key, so asking again with the same key is safe, but only as long as the
 * service remembers it: Stripe promises 24 hours. After that the same key is a
 * new request, and the money goes back twice.
 *
 *   - Up to 20 hours after it was first asked: again, with the same key.
 *   - In the hour after that: not at all. Another server may still wait for the
 *     answer of a request it sent in time.
 *   - Later the service is asked what it gave back of the payment in all
 *     (`refundedOf`). A sum with this refund in it: done. One that every other
 *     refund explains: this one never became a refund, and it is asked under a
 *     new key. Anything else, and a service that cannot say, is a person's
 *     ("Refund owed"), who looks at the service first.
 *
 * The time counts from the first asking (`RefundRow.sentAt`), however often it
 * was asked since, and from the day the row was made for one from before that
 * was kept. It counts the same where nothing went out, because the service
 * could not be asked (its add-on is not loaded yet after a restart, or switched
 * off): somebody who sees a refund stuck for a day gives it back at the service
 * by hand. The row keeps that (`RefundRow.unsent`) for the person who looks. A
 * store put back from a backup says the same. This server's clock alone is not
 * believed: it may have been set back, and an old request would look new. The
 * service's own clock is read right before (`clock.ts`), and a request from
 * the future is an old one.
 *
 * A charge sent to a card reader goes by the same ages (`reader-charges.ts`).
 */
import { addAmounts, compareAmounts, sameAmount, type ProviderError, type RefundedTotal } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { sumAmounts, type PaymentAttempt, type RefundRow } from '@adminium/meta';

import { neverAnswered, stands } from './still-owed.js';

const HOUR_MS = 60 * 60_000;

/** How long a request is asked again with the key it was first asked with. */
export const SAME_KEY_MS = 20 * HOUR_MS;
/** From then on nobody waits any more for an answer to it. */
export const NO_ANSWER_COMES_MS = 21 * HOUR_MS;
/** A request this far ahead of the clock is one of two clocks that differ a little; further, the time says nothing. */
export const AHEAD_MS = HOUR_MS;
/** How long a service that is there and does not answer is waited for, before a person is told. */
export const WAITED_FOR_MS = 72 * HOUR_MS;

/** When a refund was first asked under the key it is asked with now. */
export const firstAsked = (refund: Pick<RefundRow, 'sentAt' | 'createdAt'>): number => refund.sentAt ?? refund.createdAt;

/**
 * What may be done with a request whose answer was lost, by its age: the same key again, nothing yet, or the service is
 * asked first. One that never went out has no answer to wait for.
 */
export function byItsAge(refund: Pick<RefundRow, 'sentAt' | 'createdAt' | 'unsent'>, at: number): 'same-key' | 'wait' | 'ask-first' {
  const age = at - firstAsked(refund);
  if (age < -AHEAD_MS) return 'ask-first';
  return age <= SAME_KEY_MS ? 'same-key' : age <= NO_ANSWER_COMES_MS && !refund.unsent ? 'wait' : 'ask-first';
}

/**
 * Whether a refund went out, by what the service gave back of its payment in
 * all. `rows`: every refund of the payment, as they stand at the service now.
 */
export function howItWent(attempt: PaymentAttempt, own: RefundRow, rows: readonly RefundRow[], said: RefundedTotal | ProviderError | null): 'made' | 'not-made' | 'unclear' {
  const currency = attempt.takenCurrency ?? attempt.currency;
  if (said === null || !said.ok || said.currency !== currency || own.currency !== currency) return 'unclear';
  // The bank's money, and money the service named that nobody could say what for: neither is told apart in a sum.
  if ((attempt.dispute !== null && attempt.dispute.outcome !== 'won') || attempt.owedGiven.some((one) => one.how === 'service')) return 'unclear';
  const others = rows.filter((row) => row.id !== own.id);
  const known = others.filter((row) => stands(row) && row.state !== 'requested');
  if (known.some((row) => row.currency !== currency || row.source === 'dispute' || row.providerRefundId === null)) return 'unclear';
  const sum = sumAmounts(known.map((row) => row.amount));
  if (compareAmounts(said.amount, sum) === 0) {
    // One of the same sum made at the service since may be this very one, heard of by its event.
    return known.some((row) => row.source === 'provider' && row.createdAt >= own.createdAt && sameAmount(row.amount, own.amount)) ? 'unclear' : 'not-made';
  }
  // Another one without an answer may be what the sum holds.
  if (others.some((row) => row.state === 'requested' || neverAnswered(row))) return 'unclear';
  const withIt = addAmounts(sum, own.amount, currencyScale(currency));
  return withIt !== null && compareAmounts(said.amount, withIt) === 0 ? 'made' : 'unclear';
}
