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
 *     and re-queues itself. It has places of its own (`beside` in the jobs'
 *     registry): however many charges stand on readers, the rest of the queue
 *     goes on. The till reads the attempt, not the reader, so a
 *     reloaded till picks the charge up again.
 *  4. Taken: the attempt says what was asked, the tip, the card's last four
 *     and approval code, and the record job writes the payment into the app's
 *     payments table like any other (the tip beside it, `record.ts`).
 *
 * NEVER GIVEN UP BLIND. A send whose answer never came is sent again with the
 * same key, never failed; a reader off the network for two minutes is asked
 * to take the amount off, and then asked where the charge stands, because a
 * card tapped a moment before the cancel is a payment; a cancel the cashier
 * presses is the same. Only the reader's own answer ends a charge. One that
 * gives none for a day (broken, unpaired at its service, the key taken back)
 * is asked less and less often, and is then left to a person like a send that
 * was never answered.
 *
 * NEVER ASKED OF ANYBODY ELSE. An amount the cashier cancelled, or that is no
 * longer due, must not wait on the reader for the next customer. The cancel is
 * kept on the charge (`READER_GIVEN_UP`), and what is due is read again before
 * a second send. Such a send may be on the reader already, and only its key
 * tells by what reference to take it off: it is sent once more for that, taken
 * off in the same breath, and a card charged before that is recorded.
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
 * Until somebody has looked, no other charge of that record goes to a reader.
 *
 * An answer that still comes after that is not lost: the amount is taken off
 * the reader (nobody waits there any more) and the charge read once more. A
 * card that was charged is recorded, once, and the mark goes. Where somebody
 * has looked by then, the payment may be written down already: it is theirs.
 */
import { compareAmounts, isProviderError, type ProviderError, type ReaderChargeState } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { jobsRepo, paymentAttemptsRepo, paymentReadersRepo, READER_GIVEN_UP, READER_LATE_MS, READER_NO_ANSWER, type MetaDb, type PayableRef, type PaymentAttempt } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { newAttemptNonce } from './checkout.js';
import { clockForSale, readServiceClock, serviceTime } from './clock.js';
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
/** The look queued before the first send waits this long: it is there for a server that stops in the middle. */
const FIRST_LOOK_MS = 60_000;
/** A reader or service that says nothing of a charge for this long: a person looks. */
export const READER_SILENT_MS = 24 * 60 * 60_000;
/** A look this much later than it was to run: the server was off, and nobody was silent meanwhile. */
const LATE_LOOK_MS = 10 * 60_000;
/** One left to a person is still asked about at least this often. */
const SLOWEST_LATE_MS = 60 * 60_000;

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
export type ChargeRefusal = 'not-payable' | 'amount' | 'reader-unknown' | 'reader-busy' | 'reader-offline' | 'unanswered' | 'service';

export type ChargeStart = { ok: true; attempt: PaymentAttempt } | { ok: false; reason: ChargeRefusal; message: string };

const ON_THE_WAY: ReadonlySet<string> = new Set(['creating', 'open', 'processing']);
/** What a reader says once a charge is over. */
const ENDED: ReadonlySet<string> = new Set(['succeeded', 'declined', 'cancelled']);
const sendKey = (attempt: { id: string }): string => `${attempt.id}:send`;

const pollKeys = (attemptId: string): string => `${PAYMENTS_READER_POLL_JOB}:${attemptId}:`;

/**
 * One look at a charge. `tick`: its number. `tipping`: how the amount was sent, while it may have to be sent again.
 * `since`: from when on neither the reader nor its service said anything of use. `due`: when the look was to run.
 */
interface Look {
  tick: number;
  tipping?: boolean | undefined;
  since?: number | undefined;
  due?: number | undefined;
}

/**
 * Queues the look after `look`, which counts on: under its own number, which it still holds while it runs, nothing would
 * be queued. Two servers that queue the same one at the same moment have queued it.
 */
async function queueNext(deps: Pick<ReaderChargeDeps, 'enqueue' | 'meta'>, attemptId: string, look: Look, at: number, wait: number = READER_POLL_MS): Promise<void> {
  await queueLook(deps, attemptId, { ...look, tick: look.tick + 1 }, at, wait);
}

