// SPDX-License-Identifier: MIT
/**
 * CHARGES ON A CARD READER: the till asks, the engine drives the reader.
 *
 *  1. The cashier presses Card. The engine reads the record again (what is due
 *     now, never the till's figure; a part payment may ask less), and inserts
 *     the attempt BEFORE the reader is asked, holding the reader for this
 *     charge alone (one charge on a reader at a time, whichever till sent it).
 *  2. The amount is sent to the reader with the attempt's own key: sent again
 *     (a lost answer, a crash after the send), it is the same charge.
 *  3. A short job asks the reader where the charge stands, every second,
 *     outbound only (no webhook: a server on the shop's own computer works),
 *     and re-queues itself. The till reads the attempt, not the reader, so a
 *     reloaded till picks the charge up again.
 *  4. Taken: the attempt says what was asked, the tip, the card's last four
 *     and approval code, and the record job writes the payment into the app's
 *     payments table like any other (the tip beside it, `record.ts`).
 *
 * NEVER GIVEN UP BLIND. A send whose answer never came is sent again with the
 * same key, never failed; a reader off the network for two minutes is asked
 * to take the amount off, and then asked where the charge stands, because a
 * card tapped a moment before the cancel is a payment; a cancel the cashier
 * presses is the same. Only the reader's own answer ends a charge.
 *
 * NEVER SENT AGAIN LATE. A payment service knows a send by its key for about a
 * day. After that the same key is a new charge, and the amount would be on the
 * reader a second time. So a lost send goes by the rule of a lost refund
 * (`refund-again.ts`): again with its key for 20 hours after the first time,
 * not at all in the hour after that, and then never. A card reader service
 * cannot be asked what became of a send without its reference, so a person
 * looks: the charge is closed as unanswered (`READER_NO_ANSWER`), never as
 * "nothing was taken", and the reader and the record are free again. The same
 * where a second try is refused in a way that says nothing of the first.
 *
 * A charge whose reference is known is asked about for as long as it takes:
 * that only reads, and puts nothing on the reader.
 *
 * An answer that still comes after that is not lost: the amount is taken off
 * the reader (nobody waits there any more) and the charge read once more. A
 * card that was charged is recorded, once, and the mark goes.
 */
import { compareAmounts, isProviderError, type ReaderChargeState } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { jobsRepo, paymentAttemptsRepo, paymentReadersRepo, READER_NO_ANSWER, type MetaDb, type PayableRef, type PaymentAttempt } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { newAttemptNonce } from './checkout.js';
import { readServiceClock, serviceTime } from './clock.js';
import { exactAmount, resolvePayable, type PayableSources } from './payables.js';
import { enqueueRecord } from './record.js';
import { AHEAD_MS, byItsAge } from './refund-again.js';
import type { TerminalLookup } from './terminals.js';

export const PAYMENTS_READER_POLL_JOB = 'payments.reader-poll';
/** How often the reader is asked while a charge is on it. */
export const READER_POLL_MS = 1_000;
/** A reader off the network this long: the amount is taken off it (and the charge then read once more). */
export const READER_OFFLINE_MS = 2 * 60_000;
/** A service that does not answer is asked less and less often, at least this often. */
const SLOWEST_POLL_MS = 60_000;
/** A charge on its way that nothing has looked at for this long lost its job (the server stopped): it gets a new one. */
const LEFT_ALONE_MS = 2 * 60_000;

type Enqueue = (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number; runAt?: number }) => Promise<unknown>;

export interface ReaderChargeDeps {
  meta: MetaDb;
  sources: PayableSources;
  terminalFor: (key: string, mode: 'test' | 'live') => Promise<TerminalLookup>;
  enqueue: Enqueue;
  now?: () => number;
  log?: { warn(fields: object, message: string): void };
}

/** Why a charge did not go to the reader, said to the cashier. */
export type ChargeRefusal = 'not-payable' | 'amount' | 'reader-unknown' | 'reader-busy' | 'reader-offline' | 'service';

export type ChargeStart = { ok: true; attempt: PaymentAttempt } | { ok: false; reason: ChargeRefusal; message: string };

const ON_THE_WAY: ReadonlySet<string> = new Set(['creating', 'open', 'processing']);
/** What a reader says once a charge is over. */
const ENDED: ReadonlySet<string> = new Set(['succeeded', 'declined', 'cancelled']);
const sendKey = (attempt: { id: string }): string => `${attempt.id}:send`;

