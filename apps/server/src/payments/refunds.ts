// SPDX-License-Identifier: MIT
/**
 * Refunds, and the disputes a payment service tells of.
 *
 * ─── A REFUND ASKED IN ADMINIUM ────────────────────────────────────────────
 *
 * A person who may refund confirms an amount (step 2 of the dialog), with a
 * key their screen minted at that step. The key is bound to the payment and
 * the amount: the same key again is the same refund (a double click, a lost
 * answer), never a second one; the same key for another amount is refused.
 *
 *   1. What may still be refunded is the money taken less every refund not
 *      failed or cancelled. It is held on the attempt as one compare-and-set
 *      (`refundCommitted`), so two people refunding at once can never promise
 *      back more than was taken.
 *   2. The refund row is made (`requested`), then the provider is asked with
 *      the key. A provider that cannot be reached leaves it `requested`: the
 *      refund job asks again later with the same key.
 *   3. Its answer moves the row: done, pending, waiting for the customer,
 *      failed (with the provider's words), cancelled. A failed or cancelled
 *      refund gives back what it held. A refund done, then failed (a closed
 *      card), is taken back out of the record.
 *
 * Refused before the provider is asked: money not taken, still waiting for
 * the bank, disputed, refunded in full, more than is left. The provider's
 * own refusals (a method that cannot be refunded online, a window passed)
 * come back in its words. Only such a refusal fails a refund: any other
 * answer (the service down, its key refused, an answer outside its contract)
 * leaves it `requested`, and it is asked again with the same key. Two asks of
 * one refund at once are one ask. A service remembers a key for a day or so:
 * a request older than that is not simply sent again (`refund-again.ts`).
 *
 * ─── THE RECORD FOLLOWS ────────────────────────────────────────────────────
 *
 * What stands refunded on a payment is the sum of its refunds done. It is
 * written to where the payment was recorded: a payment Adminium keeps, or the
 * record's own payments table when that keeps refunds (an invoice table's
 * `refunded_amount`; a mapped "refunded" column). The total is written, not an
 * increment, so a repeat or a race writes the same thing. The balance then
 * reopens by itself. A table that keeps no refunds keeps the refund in
 * Adminium only: the record's balance is left to the table's own rules. A
 * record's status changes only through its "refunded in full" rule (and
 * back to its "paid" one when a refund fails afterwards). A pay link is never
 * revived: the old one stays retired. An invoice on the invoice shape's third
 * version never reopens: its `paid` counts what was taken, and each refund
 * done is written as a credit note beside it (`credit-notes.ts`).
 *
 * Only a live payment writes to the shop's tables: a test or demo refund is
 * kept in Adminium alone, like the payment it refunds. A refund made before
 * its payment was written down follows once it is. Refunds never stand above
 * what was paid on the record: past it, the record shows what was paid as
 * refunded, and the refund is flagged. A write that fails (the database
 * away, a rule refusing) never undoes the refund the provider made: it is
 * flagged and tried again until it lands; a payment row since deleted is
 * flagged for a person.
 *
 * ─── A REFUND MADE AT THE PROVIDER ─────────────────────────────────────────
 *
 * A refund event about a payment Adminium recorded, for a refund Adminium
 * did not ask for, is asked of the provider and recorded as made there
 * (source `provider`): the record follows the same way, and it is flagged in
 * Activity for a person to look at. Its amount is read in the currency's own
 * decimals; one in another currency than was paid is kept and flagged, never
 * written. An event about a refund asked here whose answer was lost (the
 * same payment, the same amount, still waiting for its id) is that refund,
 * not one made there.
 *
 * ─── DISPUTES ──────────────────────────────────────────────────────────────
 *
 * A dispute event marks the payment disputed (and, later, closed). Events
 * arrive in any order: each moves only what is older than itself, an update
 * after the close reopens nothing, and only a new dispute after a close opens
 * one again. The deadline is read in the provider's own dashboard.
 *
 * A provider that says how it ended (`PaymentEvent.dispute`) is believed:
 *   - won: remembered, and said so; nothing else moves;
 *   - lost: the customer's bank took the money back. That is a refund in all
 *     but name, recorded as one (source `dispute`, done, the amount disputed,
 *     else what was taken): the record follows it like any refund (a live
 *     payment's balance reopens), Refund… may give only what is left, and it
 *     is flagged in Activity for a person to look at. Once per dispute;
 *   - closed with no outcome said: closed, its outcome in the dashboard.
 * Short of a lost dispute, a dispute never changes the record by itself. A
 * lost dispute the provider later says was won (PayPal reverses a capture
 * when a chargeback is filed, before the bank decides) is undone the way a
 * refund done and then failed is: its row fails, what it held is given back,
 * and the record follows.
 *
 * A dispute starts when the provider opened it (`PaymentDispute.openedAt`),
 * else at the first event heard about it. Money given back since it started
 * (a refund made in the provider's dashboard, or asked here, to settle it) is
 * the money a lost dispute returns: it is counted once, whichever is heard
 * first, even when the close is the first event heard.
 *
 * ─── ONE WRITER OF AN ATTEMPT'S REFUND ROWS ────────────────────────────────
 *
 * A refund event (the refund job) and a dispute event (the webhook) can
 * arrive within a second of each other about the same money. Each reads the
 * attempt's refunds, decides, then makes a row: two of them interleaved would
 * each miss the other's row and count the money twice. So every decision that
 * reads the rows and makes one (a refund made at the provider, a lost
 * dispute, a won dispute undone) runs as the attempt's one writer: queued in
 * this process first (no connection is taken while it waits), then inside a
 * transaction holding the attempt's row (`paymentAttemptsRepo.holding`), so a
 * second server process waits on the database until the first commits and
 * then reads what it made. What that does not cover: a SQLite meta store
 * shared by two processes waits only as long as SQLite's busy timeout.
 */
import {
  addAmounts,
  compareAmounts,
  DEMO_PAYMENT_KEY,
  isProviderError,
  providerError,
  sameAmount,
  subtractAmounts,
  type PaymentDispute,
  type PaymentMode,
  type PaymentProvider,
  type ProviderError,
  type RefundReason,
  type RefundState,
} from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import {
  FOLLOWED_REFUND_PROBLEMS,
  isDuplicateKeyError,
  keptPaymentsRepo,
  payableProfilesRepo,
  paymentAttemptsRepo,
  paymentEventsRepo,
  REFUND_NO_ANSWER,
  REFUND_NOT_SENT,
  refundsRepo,
  sumAmounts,
  type AppRefundRow,
  type MetaDb,
  type DisputeOutcome,
  type PaymentAttempt,
  type RefundRow,
  type RefundRowState,
} from '@adminium/meta';
import { z } from 'zod';

import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import type { JobRegistry } from '../jobs/registry.js';
import { enqueueAppRefund, refundsKeptInApp } from './app-refund-queue.js';
import { noticeMoney, owedToldAt, providerName, tellPaymentManagers, type NoticeDeps } from './notices.js';
import { exactAmount, resolvePayable, type PayableSources } from './payables.js';
import type { ProviderLookup } from './providers.js';
import type { SubscriptionLookup } from './subscription-providers.js';
import type { TerminalLookup } from './terminals.js';
import { followDocumentStatus } from './document-status.js';
import { writeCreditNotes } from './credit-notes.js';
import { disputeKeyOf, isOfDispute, moreKeyOf } from './dispute-rows.js';
import { clockJustRead, serviceTime } from './clock.js';
import { writeMoneyEvents } from './money-events.js';
import { byItsAge, firstAsked, howItWent, WAITED_FOR_MS } from './refund-again.js';
import { refundOverLimit, writeRefunded, writesShop, type RefundLimit } from './refund-limit.js';
import type { RecordDeps } from './record-deps.js';
import { saidForLog } from './said.js';
import { clearOwed, givenOtherwise, heardOf, lookAgain, markUnanswered, namedLess, neverAnswered, neverSent, othersLookedAt, owedLeft, REFUND_OWED, refundableOf, saidAt, stands, type RefundsSaid } from './still-owed.js';
import { noteKeyRefused } from './services.js';
import { VisitorMap } from '../demo/per-visitor.js';

export { clearOwed, owedLeft, refundableOf } from './still-owed.js';

export const PAYMENTS_REFUND_JOB = 'payments.refund';
export const PAYMENTS_REFUND_MAX_ATTEMPTS = 20;
/** A refund still on its way is asked about again after this long. */
export const REFUND_ASK_AFTER_MS = 10 * 60_000;

/** What makes the record follow its refunds: the record job has it too. */
export type FollowDeps = Pick<RecordDeps, 'meta' | 'sources' | 'writes' | 'app' | 'log' | 'now' | 'onMoneyMoved'>;