async function queueLook(deps: Pick<ReaderChargeDeps, 'enqueue' | 'meta'>, attemptId: string, look: Look, at: number, wait: number = READER_POLL_MS): Promise<void> {
  const payload = { attemptId, tick: look.tick, ...(look.tipping === undefined ? {} : { tipping: look.tipping }), ...(look.since === undefined ? {} : { since: look.since, due: at + wait }) };
  try {
    await deps.enqueue({ kind: PAYMENTS_READER_POLL_JOB, payload, dedupeKey: `${pollKeys(attemptId)}${String(look.tick)}`, maxAttempts: 30, runAt: at + wait });
  } catch (error) {
    if (!(await jobsRepo(deps.meta).anyActiveOf(pollKeys(attemptId)))) throw error;
  }
}

/** A look where none is queued or running. */
async function lookAgain(deps: Pick<ReaderChargeDeps, 'enqueue' | 'meta'>, attemptId: string, at: number): Promise<boolean> {
  if (await jobsRepo(deps.meta).anyActiveOf(pollKeys(attemptId))) return false;
  await queueLook(deps, attemptId, { tick: 0 }, at);
  return true;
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

/** What an unanswered charge holds once the reader said after all that no card was charged. */
const TAKEN_OFF = 'CANCELLED';

/** A charge a person was told of as unanswered. */
const wasLeft = (attempt: PaymentAttempt): boolean => attempt.state === 'failed' && attempt.problem?.code === READER_NO_ANSWER;

/** One nobody wants any more: cancelled at the till, or no longer due. */
const givenUp = (attempt: PaymentAttempt): boolean => attempt.problem?.code === READER_GIVEN_UP;

/** Nothing says whether the reader took the card, and nothing will: a person looks. */
async function leaveToAPerson(deps: ReaderChargeDeps, attempt: PaymentAttempt, at: number): Promise<void> {
  const who = attempt.providerRef === null ? 'The payment service never answered' : 'The card reader has not answered for a day';
  const left = await paymentAttemptsRepo(deps.meta).leaveUnanswered(attempt.id, attempt.providerRef, `${who}, so the card may have been charged. Look at the payment service first, before you charge it again.`, at);
  if (!left) return;
  deps.log?.warn({ attempt: attempt.id, provider: attempt.provider, mode: attempt.mode }, 'charge on a card reader without an answer: the card may have been charged, so a person looks');
  if (attempt.providerRef !== null) await lookLater(deps, { ...attempt, flaggedAt: at }, { tick: 0 }, at);
}

/** Neither the reader nor its service said anything of use: asked less and less often, and after a day a person's. */
async function silent(deps: ReaderChargeDeps, attempt: PaymentAttempt, look: Look, at: number): Promise<void> {
  const since = look.since === undefined || look.since > at ? at : look.since;
  if (at - since >= READER_SILENT_MS) return leaveToAPerson(deps, attempt, at);
  await queueNext(deps, attempt.id, { tick: look.tick, since }, at, Math.min(Math.max(READER_POLL_MS, Math.round((at - since) / 10)), SLOWEST_POLL_MS));
}

/** One left to a person, asked about again: soon at first, then once an hour, for a month. */
async function lookLater(deps: ReaderChargeDeps, attempt: PaymentAttempt, look: Look, at: number): Promise<void> {
  const age = at - (attempt.flaggedAt ?? at);
  if (age < READER_LATE_MS) await queueNext(deps, attempt.id, { tick: look.tick }, at, Math.min(Math.max(slower(look.tick), Math.round(age / 10)), SLOWEST_LATE_MS));
}

/** Puts a record's amount on a paired reader. */
export async function startReaderCharge(
  deps: ReaderChargeDeps,
  input: { ref: PayableRef; readerId: string; amount?: string | null; tipping: boolean; by: string | null },
): Promise<ChargeStart> {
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
  // The first send is what its age is counted from: by the service's clock, where this server's is far off.
  await clockForSale(reader.provider, lookup.terminal, (deps.now ?? Date.now)());
  // The card may have been charged for this record already: not again before somebody has looked, whatever part of it is asked.
  if ((await attempts.unansweredOn(input.ref, reader.mode)) !== null) {
    return { ok: false, reason: 'unanswered', message: 'An earlier card payment for this record got no answer, so the card may have been charged. Somebody who manages payments has to look and mark it as checked first.' };
  }
  const at = (deps.now ?? Date.now)();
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
  // Before the send: a server that stops in the middle finds the charge again, and how it was sent.
  await queueLook(deps, attempt.id, { tick: 0, tipping: input.tipping }, at, FIRST_LOOK_MS);
  return { ok: true, attempt: await send(deps, attempt, lookup, at, { tick: 0, tipping: input.tipping }, true) };
}

/** The refusals after which nothing is on the reader, whatever an earlier send came to: the service knows this charge by its key, and takes such an amount from nobody. */
const NOTHING_ON_IT: ReadonlySet<string> = new Set(['READER_BUSY', 'READER_OFFLINE', 'CURRENCY_UNSUPPORTED', 'AMOUNT_UNREPRESENTABLE']);
/** A refusal for good: this send did not reach the reader, and none would. An answer nobody could read is no refusal. */
const refusedForGood = (error: ProviderError): boolean => !error.retryable && error.code !== 'UNAVAILABLE';

/** Sends (or sends again, with the same key) the amount to the reader. A refusal ends the charge; a silence does not. */
async function send(deps: ReaderChargeDeps, attempt: PaymentAttempt, lookup: Extract<TerminalLookup, { ok: true }>, at: number, look: Look, first = false): Promise<PaymentAttempt> {
  const attempts = paymentAttemptsRepo(deps.meta);
  const asItIs = async (): Promise<PaymentAttempt> => (await attempts.byId(attempt.id)) ?? attempt;
  const reader = attempt.reader === null ? null : await paymentReadersRepo(deps.meta).byId(attempt.reader.readerId);
  if (reader === null) {
    if (first) await attempts.move(attempt.id, 'failed', { problem: { code: 'READER_GONE', message: 'The reader was unpaired.' } }, at);
    else await leaveToAPerson(deps, attempt, at);
    return asItIs();
  }
  const sent = await lookup.terminal.sendToReader({ readerId: reader.readerRef, amount: attempt.reader?.asked ?? attempt.amount, currency: attempt.currency, attemptId: attempt.id, idempotencyKey: sendKey(attempt), tipping: look.tipping === true });
  if (isProviderError(sent)) {
    if (NOTHING_ON_IT.has(sent.code) || (first && refusedForGood(sent))) {
      await attempts.move(attempt.id, 'failed', { problem: { code: sent.code, message: sent.providerMessage } }, at);
    } else if (refusedForGood(sent)) {
      // This try was refused (the key was taken back, say). The one before it may have reached the reader all the same.
      await leaveToAPerson(deps, attempt, at);
    } else {
      // It may have reached the reader: asked again.
      await queueNext(deps, attempt.id, look, at, slower(look.tick));
    }
    return asItIs();
  }
  const here = { tick: look.tick };
  if (await attempts.move(attempt.id, 'open', { providerRef: sent.ref }, at)) {
    // Read again: the cashier may have cancelled while the answer was on its way.
    const now = await asItIs();
    if (givenUp(now)) await cancelThenRead(deps, now, at, here);
    else await follow(deps, now, sent, at, here);
  } else if (await attempts.answeredLate(attempt.id, sent.ref, at)) {
    // Closed by another send or server while this one waited for the answer.
    await lookLate(deps, await asItIs(), at, here);
  }
  return asItIs();
}

/**
 * A look at a charge a person was told of. Nobody waits at the reader any more: the amount is taken off it, and the
 * charge read once more. While another charge is on the reader it is only read, so that one stays. The reader is held
 * for no longer than that takes.
 */
async function lookLate(deps: ReaderChargeDeps, attempt: PaymentAttempt, at: number, look: Look): Promise<void> {
  const attempts = paymentAttemptsRepo(deps.meta);
  const ref = attempt.providerRef!;
  const lookup = await deps.terminalFor(attempt.provider, attempt.mode);
  let state = lookup.ok ? await lookup.terminal.readerStatus(ref) : null;
  if (lookup.ok && says(state) && !ENDED.has(state.status) && (await attempts.holdReader(attempt.id, at))) {
    const cancelled = await lookup.terminal.cancelOnReader(ref);
    state = isProviderError(cancelled) ? await lookup.terminal.readerStatus(ref) : cancelled;
  }
  if (says(state) && ENDED.has(state.status)) return follow(deps, attempt, state, at, look);
  await attempts.letReaderGo(attempt.id);
  await lookLater(deps, attempt, look, at);
}

/** Whether an answer says where a charge stands: a refusal does not, nor a reader off the network. */
const says = (state: ReaderChargeState | ProviderError | null): state is ReaderChargeState => state !== null && !isProviderError(state) && state.status !== 'offline';

/** What the reader said moves the attempt; still on its way, the next look is queued. */
async function follow(deps: ReaderChargeDeps, attempt: PaymentAttempt, state: ReaderChargeState, at: number, look: Look): Promise<void> {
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
      if (wasLeft(attempt)) await attempts.nothingTaken(attempt.id, { code: TAKEN_OFF, message: 'The amount was taken off the reader. No card was charged.' }, at);
      else await attempts.move(attempt.id, 'cancelled', {}, at);
      return;
    case 'offline':
      if (look.since !== undefined && at - look.since >= READER_OFFLINE_MS) return cancelThenRead(deps, attempt, at, look);
      return silent(deps, attempt, look, at);
    default:
      await queueNext(deps, attempt.id, { tick: look.tick }, at);
  }
}