const pollKeys = (attemptId: string): string => `${PAYMENTS_READER_POLL_JOB}:${attemptId}:`;

/**
 * Queues look number `tick` at a charge. A look that queues the next one counts on: under its own number, which it still
 * holds while it runs, nothing would be queued. `tipping`: how it was sent, while it may have to be sent again.
 */
async function queuePoll(deps: Pick<ReaderChargeDeps, 'enqueue'>, attemptId: string, tick: number, at: number, how: { wait?: number; tipping?: boolean } = {}): Promise<void> {
  const payload = { attemptId, tick, ...(how.tipping === undefined ? {} : { tipping: how.tipping }) };
  await deps.enqueue({ kind: PAYMENTS_READER_POLL_JOB, payload, dedupeKey: `${pollKeys(attemptId)}${String(tick)}`, maxAttempts: 30, runAt: at + (how.wait ?? READER_POLL_MS) });
}

/** One second, two, four, up to a minute. */
const slower = (tick: number): number => Math.min(READER_POLL_MS * 2 ** Math.min(tick, 6), SLOWEST_POLL_MS);

/** The clock a charge's first send is counted from: this server's, unless the service said that it is far off. */
function firstSentAt(provider: string, at: number): number {
  const theirs = serviceTime(provider, at);
  return Math.abs(theirs - at) > AHEAD_MS ? theirs : at;
}

/** What may be done now with a send whose answer was lost: the rule of a lost refund. */
const sendAge = (attempt: PaymentAttempt, at: number): ReturnType<typeof byItsAge> => byItsAge({ sentAt: null, createdAt: attempt.createdAt, unsent: false }, serviceTime(attempt.provider, at));

/** A charge a person was told of as unanswered. */
const wasLeft = (attempt: PaymentAttempt): boolean => attempt.state === 'failed' && attempt.problem?.code === READER_NO_ANSWER;

/** Nothing says whether the reader took the card, and nothing will: a person looks. */
async function leaveToAPerson(deps: ReaderChargeDeps, attempt: PaymentAttempt, at: number): Promise<void> {
  const left = await paymentAttemptsRepo(deps.meta).leaveUnanswered(attempt.id, 'The payment service never answered, so the card may have been charged. Look there first, before you charge it again.', at);
  if (left) deps.log?.warn({ attempt: attempt.id, provider: attempt.provider, mode: attempt.mode }, 'charge sent to a card reader and never answered: the card may have been charged, so a person looks');
}

/** Puts a record's amount on a paired reader. */
export async function startReaderCharge(
  deps: ReaderChargeDeps,
  input: { ref: PayableRef; readerId: string; amount?: string | null; tipping: boolean; by: string | null },
): Promise<ChargeStart> {
  const at = (deps.now ?? Date.now)();
  const reader = await paymentReadersRepo(deps.meta).byId(input.readerId);
  if (reader === null) return { ok: false, reason: 'reader-unknown', message: 'This reader is not paired.' };
  const payable = await resolvePayable(deps.sources, input.ref, { mode: reader.mode });
  if (payable === null || payable.refusal !== null) return { ok: false, reason: 'not-payable', message: payable?.refusal?.message ?? 'This record cannot be paid now.' };
  // What is due now, read again: the till may ask less (a part payment), never more.
  const scale = currencyScale(payable.currency);
  const amount = input.amount == null ? payable.due : exactAmount(input.amount, scale);
  if (amount === null || compareAmounts(amount, '0') !== 1 || compareAmounts(amount, payable.due) === 1) {
    return { ok: false, reason: 'amount', message: `At most ${payable.due} ${payable.currency} can be taken.` };
  }
  const lookup = await deps.terminalFor(reader.provider, reader.mode);
  if (!lookup.ok) return { ok: false, reason: 'service', message: lookup.message };
  const attempts = paymentAttemptsRepo(deps.meta);
  const attempt = await attempts.create(
    { provider: reader.provider, mode: reader.mode, accountId: null, payable: input.ref, payableLabel: payable.label, amount, currency: payable.currency, linkId: null, nonce: newAttemptNonce(), createdBy: input.by, readerId: reader.id },
    firstSentAt(reader.provider, at),
  );
  if (attempt === null) {
    // This record's charge already on its way (a reloaded till): picked up again, never sent twice.
    const held = await attempts.openFor(input.ref, reader.mode);
    if (held?.reader !== null && held !== null && ON_THE_WAY.has(held.state)) return { ok: true, attempt: held };
    return { ok: false, reason: 'reader-busy', message: `${reader.label} is taking another payment.` };
  }
  return { ok: true, attempt: await send(deps, attempt, lookup, at, { tipping: input.tipping, tick: 0, first: true }) };
}