export interface RefundDeps extends Pick<RecordDeps, 'writes' | 'app' | 'log' | 'onMoneyMoved'> {
  meta: MetaDb;
  sources: PayableSources;
  providerFor: (key: string, mode: PaymentMode) => Promise<ProviderLookup>;
  enqueue?: (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown>;
  notices?: NoticeDeps;
  /** The card reader service a reader payment was taken by: its refunds go back through it (`card-terminal@1`). */
  terminalFor?: (key: string, mode: PaymentMode) => Promise<TerminalLookup>;
  /** The recurring half a membership's period was charged by: its refunds go back through it. */
  subscriptionFor?: (key: string, mode: PaymentMode) => Promise<SubscriptionLookup>;
  now?: () => number;
  /** Whoever asks tells by itself that a refund refused at once is owed: it is not told as a failed one too. */
  refusalTold?: boolean;
}

/** What gives a refund back, and says what it gave. */
type Refunder = Pick<PaymentProvider, 'refund' | 'refundStatus' | 'refundedOf' | 'checkCredentials'>;

/**
 * The service that gives a refund back: a reader payment's card reader
 * service when there is one (a reader-only add-on has no pay page), a
 * membership period's recurring half, else the payment service. Each answers
 * `refund` and `refundStatus` the same way.
 */
async function refunderFor(deps: Pick<RefundDeps, 'meta' | 'providerFor' | 'terminalFor' | 'subscriptionFor'>, refund: Pick<RefundRow, 'provider' | 'mode' | 'attemptId'>): Promise<{ ok: true; refunder: Refunder } | { ok: false }> {
  const attempt = refund.attemptId === null ? null : await paymentAttemptsRepo(deps.meta).byId(refund.attemptId);
  if (attempt?.reader != null && deps.terminalFor !== undefined) {
    const terminal = await deps.terminalFor(refund.provider, refund.mode as PaymentMode);
    return terminal.ok ? { ok: true, refunder: terminal.terminal } : { ok: false };
  }
  if (attempt?.subscription === true && deps.subscriptionFor !== undefined) {
    const recurring = await deps.subscriptionFor(refund.provider, refund.mode as PaymentMode);
    return recurring.ok ? { ok: true, refunder: recurring.provider } : { ok: false };
  }
  const lookup = await deps.providerFor(refund.provider, refund.mode as PaymentMode);
  return lookup.ok ? { ok: true, refunder: lookup.provider } : { ok: false };
}

/** What a person is told who refunds a payment while its service is not there. */
export const SERVICE_AWAY: RefundRefusal = { code: 'SERVICE_AWAY', message: 'The payment service cannot be asked now: its add-on is switched off or not loaded yet. Nothing was sent. Try again once it is there.' };

/** Whether the service that would give a payment back is there now. */
export const serviceThere = async (deps: Pick<RefundDeps, 'meta' | 'providerFor' | 'terminalFor' | 'subscriptionFor'>, attempt: Pick<PaymentAttempt, 'id' | 'provider' | 'mode'>): Promise<boolean> =>
  (await refunderFor(deps, { provider: attempt.provider, mode: attempt.mode, attemptId: attempt.id })).ok;

/** Why a refund cannot be asked now. */
export const REFUND_REFUSALS = ['NOT_TAKEN', 'PROCESSING', 'DISPUTED', 'FULLY_REFUNDED', 'MORE_THAN_REFUNDABLE', 'AMOUNT', 'KEY_REUSED', 'BUSY', 'CHANGED', 'OWED_GIVEN', 'NOT_ONLINE', 'IN_APP', 'OVER_LIMIT', 'SERVICE_AWAY'] as const;
export type RefundRefusalCode = (typeof REFUND_REFUSALS)[number];

export interface RefundRefusal {
  code: RefundRefusalCode;
  message: string;
  /** `OVER_LIMIT`: what was paid, what went back already and what still fits, by the app's own count. */
  limit?: RefundLimit;
}

/** The states in which money was taken and may be refunded. */
const TAKEN_STATES: ReadonlySet<string> = new Set(['succeeded', 'recording', 'recorded', 'record_refused']);

/**
 * Asks the payment service what it gave back of a payment so far, before
 * money that became owed a while ago is sent by itself. What it gave and was
 * not heard of here is written down (`still-owed.ts`); what it names no more
 * comes off again.
 * `unknown`: the service does not say, or a refund here has no answer yet.
 */
export async function refundsSaid(deps: Pick<RefundDeps, 'meta' | 'providerFor' | 'terminalFor' | 'subscriptionFor' | 'now'>, attemptId: string): Promise<RefundsSaid> {
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (attempt === null || attempt.paymentRef === null) return 'unknown';
  const lookup = await refunderFor(deps, { provider: attempt.provider, mode: attempt.mode, attemptId });
  if (!lookup.ok || lookup.refunder.refundedOf === undefined) return 'unknown';
  const said = await inTime(lookup.refunder.refundedOf(attempt.paymentRef));
  const currency = attempt.takenCurrency ?? attempt.currency;
  if (isProviderError(said) && said.retryable) return 'silent';
  if (isProviderError(said) || said.currency !== currency) return 'unknown';
  const outcome = await asAttemptWriter(deps.meta, attemptId, async (held, now): Promise<RefundsSaid> => {
    const rows = (await refundsRepo(held).forAttempt(attemptId)).filter((row) => row.source !== 'dispute' && row.currency === currency && stands(row));
    if (rows.some((row) => row.state === 'requested')) return 'unknown';
    const known = sumAmounts([...rows, ...now.owedGiven.filter((one) => one.how === 'service')].map((one) => one.amount));
    // It named more before: one of those failed. Asked anew, unless a refund here is one it does not know of.
    const less = subtractAmounts(known, said.amount, currencyScale(currency));
    if (less !== null && compareAmounts(less, '0') === 1) {
      await namedLess(held, now, less);
      return compareAmounts(sumAmounts(rows.map((one) => one.amount)), said.amount) === 1 ? 'unknown' : 'more';
    }
    const more = subtractAmounts(said.amount, known, currencyScale(currency));
    if (more === null) return 'unknown';
    if (compareAmounts(more, '0') !== 1) return 'known';
    await paymentAttemptsRepo(held).setOwedGiven(attemptId, [...now.owedGiven, { amount: more, at: nowOf(deps), how: 'service' }]);
    return 'more';
  });
  return outcome ?? 'unknown';
}

/** The same, asked once more where the service named something new. */
async function lastSaid(ask: () => Promise<RefundsSaid>): Promise<RefundsSaid> {
  for (let n = 0; n < 3; n += 1) {
    const said = await ask().catch(() => 'unknown' as const);
    if (said !== 'more') return said;
  }
  return 'unknown';
}

/** Whether all the service gave back of a payment is on record here now. */
export const refundsKnown = async (ask: () => Promise<RefundsSaid>): Promise<boolean> => (await lastSaid(ask)) === 'known';

/**
 * Whether money may be sent back by itself, the service asked first what it
 * gave back. One that cannot say: only what became owed just now (`late`
 * false). One that can and does not answer: throws, and the job asks it again
 * in a while; late, it is a person's.
 */
export async function mayGoByItself(ask: () => Promise<RefundsSaid>, late: boolean): Promise<boolean> {
  const said = await lastSaid(ask);
  if (said === 'silent' && !late) throw new Error('The payment service does not say now what it gave back.');
  return said === 'known' || !late;
}

/** How long a payment service has to say what it gave back, or how a refund stands: a silent one never holds up the queue. */
const SAYS_WITHIN_MS = 10_000;

/** The service's answer, or that it did not come in time. */
async function inTime<T>(answer: Promise<T | ProviderError>): Promise<T | ProviderError> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const over = new Promise<ProviderError>((resolve) => {
    timer = setTimeout(() => resolve(providerError('UNAVAILABLE', 'The payment service did not answer in time.', true)), SAYS_WITHIN_MS);
  });
  try {
    return await Promise.race([answer, over]);
  } finally {
    clearTimeout(timer);
  }
}

/** Why this attempt cannot be refunded at all now, or null. */
export function refundRefusalOf(attempt: PaymentAttempt): RefundRefusal | null {
  if (attempt.state === 'processing') return { code: 'PROCESSING', message: 'This payment is still waiting for the bank.' };
  if (!TAKEN_STATES.has(attempt.state) || attempt.paymentRef === null || attempt.takenAmount === null) return { code: 'NOT_TAKEN', message: 'No money was taken for this payment.' };
  if (attempt.dispute?.state === 'open') return { code: 'DISPUTED', message: `This payment is disputed. Answer it in ${providerName(attempt.provider)} first.` };
  if (refundableOf(attempt) === '0') {
    if (attempt.dispute?.outcome === 'lost') return { code: 'FULLY_REFUNDED', message: 'The dispute was lost: the customer already got this money back.' };
    return { code: 'FULLY_REFUNDED', message: 'This payment is fully refunded.' };
  }
  return null;
}

function nowOf(deps: { now?: () => number }): number {
  return (deps.now ?? Date.now)();
}

/** Turns in this process, by attempt: the next writer of an attempt's refund rows waits for the one before. */
const attemptTurns = new VisitorMap<string, Promise<unknown>>();

/** Runs `run` after everything before it in `turns` under the same id. */
export async function inTurn<T>(turns: Map<string, Promise<unknown>>, id: string, run: () => Promise<T>): Promise<T> {
  const mine = (turns.get(id) ?? Promise.resolve()).catch(() => undefined).then(run);
  turns.set(id, mine);
  try {
    return await mine;
  } finally {
    if (turns.get(id) === mine) turns.delete(id);
  }
}

/**
 * Runs `run` as the attempt's one writer of refund rows (see the header):
 * after every writer of it before in this process, and holding its row in the
 * database. `run` uses only the `held` store it is handed, and does nothing
 * slow (no provider call): the row stays held until it returns. Null when the
 * attempt is gone.
 */
export async function asAttemptWriter<T>(meta: MetaDb, attemptId: string, run: (held: MetaDb, attempt: PaymentAttempt) => Promise<T>): Promise<T | null> {
  return inTurn(attemptTurns, attemptId, () => paymentAttemptsRepo(meta).holding(attemptId, run));
}

// ─── Asking ─────────────────────────────────────────────────────────────────

export interface RefundRequest {
  attemptId: string;
  amount: string;
  reason: RefundReason;
  note: string | null;
  /** Minted by the screen at the confirm step; bound to (payment, amount). */
  key: string;
  requestedBy: string | null;
  /**
   * Asked for an app's own refund row (`app-refunds.ts`): who asked, and the row; or by a member withdrawing from their
   * membership (`member`, `memberWithdrawalRefund`). A refund asked in Adminium by staff otherwise.
   */
  source?: 'app' | 'auto' | 'member';
  appRow?: AppRefundRow;
  /**
   * Asked once more where the amount is held, with nobody else writing a refund of the payment: whether this amount is
   * still the one to give. False refuses it, and whoever asked works it out again.
   */
  still?: StillToGive | undefined;
  /** A person pressed Refund and waits for the answer: refused while the service is not there, and not kept for later. */
  pressed?: boolean | undefined;
  /** What the person who asks was looking at (the refund dialog). */
  seen?: RefundSeen | undefined;
}

/** Asked for by a person who saw what was left (`left`), and that it was owed (`owed`): given by somebody else meanwhile, it is not given again. */
export interface RefundSeen {
  left?: string | undefined;
  owed?: boolean | undefined;
}

/** Whether an amount worked out before is still the one to give. It uses only the `held` store it is handed. */
export type StillToGive = (held: MetaDb, attempt: PaymentAttempt, amount: string) => Promise<boolean>;

export type RefundAnswer = { ok: true; refund: RefundRow; fresh: boolean } | { ok: false; refusal: RefundRefusal };

/** Moves the attempt's refund hold by `delta` (negative gives back), as a compare-and-set, a few tries. */
async function moveHold(meta: MetaDb, attemptId: string, delta: string, at: number, beyondTaken = false): Promise<boolean> {
  const attempts = paymentAttemptsRepo(meta);
  for (let tries = 0; tries < 5; tries += 1) {
    const attempt = await attempts.byId(attemptId);
    if (attempt === null) return false;
    const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
    const next = delta.startsWith('-') ? subtractAmounts(attempt.refundCommitted, delta.slice(1), scale) : addAmounts(attempt.refundCommitted, delta, scale);
    if (next === null) return false;
    // Giving back never goes below nothing.
    const floored = compareAmounts(next, '0') === -1 ? '0' : next;
    if (await attempts.commitRefund(attemptId, attempt.refundCommitted, floored, at, beyondTaken || delta.startsWith('-'))) {
      if (!delta.startsWith('-')) await othersLookedAt(meta, attempt);
      return true;
    }
    // Moved by someone else, or past the money taken: read again; past it stays refused. What is given back never is.
    const again = await attempts.byId(attemptId);
    if (again === null || again.refundCommitted === attempt.refundCommitted) return false;
  }
  return false;
}

/**
 * A member's withdrawal from their membership within the legal period: its refund is the member's own,
 * recorded as such and shown as "Withdrawal by the member", never as a person on the staff.
 */
export async function memberWithdrawalRefund(deps: RefundDeps, input: { attemptId: string; amount: string; key: string }): Promise<RefundAnswer> {
  return await requestRefund(deps, { ...input, reason: 'requested_by_customer', note: 'Withdrawn within the legal period.', requestedBy: null, source: 'member' });
}

/** Why a refund worked out before is not asked: another one of the payment came between. */
export const SUM_CHANGED = 'Another refund of this payment came first, so another amount is to be given back now.';

/** Why a refund is not given to somebody who looked before another one was made. */
async function goneSince(meta: MetaDb, attempt: PaymentAttempt, seen: RefundSeen | undefined): Promise<RefundRefusal | null> {
  if (seen === undefined) return null;
  if (seen.owed === true && (await owedLeft(meta, attempt)) === null) return OWED_GIVEN;
  if (seen.left !== undefined && compareAmounts(refundableOf(attempt), seen.left) !== 0) return { code: 'CHANGED', message: `Another refund of this payment was made meanwhile: ${refundableOf(attempt)} ${attempt.takenCurrency ?? attempt.currency} is left. Look again before you give more.` };
  return null;
}