/** Takes the amount off the reader, then reads where the charge stands: a card tapped first is a payment. `look`: null where others go on looking. */
async function cancelThenRead(deps: ReaderChargeDeps, attempt: PaymentAttempt, at: number, look: Look | null): Promise<void> {
  const unsaid = async (): Promise<void> => (look === null ? undefined : silent(deps, attempt, look, at));
  const lookup = await deps.terminalFor(attempt.provider, attempt.mode);
  if (!lookup.ok || attempt.providerRef === null) return unsaid();
  // Taken off by another look meanwhile: the next customer's amount may be on the reader, and it would go.
  if (!ON_THE_WAY.has((await paymentAttemptsRepo(deps.meta).byId(attempt.id))?.state ?? '')) return;
  const cancelled = await lookup.terminal.cancelOnReader(attempt.providerRef);
  const state = isProviderError(cancelled) ? await lookup.terminal.readerStatus(attempt.providerRef) : cancelled;
  // A reader still off the network keeps the charge on it: asked again later, never ended blind.
  if (!says(state)) return unsaid();
  if (ENDED.has(state.status)) return follow(deps, attempt, state, at, look ?? { tick: 0 });
  if (look !== null) await queueNext(deps, attempt.id, { tick: look.tick }, at);
}

/** Whether a record still asks for what a charge was to take. Null: it cannot be read now. */
async function stillDue(deps: ReaderChargeDeps, attempt: PaymentAttempt): Promise<boolean | null> {
  try {
    const payable = await resolvePayable(deps.sources, attempt.payable, { mode: attempt.mode });
    return payable !== null && payable.refusal === null && payable.currency === attempt.currency && compareAmounts(attempt.reader?.asked ?? attempt.amount, payable.due) !== 1;
  } catch {
    return null;
  }
}