/** The refusals after which nothing is on the reader, whatever an earlier send came to: the service knows this charge by its key. */
const NOTHING_ON_IT: ReadonlySet<string> = new Set(['READER_BUSY', 'READER_OFFLINE']);
/** The refusals of a first send: it did not reach the reader. */
const REFUSED: ReadonlySet<string> = new Set([...NOTHING_ON_IT, 'NOT_FOUND', 'CREDENTIALS_REFUSED', 'PERMISSION_MISSING', 'INVALID_REQUEST']);

/** Sends (or sends again, with the same key) the amount to the reader. A refusal the reader gave ends the charge; a silence does not. */
async function send(deps: ReaderChargeDeps, attempt: PaymentAttempt, lookup: Extract<TerminalLookup, { ok: true }>, at: number, how: { tipping: boolean; tick: number; first?: true }): Promise<PaymentAttempt> {
  const attempts = paymentAttemptsRepo(deps.meta);
  const asItIs = async (): Promise<PaymentAttempt> => (await attempts.byId(attempt.id)) ?? attempt;
  const reader = attempt.reader === null ? null : await paymentReadersRepo(deps.meta).byId(attempt.reader.readerId);
  if (reader === null) {
    if (how.first) await attempts.move(attempt.id, 'failed', { problem: { code: 'READER_GONE', message: 'The reader was unpaired.' } }, at);
    else await leaveToAPerson(deps, attempt, at);
    return asItIs();
  }
  const sent = await lookup.terminal.sendToReader({ readerId: reader.readerRef, amount: attempt.reader?.asked ?? attempt.amount, currency: attempt.currency, attemptId: attempt.id, idempotencyKey: sendKey(attempt), tipping: how.tipping });
  if (isProviderError(sent)) {
    if (NOTHING_ON_IT.has(sent.code) || (how.first && REFUSED.has(sent.code))) {
      await attempts.move(attempt.id, 'failed', { problem: { code: sent.code, message: sent.providerMessage } }, at);
    } else if (REFUSED.has(sent.code)) {
      // This try was refused (the key was taken back, say). The one before it may have reached the reader all the same.
      await leaveToAPerson(deps, attempt, at);
    } else {
      // It may have reached the reader: asked again.
      await queuePoll(deps, attempt.id, how.tick + 1, at, { tipping: how.tipping, wait: slower(how.tick) });
    }
    return asItIs();
  }
  if (await attempts.move(attempt.id, 'open', { providerRef: sent.ref }, at)) await follow(deps, (await attempts.byId(attempt.id))!, sent, at, how.tick);
  else {
    // Another server left it to a person while this one waited for the answer.
    const now = await asItIs();
    if (wasLeft(now)) await followLate(deps, now, sent.ref, at, how.tick);
  }
  return asItIs();
}

/**
 * The answer to a charge a person was told of came after all. Nobody waits at the reader any more: the amount is taken
 * off it, and the charge read once more. While another charge is on the reader it is only read, so that one stays.
 */
async function followLate(deps: ReaderChargeDeps, attempt: PaymentAttempt, ref: string, at: number, tick: number): Promise<void> {
  const attempts = paymentAttemptsRepo(deps.meta);
  const hold = await attempts.answeredLate(attempt.id, ref, at);
  if (hold === null) return;
  const now = (await attempts.byId(attempt.id)) ?? attempt;
  if (hold === 'held') return cancelThenRead(deps, now, at, tick);
  const lookup = await deps.terminalFor(attempt.provider, attempt.mode);
  const state = lookup.ok ? await lookup.terminal.readerStatus(ref) : null;
  if (state === null || isProviderError(state) || !ENDED.has(state.status)) return queuePoll(deps, attempt.id, tick + 1, at, { wait: slower(tick) });
  await follow(deps, now, state, at, tick);
}