/** What somebody is told who refunds what was owed, and is not any more. */
export const OWED_GIVEN: RefundRefusal = { code: 'OWED_GIVEN', message: 'This refund was given already, or is on its way. Nothing more is owed.' };

/** How often a refund is judged again because another one of the payment was held meanwhile. */
const LIMIT_TRIES = 3;

/** What somebody is told whose refund goes past the app's own limit: nothing was sent. */
const overLimit = (limit: RefundLimit, currency: string): RefundRefusal => ({
  code: 'OVER_LIMIT',
  message: `${limit.paid} ${currency} was paid online, and ${limit.gone} ${currency} of it went back already, by hand or another way. At most ${limit.fits} ${currency} can still be refunded. Nothing was sent.`,
  limit,
});

/** Asks for a refund: checks, holds the amount, makes the row and asks the provider. */
export async function requestRefund(deps: RefundDeps, input: RefundRequest, tries = 0): Promise<RefundAnswer> {
  const at = nowOf(deps);
  const refunds = refundsRepo(deps.meta);
  const attempts = paymentAttemptsRepo(deps.meta);
  const attempt = await attempts.byId(input.attemptId);
  if (attempt === null) return { ok: false, refusal: { code: 'NOT_TAKEN', message: 'No such payment.' } };

  // The same key again: the same refund, asked again if it never reached the provider.
  const known = await refunds.byKey(input.key);
  if (known !== null) {
    if (known.attemptId !== attempt.id || !sameAmount(known.amount, input.amount)) {
      return { ok: false, refusal: { code: 'KEY_REUSED', message: 'This confirmation was for another refund. Start again.' } };
    }
    if (known.state === 'requested' && known.providerRefundId === null) return { ok: true, refund: await askProvider(deps, known), fresh: false };
    return { ok: true, refund: known, fresh: false };
  }

  const refusal = refundRefusalOf(attempt);
  if (refusal !== null) return { ok: false, refusal };
  // An Interac card (Canada) is refunded only on the reader, with the card: not online.
  if (attempt.reader?.interac === true) {
    return { ok: false, refusal: { code: 'NOT_ONLINE', message: 'An Interac payment is refunded on the reader with the card. Refund it in cash or store credit.' } };
  }
  // An app that keeps refunds as rows of its own writes its refund row first: asked from Adminium beside it, its books would not say so.
  if ((input.source === undefined || input.source === 'member') && (await refundsKeptInApp(deps.meta, attempt.payable)) !== null) {
    return { ok: false, refusal: { code: 'IN_APP', message: 'Refund this payment in its app, where its refunds are kept.' } };
  }
  const gone = await goneSince(deps.meta, attempt, input.seen);
  if (gone !== null) return { ok: false, refusal: gone };
  const currency = attempt.takenCurrency ?? attempt.currency;
  const amount = exactAmount(input.amount, currencyScale(currency));
  if (amount === null || compareAmounts(amount, '0') !== 1) return { ok: false, refusal: { code: 'AMOUNT', message: 'Enter an amount above zero, in the currency’s own decimals.' } };
  if (compareAmounts(amount, refundableOf(attempt)) === 1) {
    return { ok: false, refusal: { code: 'MORE_THAN_REFUNDABLE', message: `At most ${refundableOf(attempt)} ${currency} can be refunded.` } };
  }
  // The app's own limit, asked before anything is sent: what went back by hand counts there, and Adminium's own count of the payment does not know of it.
  const asked = attempt.refundCommitted;
  const limit = await refundOverLimit(deps, attempt, amount, asked);
  if (limit !== null) return { ok: false, refusal: overLimit(limit, currency) };
  // Its add-on may not be loaded yet after a restart, or be switched off: then nothing is sent now, and the row says so.
  const unsent = !(await serviceThere(deps, attempt));
  if (unsent && input.pressed === true) return { ok: false, refusal: SERVICE_AWAY };
  // Held and written down in one step, as the attempt's one writer: whoever reads the charge meanwhile, in this process or another, sees both or neither.
  let made: { refund: RefundRow; fresh: boolean } | 'changed' | 'again' | RefundRefusal | null;
  try {
    made = await asAttemptWriter(deps.meta, attempt.id, async (held, now) => {
      const heldRefunds = refundsRepo(held);
      const twin = await heldRefunds.byKey(input.key);
      if (twin !== null) return { refund: twin, fresh: false };
      // Another refund was held since the limit was asked: asked again, with that one counted.
      if (compareAmounts(now.refundCommitted, asked) !== 0) return 'again' as const;
      if (input.still !== undefined && !(await input.still(held, now, amount))) return 'changed' as const;
      const taken = await goneSince(held, now, input.seen);
      if (taken !== null) return taken;
      if (!(await moveHold(held, attempt.id, amount, at))) return null;
      const created = await heldRefunds.create(
        {
          attemptId: attempt.id,
          paymentId: null,
          provider: attempt.provider,
          mode: attempt.mode,
          paymentRef: attempt.paymentRef!,
          amount,
          currency,
          reason: input.reason,
          note: input.note,
          idempotencyKey: input.key,
          source: input.source ?? 'staff',
          requestedBy: input.requestedBy,
          ...(input.appRow === undefined ? {} : { appRow: input.appRow }),
          sentAt: serviceTime(attempt.provider, at),
          unsent,
        },
        at,
      );
      // The key was taken by a refund of another payment meanwhile: nothing is held here.
      if (!created.fresh) throw new Error('This key belongs to another refund.');
      return created;
    });
  } catch (error) {
    const twin = await refunds.byKey(input.key);
    if (twin === null) throw error;
    made = { refund: twin, fresh: false };
  }
  if (made === 'again' && tries < LIMIT_TRIES) return requestRefund(deps, input, tries + 1);
  if (made === 'again') made = null;
  if (made === 'changed') return { ok: false, refusal: { code: 'BUSY', message: SUM_CHANGED } };
  if (made !== null && 'code' in made) return { ok: false, refusal: made };
  if (made === null) {
    return { ok: false, refusal: { code: 'BUSY', message: 'Another refund of this payment changed what is left. Look again and try once more.' } };
  }
  if (!made.fresh) {
    // A twin request with the same key won the row: it is that refund, when it is the same one.
    if (made.refund.attemptId !== attempt.id || !sameAmount(made.refund.amount, amount)) return { ok: false, refusal: { code: 'KEY_REUSED', message: 'This confirmation was for another refund. Start again.' } };
    return { ok: true, refund: made.refund, fresh: false };
  }
  return { ok: true, refund: await askProvider(deps, made.refund, 'first'), fresh: true };
}

/**
 * The provider's answers that refuse a refund in so many words: only these
 * fail it. A key that may not refund (a permission it lacks) and a key the
 * provider refuses (revoked, wrong, its app uninstalled) refuse before
 * anything is made, and asking again with the same key never changes that: it
 * fails at once, so a person sees it, and a new refund is asked once the key
 * is put right.
 */
const REFUSALS: ReadonlySet<string> = new Set(['REFUND_REFUSED', 'AMOUNT_UNREPRESENTABLE', 'CURRENCY_UNSUPPORTED', 'INVALID_REQUEST', 'PERMISSION_MISSING', 'CREDENTIALS_REFUSED']);

/** Refusals that are about the key, not the refund: never "try later", whatever the add-on said. */
const KEY_REFUSALS: ReadonlySet<string> = new Set(['PERMISSION_MISSING', 'CREDENTIALS_REFUSED']);

/** Asks in flight, by refund: a second ask of the same refund waits for the first, never asks beside it. */
const asking = new VisitorMap<string, Promise<RefundRow>>();

/** Asks the provider for a refund row that has not reached it yet, with its own key. `first`: it was made just now, and nobody asked for it before. */
function askProvider(deps: RefundDeps, refund: RefundRow, first?: 'first'): Promise<RefundRow> {
  const inFlight = asking.get(refund.id);
  if (inFlight !== undefined) return inFlight;
  const ask = askOnce(deps, refund, first).finally(() => asking.delete(refund.id));
  asking.set(refund.id, ask);
  return ask;
}

async function askOnce(deps: RefundDeps, asked: RefundRow, first?: 'first'): Promise<RefundRow> {
  // As it stands now: an ask that finished a moment ago may have moved it.
  let refund = (await refundsRepo(deps.meta).byId(asked.id)) ?? asked;
  if (refund.state !== 'requested' || refund.providerRefundId !== null) return refund;
  const lookup = await refunderFor(deps, refund);
  // The service is not there now (its add-on switched off or not loaded yet, keys being replaced): asked again later, as
  // long as it may go out by itself. After that a person is told, whether it is there or not.
  if (!lookup.ok) return first === undefined && byItsAge(refund, serviceTime(refund.provider, nowOf(deps))) === 'ask-first' ? giveUp(deps, refund) : refund;
  if (first === undefined) {
    const again = await beforeAgain(deps, refund, lookup.refunder);
    if (!again.send) return again.refund;
    refund = again.refund;
  }
  // Another server may have left it to a person since it was read: then nothing goes out.
  if (refund.unsent && !(await goesOut(deps, refund))) return (await refundsRepo(deps.meta).byId(refund.id)) ?? refund;
  const answer = await lookup.refunder.refund({
    paymentRef: refund.paymentRef,
    amount: refund.amount,
    currency: refund.currency,
    reason: refund.reason as RefundReason,
    idempotencyKey: refund.sentAs ?? refund.idempotencyKey,
  });
  if (isProviderError(answer)) {
    // Anything but a refusal may have made the refund: it stays asked, and is asked again with the same key.
    if ((answer.retryable && !KEY_REFUSALS.has(answer.code)) || !REFUSALS.has(answer.code)) {
      deps.log?.warn({ refund: refund.id, code: answer.code }, 'refund not answered yet; asked again with the same key');
      return refund;
    }
    // A refused key pauses the service as it does when a payment meets it.
    if (answer.code === 'CREDENTIALS_REFUSED') await noteKeyRefused(deps.meta, refund.provider, refund.mode as PaymentMode, answer.providerMessage, nowOf(deps)).catch(() => false);
    deps.log?.warn({ refund: refund.id, provider: refund.provider, mode: refund.mode, code: answer.code, said: saidForLog(answer.providerMessage) }, 'refund refused by the payment service');
    return moveTo(deps, refund, 'failed', { failureMessage: answer.providerMessage.slice(0, 2000) || 'The payment service refused the refund.' });
  }
  return follow(deps, refund, answer);
}

/** Writes down that a refund nobody sent so far is sent now, where it still waits. False: it does not, and is not sent. */
async function goesOut(deps: RefundDeps, refund: RefundRow): Promise<boolean> {
  const at = nowOf(deps);
  if (refund.attemptId === null) return refundsRepo(deps.meta).sending(refund.id, at);
  return (await asAttemptWriter(deps.meta, refund.attemptId, (held) => refundsRepo(held).sending(refund.id, at))) === true;
}

/** How long after the service said what it gave back that may be acted on. A server that stood still meanwhile asks anew. */
const SAID_JUST_NOW_MS = 60_000;