/** A charge whose send was never answered: sent again with the same key while it is the same charge, and later a person's. */
async function sendAgain(deps: ReaderChargeDeps, attempt: PaymentAttempt, at: number, look: Look): Promise<void> {
  const attempts = paymentAttemptsRepo(deps.meta);
  const later = (): Promise<void> => queueNext(deps, attempt.id, look, at, slower(look.tick));
  const lookup = await deps.terminalFor(attempt.provider, attempt.mode);
  // The service's own clock first: this server's may have been set back, and an old charge would look new.
  const reached = lookup.ok && (await readServiceClock(attempt.provider, lookup.terminal));
  const age = sendAge(attempt, at);
  // The service there or not: it could not say what became of the charge.
  if (age === 'ask-first') return leaveToAPerson(deps, attempt, at);
  if (!lookup.ok || !reached || age === 'wait') return later();
  if (!givenUp(attempt)) {
    const due = await stillDue(deps, attempt);
    if (due === null) return later();
    // Paid another way meanwhile, or changed. The first send may be on the reader all the same: this one finds it, and it comes off.
    if (!due) await attempts.giveUp(attempt.id, 'This record no longer asks for this amount.');
  }
  // Another server may have seen to it meanwhile.
  const now = await attempts.byId(attempt.id);
  if (now?.state === 'creating' && now.providerRef === null) await send(deps, now, lookup, at, look);
}

/** The job: one look at the reader. */
export async function pollReaderCharge(deps: ReaderChargeDeps, attemptId: string, tick = 0, tipping = false, since?: number, due?: number): Promise<string> {
  const at = (deps.now ?? Date.now)();
  const attempts = paymentAttemptsRepo(deps.meta);
  const attempt = await attempts.byId(attemptId);
  if (attempt === null || attempt.reader === null) return attempt?.state ?? 'gone';
  const late = wasLeft(attempt) && attempt.providerRef !== null;
  if (!late && !ON_THE_WAY.has(attempt.state)) return attempt.state;
  // The look from before the first send: the others go on without it.
  if (tick === 0 && (await jobsRepo(deps.meta).anyActiveOf(pollKeys(attempt.id), `${pollKeys(attempt.id)}0`))) return attempt.state;
  // Hours this server was off are no silence of the reader: they are left out, and the ones before them still count.
  const off = due !== undefined && at - due > LATE_LOOK_MS ? at - due : 0;
  await lookAt(deps, attempt, at, { tick, tipping, since: since === undefined ? undefined : since + off }, late);
  return (await attempts.byId(attempt.id))?.state ?? 'gone';
}