/** What the reader said moves the attempt; still on its way, the next look is queued. */
async function follow(deps: ReaderChargeDeps, attempt: PaymentAttempt, state: ReaderChargeState, at: number, tick: number): Promise<void> {
  const attempts = paymentAttemptsRepo(deps.meta);
  switch (state.status) {
    case 'succeeded': {
      const label = state.brand === null ? (state.last4 === null ? 'Card' : `••${state.last4}`) : state.last4 === null ? state.brand : `${state.brand} ••${state.last4}`;
      const moved = await attempts.move(
        attempt.id,
        'succeeded',
        {
          takenAmount: state.amount,
          takenCurrency: state.currency,
          paymentRef: state.paymentRef,
          paidWith: { method: 'card', label, delayed: false, ...(state.brand === null ? {} : { brand: state.brand }) },
          tipAmount: state.tip ?? '0',
          approvalCode: state.approvalCode,
          cardLast4: state.last4,
          interac: state.interac,
          settledAt: at,
        },
        at,
      );
      if (moved) await enqueueRecord(deps.enqueue, attempt.id);
      return;
    }
    case 'declined': {
      const problem = { code: 'DECLINED', message: state.failureMessage ?? 'The card was declined.' };
      if (wasLeft(attempt)) await attempts.nothingTaken(attempt.id, problem, at);
      else await attempts.move(attempt.id, 'failed', { problem }, at);
      return;
    }
    case 'cancelled':
      if (wasLeft(attempt)) await attempts.nothingTaken(attempt.id, { code: 'CANCELLED', message: 'The amount was taken off the reader. No card was charged.' }, at);
      else await attempts.move(attempt.id, 'cancelled', {}, at);
      return;
    case 'offline':
      if (at - attempt.updatedAt >= READER_OFFLINE_MS) {
        await cancelThenRead(deps, attempt, at, tick);
        return;
      }
      await queuePoll(deps, attempt.id, tick + 1, at);
      return;
    default:
      await queuePoll(deps, attempt.id, tick + 1, at);
  }
}

/** Takes the amount off the reader, then reads where the charge stands: a card tapped first is a payment. */
async function cancelThenRead(deps: ReaderChargeDeps, attempt: PaymentAttempt, at: number, tick: number): Promise<void> {
  const again = (): Promise<void> => queuePoll(deps, attempt.id, tick + 1, at, wasLeft(attempt) ? { wait: slower(tick) } : {});
  const lookup = await deps.terminalFor(attempt.provider, attempt.mode);
  if (!lookup.ok || attempt.providerRef === null) return again();
  const cancelled = await lookup.terminal.cancelOnReader(attempt.providerRef);
  const state = isProviderError(cancelled) ? await lookup.terminal.readerStatus(attempt.providerRef) : cancelled;
  if (isProviderError(state)) return again();
  // A reader still off the network keeps the charge on it: asked again later, never ended blind.
  if (state.status === 'offline' || state.status === 'waiting' || state.status === 'on_reader') return again();
  await follow(deps, attempt, state, at, tick);
}

/** A charge whose send was never answered: sent again with the same key while it is the same charge, and later a person's. */
async function sendAgain(deps: ReaderChargeDeps, attempt: PaymentAttempt, at: number, how: { tipping: boolean; tick: number }): Promise<void> {
  const later = (): Promise<void> => queuePoll(deps, attempt.id, how.tick + 1, at, { tipping: how.tipping, wait: slower(how.tick) });
  const lookup = await deps.terminalFor(attempt.provider, attempt.mode);
  // The service's own clock first: this server's may have been set back, and an old charge would look new.
  const reached = lookup.ok && (await readServiceClock(attempt.provider, lookup.terminal));
  const age = sendAge(attempt, at);
  // The service there or not: it could not say what became of the charge.
  if (age === 'ask-first') return leaveToAPerson(deps, attempt, at);
  if (!lookup.ok || !reached || age === 'wait') return later();
  // Another server may have seen to it while the clock was read.
  const now = await paymentAttemptsRepo(deps.meta).byId(attempt.id);
  if (now?.state === 'creating' && now.providerRef === null) await send(deps, now, lookup, at, how);
}

/** The job: one look at the reader. */
export async function pollReaderCharge(deps: ReaderChargeDeps, attemptId: string, tick = 0, tipping = false): Promise<string> {
  const at = (deps.now ?? Date.now)();
  const attempts = paymentAttemptsRepo(deps.meta);
  const attempt = await attempts.byId(attemptId);
  if (attempt === null || attempt.reader === null) return attempt?.state ?? 'gone';
  const late = wasLeft(attempt) && attempt.providerRef !== null;
  if (!late && !ON_THE_WAY.has(attempt.state)) return attempt.state;
  const stands = async (): Promise<string> => (await attempts.byId(attempt.id))?.state ?? 'gone';
  if (attempt.providerRef === null) {
    await sendAgain(deps, attempt, at, { tipping, tick });
    return stands();
  }
  if (late) {
    await followLate(deps, attempt, attempt.providerRef, at, tick);
    return stands();
  }
  const lookup = await deps.terminalFor(attempt.provider, attempt.mode);
  if (!lookup.ok) {
    await queuePoll(deps, attempt.id, tick + 1, at);
    return 'waiting';
  }
  // However old the charge is: this only reads.
  const state = await lookup.terminal.readerStatus(attempt.providerRef);
  if (isProviderError(state)) {
    await queuePoll(deps, attempt.id, tick + 1, at);
    return 'waiting';
  }
  await follow(deps, attempt, state, at, tick);
  return stands();
}