/**
 * What is done with a refund that was asked before and has no answer: asked
 * again (`send`), or not (`refund-again.ts`).
 */
async function beforeAgain(deps: RefundDeps, refund: RefundRow, refunder: Refunder): Promise<{ send: boolean; refund: RefundRow }> {
  const { meta } = deps;
  const { provider, attemptId, paymentRef } = refund;
  const stays = async (): Promise<{ send: false; refund: RefundRow }> => ({ send: false, refund: await waitedFor(deps, refund) });
  // The service's own clock first: this server's may have been set back, and an old request would look new.
  if (!clockJustRead(provider) && typeof refunder.checkCredentials === 'function') {
    const read = await inTime(refunder.checkCredentials()).catch(() => null);
    // Not to be reached now: neither is a refund.
    if (read !== null && isProviderError(read) && read.retryable && !clockJustRead(provider)) return stays();
  }
  const age = byItsAge(refund, serviceTime(provider, nowOf(deps)));
  if (age === 'same-key') return { send: true, refund };
  if (age === 'wait') return { send: false, refund };
  const attempt = attemptId === null ? null : await paymentAttemptsRepo(meta).byId(attemptId);
  if (attempt === null || refunder.refundedOf === undefined) return { send: false, refund: await giveUp(deps, refund) };
  // How the payment's other refunds stand there now: one that failed unheard would leave its sum to this one.
  for (const other of await refundsRepo(meta).forAttempt(attempt.id)) {
    if (other.id === refund.id || other.providerRefundId === null || other.source === 'dispute' || !stands(other)) continue;
    const state = await inTime(refunder.refundStatus(other.providerRefundId));
    if (!isProviderError(state)) await follow(deps, other, state);
    else if (state.retryable) return stays();
    else return { send: false, refund: await giveUp(deps, refund) };
  }
  const askedAt = performance.now();
  const said = await inTime(refunder.refundedOf(paymentRef));
  if (isProviderError(said) && said.retryable) return stays();
  const at = nowOf(deps);
  const sentAt = serviceTime(provider, at);
  const went = await asAttemptWriter(meta, attempt.id, async (held, now): Promise<'made' | 'unclear' | 'moved' | RefundRow> => {
    const refunds = refundsRepo(held);
    const rows = await refunds.forAttempt(now.id);
    const own = rows.find((one) => one.id === refund.id);
    // Seen to meanwhile, by another server or an event; or what the service said is old by now.
    if (own === undefined || own.state !== 'requested' || own.providerRefundId !== null || own.sentAs !== refund.sentAs || performance.now() - askedAt > SAID_JUST_NOW_MS) return 'moved';
    const how = howItWent(now, own, rows, said);
    if (how !== 'not-made') return how;
    // Its new key is written down before it is asked with it: whoever asks again, here or on another server, asks with the same one.
    return (await refunds.sendAs(own, `${own.id}:${String(sentAt)}`, sentAt, at)) ? ((await refunds.byId(own.id)) ?? 'moved') : 'moved';
  });
  if (went === null || went === 'moved') return { send: false, refund: (await refundsRepo(meta).byId(refund.id)) ?? refund };
  if (went === 'unclear') return { send: false, refund: await giveUp(deps, refund) };
  if (went === 'made') {
    deps.log?.warn({ refund: refund.id }, 'refund asked long ago: the payment service gave it back');
    return { send: false, refund: await moveTo(deps, refund, 'succeeded', {}) };
  }
  deps.log?.warn({ refund: refund.id }, 'refund asked long ago: the payment service never made it, asked under a new key');
  return { send: true, refund: went };
}

/** The service does not answer now: the refund waits, for some days at most. */
async function waitedFor(deps: RefundDeps, refund: RefundRow): Promise<RefundRow> {
  return nowOf(deps) - firstAsked(refund) > WAITED_FOR_MS ? giveUp(deps, refund) : refund;
}

/** Nothing says whether an old request became a refund, or it never went out: a person looks, and it is not asked again by itself. */
async function giveUp(deps: RefundDeps, refund: RefundRow): Promise<RefundRow> {
  const now = (await refundsRepo(deps.meta).byId(refund.id)) ?? refund;
  const { unsent } = now;
  // Another server sent it a moment ago, and its answer is on the way: it has the time of one that went out.
  if (refund.unsent && !unsent) return now;
  deps.log?.warn({ refund: refund.id, provider: refund.provider, mode: refund.mode }, unsent ? 'refund asked for long ago and never sent: the payment service could not be asked, so a person looks' : 'refund asked long ago and never answered: it may have been made, so a person looks');
  return moveTo(deps, refund, 'failed', { failedAs: unsent ? REFUND_NOT_SENT : REFUND_NO_ANSWER });
}

/** What a provider's refund status moves a row to. */
function rowStateOf(status: RefundState['status']): RefundRowState {
  return status;
}

/** Moves a row to what the provider says, then makes the record follow. */
async function follow(deps: RefundDeps, refund: RefundRow, state: RefundState): Promise<RefundRow> {
  // When the service made it, as it says (LA21): kept the first time it says.
  if (refund.occurredAt === null && typeof state.createdAt === 'number' && state.createdAt > 0) {
    await refundsRepo(deps.meta).setOccurred(refund.id, state.createdAt);
    refund = { ...refund, occurredAt: state.createdAt };
  }
  const to = rowStateOf(state.status);
  const patch = { providerRefundId: state.ref, failureMessage: state.failureMessage === null ? null : state.failureMessage.slice(0, 2000) };
  // Nothing new: the row already says it.
  if (to === refund.state) return refund;
  return moveTo(deps, refund, to, patch);
}

async function moveTo(deps: RefundDeps, refund: RefundRow, to: RefundRowState, patch: { providerRefundId?: string; failureMessage?: string | null; failedAs?: string }): Promise<RefundRow> {
  const at = nowOf(deps);
  const refunds = refundsRepo(deps.meta);
  if (to === 'requested') return refund;
  const over = to === 'failed' || to === 'cancelled';
  let moved: boolean;
  let looked = false;
  let more: RefundRow | null = null;
  try {
    const failed = over && refund.attemptId !== null ? await failIn(deps, refund, refund.attemptId, to, patch, at) : null;
    looked = failed?.looked === true;
    more = failed?.more ?? null;
    moved = failed?.moved ?? (await refunds.move(refund.id, to, patch, at));
  } catch (error) {
    // Another row holds this provider refund already (an event recorded it while this answer was lost).
    if (!isDuplicateKeyError(error) || patch.providerRefundId === undefined) throw error;
    return mergeInto(deps, refund, patch.providerRefundId);
  }
  const now = (await refunds.byId(refund.id)) ?? refund;
  if (!moved) return now;
  // One notice: what the refund was owed for is looked at, and that look tells (`failureLooked`), or whoever asked does.
  if (over && !looked && deps.refusalTold !== true) await tellRefundFailed(deps, now).catch(() => undefined);
  if (!over && refund.state === 'requested' && givesBackByItself(refund)) await tellGivenByItself(deps, now).catch(() => undefined);
  if (refund.attemptId !== null && (to === 'succeeded' || refund.state === 'succeeded')) await followOrRetry(deps, refund.id, refund.attemptId);
  if (more !== null) await tookMoreFollows(deps, more);
  if (refund.attemptId !== null && over) {
    // Where it was never done, the record says nothing of it; the charge holds that money again all the same.
    const attempt = await paymentAttemptsRepo(deps.meta).byId(refund.attemptId);
    if (attempt !== null) await moneyMoved(deps, attempt);
  }
  // An app's own refund row says where its refund stands: stamped again, by a job tried until it lands.
  if (now.appRow !== null) await enqueueAppRefund(deps, now.appRow, now.state).catch(() => undefined);
  return (await refunds.byId(refund.id)) ?? now;
}

/**
 * A refund that failed, or was cancelled, in one step: what it held is free
 * again, and who listens is told, so a server that stops here leaves none of
 * it or all. A refund that had been done comes back out of the record after
 * this. Null when its payment is gone.
 */
function failIn(deps: RefundDeps, refund: RefundRow, attemptId: string, to: 'failed' | 'cancelled', patch: { providerRefundId?: string; failureMessage?: string | null; failedAs?: string }, at: number): Promise<{ moved: boolean; looked: boolean; more: RefundRow | null } | null> {
  return asAttemptWriter(deps.meta, attemptId, async (held, attempt) => {
    const unanswered = patch.failedAs !== undefined;
    // Given up only where nobody heard of it meanwhile; as never sent only where that still holds (`move`).
    const now = unanswered ? await refundsRepo(held).byId(refund.id) : null;
    if (unanswered && (now?.state !== 'requested' || now.providerRefundId !== null)) return { moved: false, looked: false, more: null };
    if (!(await refundsRepo(held).move(refund.id, to, patch, at))) return { moved: false, looked: false, more: null };
    await moveHold(held, attemptId, `-${refund.amount}`, at);
    const more = await bankTookMore(held, attemptId, refund, at);
    // Marked in the same step, whoever asked for it: a server that stops here leaves it to nobody otherwise.
    const freed = unanswered ? await paymentAttemptsRepo(held).byId(attemptId) : null;
    if (freed !== null) await markUnanswered(held, freed, refund, patch.failedAs === REFUND_NOT_SENT, at);
    const looked = await deps.onMoneyMoved?.(attempt, { held, refund: { ...refund, state: to, updatedAt: at, failureMessage: patch.failureMessage ?? null, failedAs: patch.failedAs ?? null } });
    return { moved: true, looked: looked === true, more };
  });
}

/**
 * After the look at a refund that failed at `at`: told as a failed one, unless
 * the look told that it is owed (again), or it is owed and was told before.
 * One staff asked for is news to them all the same.
 */
export async function failureLooked(deps: Pick<RefundDeps, 'meta' | 'notices'>, refundId: string, at: number): Promise<void> {
  const refund = await refundsRepo(deps.meta).byId(refundId);
  if (refund === null || refund.attemptId === null || refund.source === 'dispute' || (refund.state !== 'failed' && refund.state !== 'cancelled')) return;
  const told = await owedToldAt(deps.meta, refund.attemptId);
  if (told !== null && told >= at) return;
  const attempt = await paymentAttemptsRepo(deps.meta).byId(refund.attemptId);
  if (refund.source !== 'staff' && attempt !== null && (await owedLeft(deps.meta, attempt)) !== null) return;
  await tellRefundFailed(deps, refund);
}

/**
 * Two rows for one refund at the provider: the one that holds its id keeps
 * it, and the twin is closed as the same refund, counted once. What the twin
 * held is given back, and nobody is told of a failure that never happened.
 */
async function mergeInto(deps: RefundDeps, twin: RefundRow, providerRefundId: string): Promise<RefundRow> {
  const at = nowOf(deps);
  const refunds = refundsRepo(deps.meta);
  const holder = await refunds.byProviderId(twin.provider, twin.mode, providerRefundId);
  const closed = { failureMessage: 'The same refund as one already recorded: counted once.' };
  const { attemptId } = twin;
  if (attemptId === null) await refunds.move(twin.id, 'cancelled', closed, at);
  else {
    const more = await asAttemptWriter(deps.meta, attemptId, async (held) => {
      if (!(await refundsRepo(held).move(twin.id, 'cancelled', closed, at))) return null;
      await moveHold(held, attemptId, `-${twin.amount}`, at);
      return bankTookMore(held, attemptId, twin, at);
    });
    if (more !== null) await tookMoreFollows(deps, more);
  }
  deps.log?.warn({ refund: twin.id, holder: holder?.id ?? null }, 'refund answered with an id another row holds; counted once');
  return holder ?? (await refunds.byId(twin.id)) ?? twin;
}