async function lookAt(deps: ReaderChargeDeps, attempt: PaymentAttempt, at: number, look: Look, late: boolean): Promise<void> {
  if (attempt.providerRef === null) return sendAgain(deps, attempt, at, look);
  if (late) return lookLate(deps, attempt, at, look);
  if (givenUp(attempt)) return cancelThenRead(deps, attempt, at, look);
  const lookup = await deps.terminalFor(attempt.provider, attempt.mode);
  // However old the charge is: this only reads.
  const state = lookup.ok ? await lookup.terminal.readerStatus(attempt.providerRef) : null;
  if (state === null || isProviderError(state)) return silent(deps, attempt, look, at);
  await follow(deps, attempt, state, at, look);
}

/** The cashier's Cancel: kept on the charge, the amount taken off the reader, then the charge read once more. */
export async function cancelReaderCharge(deps: ReaderChargeDeps, attemptId: string): Promise<PaymentAttempt | null> {
  const at = (deps.now ?? Date.now)();
  const attempts = paymentAttemptsRepo(deps.meta);
  if ((await attempts.byId(attemptId))?.reader == null) return null;
  await attempts.giveUp(attemptId, 'Cancelled at the till.');
  const attempt = await attempts.byId(attemptId);
  if (attempt !== null && ON_THE_WAY.has(attempt.state)) {
    // Without a reference there is nothing to take off by yet. Its own looks go on with it, and see that it was cancelled.
    if (attempt.providerRef !== null) await cancelThenRead(deps, attempt, at, null);
    if (ON_THE_WAY.has((await attempts.byId(attemptId))?.state ?? '')) await lookAgain(deps, attemptId, at);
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
    if (await lookAgain(deps, attempt.id, at)) queued += 1;
  }
  return queued;
}

/**
 * Where a charge stands, as the till shows it: `sending` to the reader,
 * `on_reader` waiting for the card ("On the reader…"), `processing` once the
 * card was presented and the service is deciding, then `paid`, `declined`,
 * `cancelled` or `failed`. `unanswered`: the service never answered, and the
 * card may have been charged; `checked` with it once somebody who manages
 * payments has looked and marked it so, and never otherwise. An answer that
 * still comes makes it `paid`, `declined` or, taken off the reader with no card
 * charged, `cancelled`. The card's brand and last four once it is paid.
 */
export function chargeView(attempt: PaymentAttempt): { attemptId: string; state: 'sending' | 'on_reader' | 'processing' | 'paid' | 'declined' | 'cancelled' | 'failed' | 'unanswered'; amount: string; currency: string; tip: string | null; brand: string | null; last4: string | null; message: string | null; checked?: true } {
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
          : attempt.state === 'cancelled' || attempt.state === 'expired' || attempt.state === 'abandoned' || (attempt.state === 'failed' && attempt.problem?.code === TAKEN_OFF)
            ? 'cancelled'
            : attempt.problem?.code === 'DECLINED'
              ? 'declined'
              : wasLeft(attempt)
                ? 'unanswered'
                : 'failed';
  return { attemptId: attempt.id, state, amount: attempt.reader?.asked ?? attempt.amount, currency: attempt.currency, tip: attempt.reader?.tip ?? null, brand: typeof brand === 'string' && brand !== '' ? brand : null, last4: attempt.reader?.last4 ?? null, message: attempt.problem?.message ?? null, ...(state === 'unanswered' && attempt.check !== null ? { checked: true as const } : {}) };
}

const pollPayload = z.object({ attemptId: z.string().min(1).max(64), tick: z.number().int().nonnegative().optional(), tipping: z.boolean().optional(), since: z.number().int().optional(), due: z.number().int().optional() }).strict();

export function registerReaderPollHandler(registry: JobRegistry, deps: ReaderChargeDeps): void {
  registry.registerJobHandler(PAYMENTS_READER_POLL_JOB, pollPayload, async (payload) => ({ state: await pollReaderCharge(deps, payload.attemptId, payload.tick ?? 0, payload.tipping ?? false, payload.since, payload.due) }), { internal: true, beside: true });
}