/** The cashier's Cancel: the amount taken off the reader, then the charge read once more. */
export async function cancelReaderCharge(deps: ReaderChargeDeps, attemptId: string): Promise<PaymentAttempt | null> {
  const at = (deps.now ?? Date.now)();
  const attempts = paymentAttemptsRepo(deps.meta);
  const attempt = await attempts.byId(attemptId);
  if (attempt === null || attempt.reader === null) return null;
  if (ON_THE_WAY.has(attempt.state)) {
    if (attempt.providerRef !== null) await cancelThenRead(deps, attempt, at, 0);
    // Nothing to take off by yet: its own look sends it again, or leaves it to a person.
    else if (!(await jobsRepo(deps.meta).anyActiveOf(pollKeys(attempt.id)))) await queuePoll(deps, attempt.id, 0, at);
  }
  return attempts.byId(attemptId);
}

/**
 * Charges that hold a reader while nothing looks at them any more (the server stopped in the middle, or their job was
 * given up): looked at again, or their reader would never be free.
 */
export async function pickUpReaderCharges(deps: Pick<ReaderChargeDeps, 'meta' | 'enqueue' | 'now'>): Promise<number> {
  const at = (deps.now ?? Date.now)();
  let queued = 0;
  for (const attempt of await paymentAttemptsRepo(deps.meta).holdingReaders(at - LEFT_ALONE_MS, at + LEFT_ALONE_MS)) {
    if (await jobsRepo(deps.meta).anyActiveOf(pollKeys(attempt.id))) continue;
    await queuePoll(deps, attempt.id, 0, at);
    queued += 1;
  }
  return queued;
}

/**
 * Where a charge stands, as the till shows it: `sending` to the reader,
 * `on_reader` waiting for the card ("On the reader…"), `processing` once the
 * card was presented and the service is deciding, then `paid`, `declined`,
 * `cancelled` or `failed`. `unanswered`: the service never answered, and the
 * card may have been charged. The card's brand and last four once it is paid.
 */
export function chargeView(attempt: PaymentAttempt): { attemptId: string; state: 'sending' | 'on_reader' | 'processing' | 'paid' | 'declined' | 'cancelled' | 'failed' | 'unanswered'; amount: string; currency: string; tip: string | null; brand: string | null; last4: string | null; message: string | null } {
  const brand = (attempt.paidWith as { brand?: unknown } | null)?.brand;
  const state =
    attempt.state === 'creating'
      ? 'sending'
      : attempt.state === 'open'
        ? 'on_reader'
        : attempt.state === 'processing'
          ? 'processing'
          : attempt.state === 'succeeded' || attempt.state === 'recording' || attempt.state === 'recorded'
          ? 'paid'
          : attempt.state === 'cancelled' || attempt.state === 'expired' || attempt.state === 'abandoned'
            ? 'cancelled'
            : attempt.problem?.code === 'DECLINED'
              ? 'declined'
              : wasLeft(attempt)
                ? 'unanswered'
                : 'failed';
  return { attemptId: attempt.id, state, amount: attempt.reader?.asked ?? attempt.amount, currency: attempt.currency, tip: attempt.reader?.tip ?? null, brand: typeof brand === 'string' && brand !== '' ? brand : null, last4: attempt.reader?.last4 ?? null, message: attempt.problem?.message ?? null };
}

const pollPayload = z.object({ attemptId: z.string().min(1).max(64), tick: z.number().int().nonnegative().optional(), tipping: z.boolean().optional() }).strict();

export function registerReaderPollHandler(registry: JobRegistry, deps: ReaderChargeDeps): void {
  registry.registerJobHandler(PAYMENTS_READER_POLL_JOB, pollPayload, async (payload) => ({ state: await pollReaderCharge(deps, payload.attemptId, payload.tick ?? 0, payload.tipping ?? false) }), { internal: true });
}