/**
 * The record follows a refund the provider made. When writing fails, the
 * refund stands (it happened): it is flagged and queued, and the sweep finds
 * it too, until the write lands.
 */
async function followOrRetry(deps: FollowDeps & Pick<RefundDeps, 'enqueue'>, refundId: string, attemptId: string): Promise<void> {
  try {
    await followRecord(deps, attemptId);
  } catch (error) {
    deps.log?.warn({ refund: refundId, attempt: attemptId, err: error }, 'refund made; writing it to the record failed, tried again');
    await notWritten(deps, refundId).catch(() => undefined);
    if (deps.enqueue !== undefined) await enqueueRefund(deps.enqueue, { refundId }).catch(() => false);
  }
}

/** Says that the record is tried again; one a person is to look at anyway keeps saying why. */
async function notWritten(deps: FollowDeps, refundId: string): Promise<void> {
  const said = (await refundsRepo(deps.meta).byId(refundId))?.problemCode;
  if (said !== 'OVER_LIMIT' && said !== 'MORE_THAN_PAID') await refundsRepo(deps.meta).setProblem(refundId, 'NOT_WRITTEN', nowOf(deps));
}

/** Whether the record has yet to follow this refund (done and not applied, or failed after it was). */
export function recordBehind(refund: RefundRow): boolean {
  if (refund.attemptId === null || (refund.problemCode !== null && !FOLLOWED_REFUND_PROBLEMS.includes(refund.problemCode))) return false;
  return (refund.state === 'succeeded' && refund.appliedAt === null) || (refund.state === 'failed' && refund.appliedAt !== null && refund.undoneAt === null);
}

/**
 * A payment just written down, with refunds made before it was: the record
 * follows them now. A write that fails is flagged and left to the sweep.
 */
export async function followRefundsOnRecord(deps: FollowDeps, attemptId: string): Promise<void> {
  const rows = await refundsRepo(deps.meta).forAttempt(attemptId);
  if (!rows.some(recordBehind)) return;
  try {
    await followRecord(deps, attemptId);
  } catch (error) {
    deps.log?.warn({ attempt: attemptId, err: error }, 'payment recorded; writing its refunds to the record failed, tried again');
    for (const row of rows) if (recordBehind(row)) await notWritten(deps, row.id).catch(() => undefined);
  }
}

// ─── The record follows ─────────────────────────────────────────────────────

export type RecordFollow = 'written' | 'kept-only' | 'not-recorded' | 'gone';

/** Another refund of the payment was done, or failed, while its record was being written from how they stood before. */
class RefundsMovedOn extends Error {
  override readonly name = 'RefundsMovedOn';
}

/** How often a record is written anew because the payment's refunds moved meanwhile. */
const FOLLOW_TRIES = 20;

/**
 * Writes what stands refunded on an attempt's payment to where it was
 * recorded, then marks each refund done as applied (and each failed one that
 * had been as undone). The total is written, so a repeat writes the same. A
 * refund in another currency than was paid is not counted; refunds above what
 * was paid write what was paid, and the refund past it is flagged. The money
 * has moved, so no limit or lock of the app keeps it from being written; one
 * that leaves the app's own limit behind is flagged too.
 *
 * Two refunds of one payment may settle at once, on two servers: a total read
 * before the other was done is never kept over the newer one. How the refunds
 * stand is read again inside the write and after it; where they moved, the
 * record is written anew.
 */
export async function followRecord(deps: FollowDeps, attemptId: string): Promise<RecordFollow> {
  for (let tries = 1; ; tries += 1) {
    try {
      return await followOnce(deps, attemptId);
    } catch (error) {
      if (!(error instanceof RefundsMovedOn) || tries === FOLLOW_TRIES) throw error;
    }
  }
}

async function followOnce(deps: FollowDeps, attemptId: string): Promise<RecordFollow> {
  const at = nowOf(deps);
  const attempts = paymentAttemptsRepo(deps.meta);
  const refunds = refundsRepo(deps.meta);
  const attempt = await attempts.byId(attemptId);
  if (attempt === null) return 'gone';
  const currency = attempt.takenCurrency ?? attempt.currency;
  const scale = currencyScale(currency);
  const rows = await refunds.forAttempt(attempt.id);
  const doneOf = (all: RefundRow[]): RefundRow[] => all.filter((row) => row.state === 'succeeded' && row.currency === currency);
  const done = doneOf(rows);
  const stillSo = async (): Promise<void> => {
    const ids = (all: RefundRow[]): string => all.map((row) => row.id).sort().join();
    if (ids(doneOf(await refunds.forAttempt(attempt.id))) !== ids(done)) throw new RefundsMovedOn('The refunds of this payment moved while its record was written.');
  };
  const sum = sumAmounts(done.map((row) => row.amount));
  let total = exactAmount(sum, scale) ?? sum;
  let past: RefundRow | null = null;
  if (attempt.takenAmount !== null && compareAmounts(total, attempt.takenAmount) === 1) {
    total = exactAmount(attempt.takenAmount, scale) ?? attempt.takenAmount;
    past = done.at(-1) ?? null;
  }
  // What came back with no row of the app's own (made at the provider, a lost dispute): an app that keeps refunds as rows takes it apart.
  const elsewhereSum = sumAmounts(done.filter((row) => row.appRow === null).map((row) => row.amount));
  const elsewhere = exactAmount(elsewhereSum, scale) ?? elsewhereSum;
  // Said first: the money has gone, whether or not the record below can be written now.
  // A payment owed a refund (a move nobody who may refund made) that is now refunded for what it owes owes nothing more.
  // Where a part is owed, what was given back before it was owed was for something else. A charge that holds nothing more owes nothing more.
  const { problem, flaggedAt } = attempt;
  const towards = rows.filter((row) => row.state !== 'failed' && row.state !== 'cancelled' && (problem?.amount === undefined || flaggedAt === null || row.createdAt >= flaggedAt));
  if (problem?.code === REFUND_OWED && attempt.takenAmount !== null && (refundableOf(attempt) === '0' || compareAmounts(sumAmounts(towards.map((row) => row.amount)), problem.amount ?? attempt.takenAmount) !== -1)) {
    await clearOwed(deps.meta, attempt, at);
  }
  const key = attempt.recordedKey;
  let outcome: RecordFollow;
  let over: boolean | null = null;
  let alone = false;
  // Written past the app's own limit (a part went back by hand): the refund just written down is a person's to look at. One past what was paid says that instead.
  const onPast = async (): Promise<void> => {
    // (None is new where one failed after all, and the payment counts again beside one made since: nothing went back too much.)
    const last = done.filter((row) => row.appliedAt === null).at(-1);
    if (past === null && last !== undefined) await refunds.setProblem(last.id, 'OVER_LIMIT', at);
  };
  if (attempt.state !== 'recorded' || key === null) outcome = 'not-recorded';
  else if (key.startsWith('kept:')) {
    const written = await keptPaymentsRepo(deps.meta).setRefunded(key.slice('kept:'.length), total);
    outcome = written ? 'written' : 'gone';
  } else if (!writesShop(attempt)) outcome = 'kept-only';
  else {
    const wrote = await writeRefunded(deps, attempt, key, total, elsewhere, async (wentPast) => {
      await stillSo();
      if (wentPast) await onPast();
    });
    outcome = wrote.outcome;
    over = wrote.over;
    alone = wrote.alone;
  }
  if (outcome === 'written' || outcome === 'kept-only') {
    for (const row of done) if (row.appliedAt === null) await refunds.markApplied(row.id, at);
    for (const row of rows) if (row.state === 'failed' && row.appliedAt !== null && row.undoneAt === null) await refunds.markUndone(row.id, at);
    for (const row of rows) if (row.problemCode === 'NOT_WRITTEN') await refunds.setProblem(row.id, null, at, 'NOT_WRITTEN');
    if (past !== null) await refunds.setProblem(past.id, 'MORE_THAN_PAID', at);
    else for (const row of rows) if (row.problemCode === 'MORE_THAN_PAID') await refunds.setProblem(row.id, null, at, 'MORE_THAN_PAID');
    // Back within the limit: nothing to look at. Where another row of the app may have passed one, only a refund that failed after all is let go.
    if (over !== true) for (const row of rows) if (row.problemCode === 'OVER_LIMIT' && (row.state === 'failed' || (over === false && alone))) await refunds.setProblem(row.id, null, at, 'OVER_LIMIT');
  }
  // A designer invoice's Paid follows its balance, which a refund may have opened again.
  if (outcome === 'written' && attempt.mode === 'live' && attempt.payable.kind === 'document') {
    await followDocumentStatus({ meta: deps.meta, sources: deps.sources, ...(deps.now === undefined ? {} : { now: deps.now }) }, attempt.payable);
  }
  if (outcome === 'written' && writesShop(attempt)) {
    await setRefundedStatus(deps, attempt, total, stillSo).catch((error: unknown) => {
      if (error instanceof RefundsMovedOn) throw error;
      deps.log?.warn({ attempt: attempt.id, err: error }, 'refund recorded; the record’s status rule did not apply');
    });
  }
  // One that moved since writes its own total and status after this; where it read the status before this wrote it, this puts it right.
  if (outcome === 'written') await stillSo();
  // The payment row it refunds is no longer there: a person looks; it is not tried again.
  if (outcome === 'gone') for (const row of rows) if (recordBehind(row)) await refunds.setProblem(row.id, 'RECORD_GONE', at);
  // Each refund and dispute as a dated row the app's ledger hears (LA21), once each.
  if (outcome === 'written') await writeMoneyEvents(deps, attempt);
  // An invoice that stays paid (invoice@3): each refund done as a credit note, once each (CR-INV-1).
  if (outcome === 'written') await writeCreditNotes(deps, attempt);
  await moneyMoved(deps, attempt);
  return outcome;
}

/**
 * Refunded in full: the record's mapped "refunded" status. A record that
 * reads "refunded" and no longer is (a refund failed afterwards) goes back to
 * its "paid" status. A part refund changes no status.
 */
async function setRefundedStatus(deps: FollowDeps, attempt: PaymentAttempt, total: string, stillSo: () => Promise<void>): Promise<void> {
  if (attempt.takenAmount === null) return;
  const full = sameAmount(total, attempt.takenAmount);
  const ref = attempt.payable;
  const payable = await resolvePayable(deps.sources, ref, { mode: attempt.mode, taken: true });
  if (payable?.status?.refunded == null || ref.connectionId === null || ref.tableName === null) return;
  const found = await deps.sources.table(ref.connectionId, ref.tableName);
  const row = await deps.sources.readRow(ref.connectionId, ref.tableName, ref.rowKey);
  if (found === null || row === null) return;
  const now = row[payable.status.column];
  const want = full ? payable.status.refunded : now === payable.status.refunded ? payable.status.paid : null;
  if (want === null || now === want) return;
  // Only from the states the payable names: an order already collected keeps its state when its money goes back.
  const from = now === null || now === undefined ? null : String(now);
  if (full && payable.status.refundedFrom !== undefined && (from === null || !payable.status.refundedFrom.includes(from))) return;
  const pk = Object.fromEntries(found.table.primaryKey.map((column) => [column, row[column]]));
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  await writes.update({
    target: found.target,
    pk,
    values: { [payable.status.column]: want },
    // The app's own move, made by Adminium, whatever roles it names.
    context: { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Refund' }, request: null, ...(from === null ? {} : { declared: { from, to: want } }) },
    skipIfNone: true,
    inside: () => stillSo(),
    announce: async () => {},
  });
}

// ─── Asking again, and the provider's own refunds ───────────────────────────

/**
 * Asks how a refund stands and follows it. `strict` (the job) throws when the
 * provider cannot be asked, so the job tries again.
 */
export async function settleRefund(deps: RefundDeps, refundId: string, options: { strict?: boolean } = {}): Promise<RefundRow | null> {
  const refund = await refundsRepo(deps.meta).byId(refundId);
  if (refund === null) return null;
  if (refund.providerRefundId === null) {
    if (refund.state !== 'requested') return refund;
    const asked = await askProvider(deps, refund);
    if (options.strict === true && asked.state === 'requested') throw new Error('The payment service could not be asked for the refund yet.');
    return asked;
  }
  const lookup = await refunderFor(deps, refund);
  if (!lookup.ok) {
    if (options.strict === true) throw new Error('The payment service cannot be asked now.');
    return refund;
  }
  const state = await lookup.refunder.refundStatus(refund.providerRefundId);
  if (isProviderError(state)) {
    if (options.strict === true && state.retryable) throw new Error('The payment service could not be asked about the refund now.');
    return refund;
  }
  return follow(deps, refund, state);
}

/**
 * A refund event: the refund Adminium asked for, asked about again; or one
 * made in the provider's own dashboard, recorded as made there and flagged.
 */
export async function refundEvent(deps: RefundDeps, input: { provider: string; mode: PaymentMode; refundRef: string; occurredAt?: number | null }): Promise<RefundRow | null> {
  const refunds = refundsRepo(deps.meta);
  const known = await refunds.byProviderId(input.provider, input.mode, input.refundRef);
  if (known !== null) return settleRefund(deps, known.id, { strict: true });
  const lookup = await deps.providerFor(input.provider, input.mode);
  // A card reader service with no pay page answers for its own refunds.
  const terminal = !lookup.ok && deps.terminalFor !== undefined ? await deps.terminalFor(input.provider, input.mode) : null;
  const asker = lookup.ok ? lookup.provider : terminal?.ok === true ? terminal.terminal : null;
  if (asker === null) throw new Error(`The payment service cannot be asked now (${lookup.ok ? 'NOT_LOADED' : lookup.code}).`);
  const state = await asker.refundStatus(input.refundRef);
  if (isProviderError(state)) {
    if (state.retryable) throw new Error('The payment service could not be asked about the refund now.');
    return null;
  }
  const found = await paymentAttemptsRepo(deps.meta).byPaymentRef(input.provider, input.mode, state.paymentRef);
  // About money Adminium never took: not ours to record.
  if (found === null) return null;
  const at = nowOf(deps);
  const otherCurrency = state.currency !== (found.takenCurrency ?? found.currency);
  // In the currency's own decimals ("20" is 20.00 EUR, 20.000 KWD), so sums and the record read it as written.
  const amount = exactAmount(state.amount, currencyScale(state.currency)) ?? state.amount;
  // The service's own moment, else its event's: a ledger dates the money given back by it.
  const when = typeof state.createdAt === 'number' && state.createdAt > 0 ? state.createdAt : (input.occurredAt ?? null);
  let decided;
  try {
    // Read, decided and made as the attempt's one writer: a lost dispute decided at the same moment sees this row, or this sees its.
    decided = await asAttemptWriter(deps.meta, found.id, async (held, attempt) => {
      const heldRefunds = refundsRepo(held);
      // Recorded while this waited (the same event found by the sweep): that one.
      const twin = await heldRefunds.byProviderId(input.provider, input.mode, input.refundRef);
      if (twin !== null) return { kind: 'known', refund: twin } as const;
      const rows = await heldRefunds.forAttempt(attempt.id);
      // A refund asked here whose answer was lost: the same payment and amount, still waiting for its id. It is that one. (One an app or Adminium itself asked for may only be on its way: its answer names it.)
      const same = (row: RefundRow): boolean => row.source !== 'provider' && row.source !== 'dispute' && row.providerRefundId === null && row.currency === state.currency && sameAmount(row.amount, state.amount);
      const lost = rows.find((row) => same(row) && row.state === 'requested' && (row.source === 'staff' || row.source === 'member' || at - row.createdAt > REFUND_ASK_AFTER_MS));
      if (lost !== undefined && (await heldRefunds.adopt(lost.id, input.refundRef, at))) return { kind: 'lost', refund: (await heldRefunds.byId(lost.id)) ?? lost } as const;
      // One known to be done by the sum the service gave back, and by nothing else: this names it.
      const done = rows.find((row) => same(row) && row.state === 'succeeded');
      if (done !== undefined && (await heldRefunds.adoptDone(done.id, input.refundRef, at))) return { kind: 'lost', refund: (await heldRefunds.byId(done.id)) ?? done } as const;
      // A lost dispute that already counted this money (the "resolved" event came before the "refunded" one): it is that row.
      const counted = rows.find((row) => row.source === 'dispute' && row.state === 'succeeded' && row.providerRefundId === null && row.currency === state.currency && sameAmount(row.amount, amount));
      if (counted !== undefined && (await heldRefunds.adoptForDispute(counted.id, input.refundRef, at))) return { kind: 'counted', refund: (await heldRefunds.byId(counted.id)) ?? counted } as const;
      const made = await heldRefunds.create(
        {
          attemptId: attempt.id,
          paymentId: null,
          provider: input.provider,
          mode: input.mode,
          paymentRef: state.paymentRef,
          amount,
          currency: state.currency,
          reason: 'other',
          note: null,
          idempotencyKey: `provider:${input.provider}:${input.mode}:${input.refundRef}`.slice(0, 80),
          providerRefundId: input.refundRef,
          source: 'provider',
          requestedBy: null,
          state: rowStateOf(state.status) === 'requested' ? 'pending' : rowStateOf(state.status),
          occurredAt: when,
        },
        // The service had said so before (`refundsSaid`): what was marked owed since then has it counted already.
        saidAt(attempt, amount, when) ?? at,
      );
      if (!made.fresh) return { kind: 'known', refund: made.refund } as const;
      // Not in what was paid: kept and flagged, never held against it nor written to the record.
      if (otherCurrency) await heldRefunds.setProblem(made.refund.id, 'CURRENCY_DIFFERS', at);
      // It happened: held even past what Adminium thought was left.
      else if (stands(made.refund)) {
        await moveHold(held, attempt.id, made.refund.amount, at, true);
        await heardOf(held, attempt, made.refund, when);
      }
      // It failed before it was heard of. The service may have named it as given: it says anew what it gave.
      else if (attempt.owedGiven.some((one) => one.how === 'service')) await lookAgain(held, attempt.id, { ask: true });
      return { kind: 'made', refund: made.refund } as const;
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const again = await refunds.byProviderId(input.provider, input.mode, input.refundRef);
    return again === null ? null : settleRefund(deps, again.id, { strict: true });
  }
  if (decided === null) return null;
  if (decided.kind === 'known') return settleRefund(deps, decided.refund.id, { strict: true });
  if (decided.kind === 'lost') {
    const followed = await follow(deps, decided.refund, state);
    // Its own row of the app names the service's refund too.
    if (followed.appRow !== null && followed.state === decided.refund.state) await enqueueAppRefund(deps, followed.appRow, followed.state).catch(() => undefined);
    return followed;
  }
  if (decided.kind === 'counted') return decided.refund;
  const made = decided.refund;
  if (!otherCurrency && made.state === 'succeeded') await followOrRetry(deps, made.id, found.id);
  await tellMadeAtProvider(deps, found, made).catch(() => undefined);
  return (await refunds.byId(made.id)) ?? made;
}

// ─── Disputes ───────────────────────────────────────────────────────────────

/** Whether a provider's dispute event type closes the dispute (`charge.dispute.closed`, `CUSTOMER.DISPUTE.RESOLVED`). */
export function disputeClosesOn(type: string): boolean {
  return /closed|resolved|won|lost|reinstated/i.test(type);
}

/** Whether a provider's dispute event type opens a new dispute (`charge.dispute.created`, `CUSTOMER.DISPUTE.CREATED`), not news of one. */
export function disputeOpensOn(type: string): boolean {
  return /created|opened/i.test(type);
}

/** What a dispute event does: open or close it, and with which outcome. The provider's own word first, else its type. */
export function disputeMoveOf(event: { type: string; dispute?: PaymentDispute | null }): { state: 'open' | 'closed'; outcome: DisputeOutcome | null } {
  const said = event.dispute ?? null;
  if (said !== null) return said.status === 'open' ? { state: 'open', outcome: null } : { state: 'closed', outcome: said.status === 'won' || said.status === 'lost' ? said.status : null };
  return { state: disputeClosesOn(event.type) ? 'closed' : 'open', outcome: null };
}

/** What `disputeEvent` needs: the record follows a lost dispute through the refund job, or here when its sources are at hand. */
export type DisputeDeps = Pick<RefundDeps, 'meta' | 'notices' | 'now' | 'enqueue'> & Partial<Pick<RefundDeps, 'sources' | 'writes' | 'app' | 'log' | 'onMoneyMoved'>>;

/** Tells who listens that a taken payment's money moved; a throw is logged, never raised. */
async function moneyMoved(deps: Pick<FollowDeps, 'onMoneyMoved' | 'log'>, attempt: PaymentAttempt): Promise<void> {
  if (deps.onMoneyMoved === undefined) return;
  await deps.onMoneyMoved(attempt).catch((error: unknown) => deps.log?.warn({ attempt: attempt.id, err: error }, 'payment money moved; telling its listener failed'));
}

/**
 * A verified dispute event about a payment: marks it disputed (or closed,
 * won or lost) and tells payment managers once per dispute. Each event moves
 * only what is older than itself (the repo's `noteDispute`). A lost dispute
 * is recorded as money returned to the customer, once per dispute; a lost
 * one then won is undone.
 */
export async function disputeEvent(deps: DisputeDeps, attempt: PaymentAttempt, event: { type: string; occurredAt: number; dispute?: PaymentDispute | null }): Promise<void> {
  const { state, outcome } = disputeMoveOf(event);
  const at = event.occurredAt > 0 ? event.occurredAt : nowOf(deps);
  const attempts = paymentAttemptsRepo(deps.meta);
  const moved = await attempts.noteDispute(attempt.id, state, at, disputeOpensOn(event.type), outcome, openedAtOf(event.dispute));
  // As it stands now, whichever event moved it.
  const now = await attempts.byId(attempt.id);
  if (moved && state === 'open' && now?.dispute?.state === 'open') await tellDisputeOpened(deps, attempt, now.dispute.at).catch(() => undefined);
  const lost = now?.dispute?.state === 'closed' && now.dispute.outcome === 'lost';
  // A lost one's money is told of below, once what the bank gave back is written down: nobody is asked for it twice.
  if (moved && now !== null && !lost) await moneyMoved(deps, now);
  // The dispute as dated rows the app's ledger hears (LA21): its opening now; a close once the record follows it.
  const written = (as: PaymentAttempt) =>
    writeMoneyEvents(deps, as, event.dispute == null ? null : { amount: event.dispute.amount, currency: event.dispute.currency }).catch((error: unknown) => {
      deps.log?.warn({ attempt: attempt.id, err: error }, 'dispute noted; writing its money event failed, written when the record next follows');
    });
  // A lost one's sum is known only once the bank's money is written down below: what was refunded meanwhile is not in it.
  if (moved && now !== null) await written(lost ? { ...now, dispute: { ...now.dispute!, state: 'open', closedAt: null, outcome: null } } : now);
  if (now?.dispute?.state !== 'closed') return;
  // A lost dispute is money gone back, once; one since won gives it back.
  if (lost) {
    let made = false;
    try {
      made = await disputeLost(deps, now, event.dispute ?? null);
      if (moved || made) await written(now);
    } finally {
      // Told too when the event is heard a second time, after a server that stopped in between.
      if (moved || made) await moneyMoved(deps, now);
    }
  } else if (now.dispute.outcome === 'won') await disputeWon(deps, now);
}

/** When the provider says the dispute opened, or null. */
function openedAtOf(said: PaymentDispute | null | undefined): number | null {
  const at = said?.openedAt;
  return typeof at === 'number' && Number.isFinite(at) && at > 0 ? at : null;
}

/**
 * A refund that was on its way as a dispute was lost counted as part of what
 * the bank took (`disputeLost`). It failed after all, so the bank's own money
 * was that much more: written down now as a further row of the dispute, on
 * the day the bank decided. Under the payment's one writer.
 */
async function bankTookMore(held: MetaDb, attemptId: string, failed: RefundRow, at: number): Promise<RefundRow | null> {
  const attempt = await paymentAttemptsRepo(held).byId(attemptId);
  const took = attempt?.disputeTook ?? null;
  if (attempt === null || took === null || attempt.paymentRef === null || attempt.dispute?.outcome !== 'lost' || attempt.dispute.at !== took.dispute) return null;
  if (took.currency !== (attempt.takenCurrency ?? attempt.currency)) return null;
  const refunds = refundsRepo(held);
  const lost = { id: attempt.id, dispute: attempt.dispute };
  const counted = (await refunds.forAttempt(attemptId)).filter((row) => stands(row) && row.currency === took.currency && (isOfDispute(row, lost) || (row.source !== 'dispute' && row.createdAt >= took.since && row.createdAt <= took.until)));
  const amount = subtractAmounts(took.amount, sumAmounts(counted.map((row) => row.amount)), currencyScale(took.currency));
  if (amount === null || compareAmounts(amount, '0') !== 1) return null;
  const made = await refunds.create(
    {
      attemptId,
      paymentId: null,
      provider: attempt.provider,
      mode: attempt.mode,
      paymentRef: attempt.paymentRef,
      amount,
      currency: took.currency,
      reason: 'other',
      note: null,
      idempotencyKey: moreKeyOf(took.dispute, failed.id),
      source: 'dispute',
      requestedBy: null,
      state: 'succeeded',
      occurredAt: took.closedAt,
    },
    at,
  );
  if (!made.fresh) return null;
  await moveHold(held, attemptId, amount, at, true);
  return made.refund;
}

/** What the bank took besides, told and written to the record. */
async function tookMoreFollows(deps: RefundDeps, more: RefundRow): Promise<void> {
  const attempt = await paymentAttemptsRepo(deps.meta).byId(more.attemptId!);
  if (attempt === null) return;
  // Where refunds were to be all of it, the loss was told with the whole sum already.
  const own = attempt.dispute === null ? null : await refundsRepo(deps.meta).byKey(disputeKeyOf({ id: attempt.id, dispute: attempt.dispute }));
  if (own !== null) await tellDisputeLost(deps, attempt, { amount: more.amount, currency: more.currency, about: more.idempotencyKey }).catch(() => undefined);
  await followOrRetry(deps, more.id, attempt.id);
}

/**
 * A lost dispute: the amount disputed (or, when the provider did not say, what
 * was taken) is recorded as a refund the customer's bank made, done. Held
 * against the payment even past what was thought left (it happened), and the
 * record follows it. In another currency than was paid it is kept and
 * flagged, never held nor written. Keyed by the dispute, so it is made once.
 * Money already given back since the dispute started is this same money:
 * only the rest is counted. True when it wrote it down now.
 */
async function disputeLost(deps: DisputeDeps, lostOn: PaymentAttempt, said: PaymentDispute | null): Promise<boolean> {
  const paidIn = lostOn.takenCurrency ?? lostOn.currency;
  const currency = said?.currency ?? paidIn;
  const raw = said?.amount ?? (currency === paidIn ? lostOn.takenAmount : null);
  if (raw === null) return false;
  const scale = currencyScale(currency);
  const disputed = exactAmount(raw, scale) ?? raw;
  if (compareAmounts(disputed, '0') !== 1) return false;
  const at = nowOf(deps);
  // Read, decided and made as the attempt's one writer: a refund event decided at the same moment sees this row, or this sees its.
  const decided = await asAttemptWriter(deps.meta, lostOn.id, async (held, attempt) => {
    // Lost still (not won meanwhile), and about money taken.
    if (attempt.paymentRef === null || attempt.dispute === null || attempt.dispute.state !== 'closed' || attempt.dispute.outcome !== 'lost') return null;
    const dispute = { ...attempt, dispute: attempt.dispute };
    const key = disputeKeyOf(dispute);
    const heldRefunds = refundsRepo(held);
    const before = await heldRefunds.forAttempt(attempt.id);
    // Written down already, by its own row or by what it took besides a refund that failed.
    if (before.some((row) => row.idempotencyKey === key || (isOfDispute(row, dispute) && stands(row)))) return null;
    // Money given back since the dispute started is this same money (a PayPal seller settles a dispute by refunding:
    // "refunded", then "resolved, buyer's favour"). It started when the provider opened it, when it says: the close
    // may be the first event heard of it, after the refund that settled it. Only the rest is counted here.
    const opened = openedAtOf(said);
    const since = opened === null ? attempt.dispute.at : Math.min(attempt.dispute.at, opened);
    const covered = before.filter((row) => row.source !== 'dispute' && row.currency === currency && row.createdAt >= since && stands(row));
    await paymentAttemptsRepo(held).setDisputeTook(attempt.id, { dispute: attempt.dispute.at, amount: disputed, currency, since, until: at, closedAt: attempt.dispute.closedAt ?? at });
    const amount = covered.reduce<string | null>((left, row) => (left === null ? null : subtractAmounts(left, row.amount, scale)), disputed) ?? disputed;
    if (compareAmounts(amount, '0') !== 1) return { kind: 'covered', key } as const;
    // Owed, and seen to by a person, who may have paid it another way: with the bank's, the customer has more than they paid.
    const ticked = givenOtherwise(attempt, before, { how: 'checked' });
    const back = sumAmounts([ticked, amount, attempt.refundCommitted]);
    const seenTo = compareAmounts(ticked, '0') === 1 && attempt.takenAmount !== null && compareAmounts(back, attempt.takenAmount) === 1 ? ticked : null;
    const made = await heldRefunds.create(
      {
        attemptId: attempt.id,
        paymentId: null,
        provider: attempt.provider,
        mode: attempt.mode,
        paymentRef: attempt.paymentRef,
        amount,
        currency,
        reason: 'other',
        note: null,
        idempotencyKey: key,
        source: 'dispute',
        requestedBy: null,
        state: 'succeeded',
        // The day the bank decided, kept with the row: the dispute's own moment moves on if it is decided again.
        occurredAt: attempt.dispute.closedAt ?? at,
      },
      at,
    );
    if (!made.fresh) return null;
    if (currency !== paidIn) await heldRefunds.setProblem(made.refund.id, 'CURRENCY_DIFFERS', at);
    else await moveHold(held, attempt.id, amount, at, true);
    return { kind: 'made', key, refund: made.refund, seenTo } as const;
  });
  if (decided === null) return false;
  if (decided.kind === 'covered') {
    await tellDisputeLost(deps, lostOn, { amount: disputed, currency, about: decided.key }).catch(() => undefined);
    return false;
  }
  await tellDisputeLost(deps, lostOn, { amount: decided.refund.amount, currency: decided.refund.currency, about: decided.key }).catch(() => undefined);
  if (decided.seenTo !== null) await tellPaidTwice(deps, lostOn, { owed: decided.seenTo, back: decided.refund, about: decided.key }).catch(() => undefined);
  if (currency !== paidIn) return true;
  await recordFollowsDispute(deps, decided.refund.id, lostOn.id);
  return true;
}

/**
 * A dispute recorded lost, then won (the provider read a chargeback being
 * filed as lost; the bank then decided for the seller): the money came back.
 * Its rows are undone the way a refund done and then failed is: they fail, what
 * they held is given back, and the record follows. A refund the provider
 * reported that the row had taken on (a seller's settling refund) happened,
 * and stays.
 */
async function disputeWon(deps: DisputeDeps, wonOn: PaymentAttempt): Promise<void> {
  const at = nowOf(deps);
  const undone = await asAttemptWriter(deps.meta, wonOn.id, async (held, attempt) => {
    if (attempt.dispute === null || attempt.dispute.state !== 'closed' || attempt.dispute.outcome !== 'won') return null;
    const heldRefunds = refundsRepo(held);
    const won = { id: attempt.id, dispute: attempt.dispute };
    const undone: RefundRow[] = [];
    for (const row of await heldRefunds.forAttempt(attempt.id)) {
      if (!isOfDispute(row, won) || row.state !== 'succeeded' || row.providerRefundId !== null) continue;
      if (!(await heldRefunds.move(row.id, 'failed', { failureMessage: 'The dispute was won: the money came back.' }, at))) continue;
      // A row in another currency held nothing.
      if (row.problemCode !== 'CURRENCY_DIFFERS') await moveHold(held, attempt.id, `-${row.amount}`, at);
      undone.push(row);
    }
    // Heard once all of it is here again: what is owed of it is worked out from the whole.
    for (const row of undone) await deps.onMoneyMoved?.(attempt, { held, refund: { ...row, state: 'failed', updatedAt: at } });
    return undone;
  });
  if (undone === null || undone.length === 0) return;
  for (const row of undone) await recordFollowsDispute(deps, row.id, wonOn.id);
  await moneyMoved(deps, wonOn);
}

/** The record follows a dispute's row: here when the record's sources are at hand, else through the refund job. */
async function recordFollowsDispute(deps: DisputeDeps, refundId: string, attemptId: string): Promise<void> {
  if (deps.sources !== undefined) await followOrRetry({ ...deps, sources: deps.sources }, refundId, attemptId);
  else if (deps.enqueue !== undefined) await enqueueRefund(deps.enqueue, { refundId }).catch(() => false);
}

// ─── Notices ────────────────────────────────────────────────────────────────
//
// Told in test mode too, its title marked "Test": a shop sets up in test
// mode first, and sees there the notices it will get once it is live. The
// demo service's are not told: it is a rehearsal with no money behind it.

/** Whether a notice about this service is told at all (in either mode). */
function told(provider: string): boolean {
  return provider !== DEMO_PAYMENT_KEY;
}

async function tellRefundFailed(deps: Pick<RefundDeps, 'meta' | 'notices'>, refund: RefundRow): Promise<void> {
  if (deps.notices === undefined || !told(refund.provider)) return;
  const test = refund.mode !== 'live';
  const attempt = refund.attemptId === null ? null : await paymentAttemptsRepo(deps.meta).byId(refund.attemptId);
  const paidWith = (attempt?.paidWith as { label?: string } | null)?.label ?? providerName(refund.provider);
  await tellPaymentManagers(deps.notices, {
    kind: 'payments.refund-failed',
    about: `refund-failed:${refund.id}`,
    urgent: true,
    actionUrl: '/studio/payments?tab=activity',
    words: (locale) => ({
      title: test ? { key: 'refundFailed.titleTest', fallback: 'Test refund failed' } : { key: 'refundFailed.title', fallback: 'Refund failed' },
      body: neverSent(refund)
        ? { key: 'refundFailed.bodyUnsent', fallback: '{amount} to {paidWith}. Nothing was sent yet. Check at the payment service that nobody gave it back by hand, then send it.' }
        : neverAnswered(refund)
        ? { key: 'refundFailed.bodyUnanswered', fallback: '{amount} to {paidWith}. The payment service never answered, so it may have been made. Look there first.' }
        : { key: 'refundFailed.body', fallback: '{amount} to {paidWith}' },
      values: { amount: noticeMoney(refund.amount, refund.currency, locale), paidWith },
    }),
  });
}

/** The key of a refund that starts by itself after a move, before its payment's id (`refund-moves.ts`). */
export const AUTO_REFUND_MARK = 'auto:';

/** Whether a refund is the one that started by itself when what was paid for was cancelled. */
export function givesBackByItself(refund: Pick<RefundRow, 'source' | 'idempotencyKey'>): boolean {
  return refund.source === 'auto' && refund.idempotencyKey.startsWith(AUTO_REFUND_MARK);
}

/** The payment managers are told of an automatic refund once, when the service took it. */
export async function tellGivenByItself(deps: Pick<RefundDeps, 'meta' | 'notices'>, refund: RefundRow): Promise<void> {
  if (deps.notices === undefined || refund.attemptId === null) return;
  const attempt = await paymentAttemptsRepo(deps.meta).byId(refund.attemptId);
  if (attempt === null) return;
  const { connectionId, tableName } = attempt.payable;
  const profile = connectionId === null || tableName === null ? null : await payableProfilesRepo(deps.meta).byTable(connectionId, tableName);
  await tellPaymentManagers(deps.notices, {
    kind: 'payments.auto-refund',
    about: `auto-refund:${attempt.id}`,
    words: (locale) => ({
      // A try-out's refund is told as one, or it reads as a customer's.
      title: attempt.mode !== 'live' ? { key: 'autoRefund.titleTest', fallback: 'Test payment refunded automatically' } : { key: 'autoRefund.title', fallback: 'Refunded automatically' },
      body: { key: 'autoRefund.body', fallback: '{amount} for {label}, after its free cancellation in {app}' },
      values: { amount: noticeMoney(refund.amount, refund.currency, locale), label: attempt.payableLabel, app: profile?.ownerApp ?? '' },
    }),
  }).catch(() => 0);
}

async function tellMadeAtProvider(deps: RefundDeps, attempt: PaymentAttempt, refund: RefundRow): Promise<void> {
  if (deps.notices === undefined || !told(refund.provider)) return;
  const test = refund.mode !== 'live';
  await tellPaymentManagers(deps.notices, {
    kind: 'payments.needs-look',
    about: `refund-at-provider:${refund.id}`,
    actionUrl: '/studio/payments?tab=activity',
    words: (locale) => ({
      title: test ? { key: 'look.titleTest', fallback: 'A test payment needs a look' } : { key: 'look.title', fallback: 'A payment needs a look' },
      body: { key: 'look.refundedThere', fallback: 'Refunded in the {provider} dashboard: {amount} on {label}. Recorded.' },
      values: { provider: providerName(refund.provider), amount: noticeMoney(refund.amount, refund.currency, locale), label: attempt.payableLabel },
    }),
  });
}

async function tellDisputeOpened(deps: Pick<RefundDeps, 'notices'>, attempt: PaymentAttempt, openedAt: number): Promise<void> {
  if (deps.notices === undefined || !told(attempt.provider)) return;
  const test = attempt.mode !== 'live';
  await tellPaymentManagers(deps.notices, {
    kind: 'payments.dispute',
    // Once per dispute: keyed by when this one opened, not by the one before it.
    about: `dispute:${attempt.id}:${String(openedAt)}`,
    urgent: true,
    actionUrl: '/studio/payments?tab=activity',
    words: () => ({
      title: test ? { key: 'dispute.titleTest', fallback: 'Test dispute opened' } : { key: 'dispute.title', fallback: 'Dispute opened' },
      body: { key: 'dispute.bodyNoDate', fallback: '{label} · answer it in the {provider} dashboard' },
      values: { label: attempt.payableLabel, provider: providerName(attempt.provider) },
    }),
  });
}

/** A lost dispute: the money went back to the customer. Once per dispute (keyed like its refund row). */
async function tellDisputeLost(deps: Pick<RefundDeps, 'notices'>, attempt: PaymentAttempt, refund: { amount: string; currency: string; about: string }): Promise<void> {
  if (deps.notices === undefined || !told(attempt.provider)) return;
  const test = attempt.mode !== 'live';
  await tellPaymentManagers(deps.notices, {
    kind: 'payments.dispute',
    about: `lost:${refund.about}`,
    urgent: true,
    actionUrl: '/studio/payments?tab=activity',
    words: (locale) => ({
      title: test ? { key: 'dispute.lostTitleTest', fallback: 'Test dispute lost' } : { key: 'dispute.lostTitle', fallback: 'Dispute lost' },
      body: { key: 'dispute.lostBody', fallback: '{label} · {amount} went back to the customer' },
      values: { label: attempt.payableLabel, amount: noticeMoney(refund.amount, refund.currency, locale) },
    }),
  });
}

/** Money that was owed was ticked off by a person, and the bank gave it back as well: once per dispute. */
async function tellPaidTwice(deps: Pick<RefundDeps, 'notices'>, attempt: PaymentAttempt, both: { owed: string; back: Pick<RefundRow, 'amount' | 'currency'>; about: string }): Promise<void> {
  if (deps.notices === undefined || !told(attempt.provider)) return;
  const test = attempt.mode !== 'live';
  await tellPaymentManagers(deps.notices, {
    kind: 'payments.needs-look',
    about: `twice:${both.about}`,
    urgent: !test,
    actionUrl: '/studio/payments?tab=activity',
    words: (locale) => ({
      title: test ? { key: 'look.titleTest', fallback: 'A test payment needs a look' } : { key: 'look.paidTwiceTitle', fallback: 'A refund may have been paid twice' },
      body: test
        ? { key: 'look.paidTwiceTest', fallback: 'The refund of {amount} for {label} was marked as checked, and then the dispute was lost. It is a test payment: no money was paid.' }
        : { key: 'look.paidTwice', fallback: 'The refund of {amount} for {label} was marked as checked, and then the dispute was lost: the bank gave the customer {back} as well. If you paid the refund another way, both were paid. Ask the customer to return one of them.' },
      values: { amount: noticeMoney(both.owed, attempt.takenCurrency ?? attempt.currency, locale), back: noticeMoney(both.back.amount, both.back.currency, locale), label: attempt.payableLabel },
    }),
  });
}

// ─── The job ────────────────────────────────────────────────────────────────

const jobPayload = z.union([
  z.object({ refundId: z.string().min(1).max(64) }).strict(),
  z.object({ provider: z.string().min(1).max(80), mode: z.enum(['test', 'live']), refundRef: z.string().min(1).max(255), eventId: z.string().min(1).max(64).optional() }).strict(),
]);

/**
 * The refund job: one refund asked about again (by id), or a refund event
 * followed (by the provider's id). It throws when the provider cannot be
 * asked, so it is tried again; the event that queued it is marked handled
 * only once it was followed.
 */
export function registerPaymentsRefundHandler(registry: JobRegistry, deps: RefundDeps): void {
  registry.registerJobHandler(
    PAYMENTS_REFUND_JOB,
    jobPayload,
    async (payload) => {
      if ('refundId' in payload) {
        const refund = await settleRefund(deps, payload.refundId, { strict: true });
        if (refund !== null) await followStrict(deps, refund.id);
        return { state: refund?.state ?? 'gone' };
      }
      // The event's moment dates a refund the service dates by nothing else (LA21).
      const heard = payload.eventId === undefined ? null : await paymentEventsRepo(deps.meta).byId(payload.eventId);
      const refund = await refundEvent(deps, { provider: payload.provider, mode: payload.mode, refundRef: payload.refundRef, occurredAt: heard === null ? null : eventMomentOf(heard) });
      if (refund !== null) await followStrict(deps, refund.id);
      if (payload.eventId !== undefined) await paymentEventsRepo(deps.meta).markProcessed(payload.eventId, nowOf(deps));
      return { state: refund?.state ?? 'not-ours' };
    },
    { internal: true },
  );
}

/** When a stored event happened, as its body says, else when it was received (`events.ts` `occurredAtOf`). */
function eventMomentOf(event: { body?: unknown; receivedAt: number }): number {
  const at = (event.body as { occurredAt?: unknown } | null | undefined)?.occurredAt;
  return typeof at === 'number' && Number.isFinite(at) && at > 0 ? at : event.receivedAt;
}

/** In the job: a refund the record has yet to follow is written now, and a failure throws, so the job tries again. */
async function followStrict(deps: RefundDeps, refundId: string): Promise<void> {
  const refund = await refundsRepo(deps.meta).byId(refundId);
  if (refund === null || refund.attemptId === null || !recordBehind(refund)) return;
  await followRecord(deps, refund.attemptId);
}

/** Queues the refund job. A second queue of the same while one waits is "already queued". */
export async function enqueueRefund(
  enqueue: NonNullable<RefundDeps['enqueue']>,
  payload: { refundId: string } | { provider: string; mode: PaymentMode; refundRef: string; eventId?: string },
): Promise<boolean> {
  const dedupeKey = 'refundId' in payload ? `payments-refund:${payload.refundId}` : `payments-refund-event:${payload.provider}:${payload.mode}:${payload.refundRef}`;
  try {
    await enqueue({ kind: PAYMENTS_REFUND_JOB, payload: { ...payload }, dedupeKey, maxAttempts: PAYMENTS_REFUND_MAX_ATTEMPTS });
    return true;
  } catch (error) {
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }
}

/**
 * Refunds still on their way for a while: asked about again (the sweep's net
 * under a missed event); and refunds the record has not followed yet (a write
 * that failed), written again.
 */
export async function pickUpRefunds(deps: Pick<RefundDeps, 'meta' | 'enqueue' | 'now'>): Promise<number> {
  if (deps.enqueue === undefined) return 0;
  const refunds = refundsRepo(deps.meta);
  let queued = 0;
  for (const refund of [...(await refunds.waiting(nowOf(deps) - REFUND_ASK_AFTER_MS, 100)), ...(await refunds.unfollowed(100))]) {
    if (await enqueueRefund(deps.enqueue, { refundId: refund.id })) queued += 1;
  }
  return queued;
}
