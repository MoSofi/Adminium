// SPDX-License-Identifier: MIT
/**
 * REFUNDS THAT START BY THEMSELVES (`refundOn`, plan 72 Q4, Q10, Q11).
 *
 * A payable may name the moves after which its online money goes back in
 * full by itself: a show cancelled, a customer's free cancellation. Judged at
 * the move, on the server, by who made it:
 *
 *  - `customer`: the customer's own move, through the app's public side;
 *  - `system`: Adminium's own timed move (an unpaid hold lapsing);
 *  - `refund-right`: a staff member who may refund (the install's right, or
 *    the app's own);
 *  - `staff`: any signed-in person's own move at the studio, whether or not
 *    they may refund (a front desk cancelling for the studio: the customer
 *    did nothing wrong, and is owed it whoever pressed the button).
 *
 * Anyone else's move (a kitchen cancelling, a rule) refunds nothing: the
 * payment is flagged "Refund owed" for someone who may refund. So is a move
 * while the app's own switch ("Refund free cancellations automatically") is
 * off. A move past the app's late window (`before`, a clinic) refunds nothing
 * and owes nothing: the app's own rules keep that money. With `before.binds`
 * the window holds only those movers to it (a customer's late cancel keeps
 * the deposit; the studio's own cancel never does). Moves the mapping
 * does not name (`from`) never refund: a row once handed over, checked in or
 * seen is never in a state such a move starts from.
 *
 * The refund itself runs in a job after the move committed, once per payment
 * (`auto:<attempt>`), for what is still refundable:
 *
 *  - the column model: Adminium's own refund, as a person's would be;
 *  - the rows model: Adminium writes the app's refund row as the system,
 *    with the app's own `auto` values, through the payments-table guard, then
 *    sends the money back for that row (`app-refunds.ts`). The row carries a
 *    mark (`auto:<attempt>`) in its reference column until the provider's
 *    own reference replaces it, so a run that died after writing it finds it
 *    and never writes a second.
 *
 * Each one is in Activity. The payment managers are told "Refunded
 * automatically" once the service took it, not before. One that is refused,
 * at once or days later, or that cannot be asked for, is marked "Refund owed"
 * with the service's reason, and told as that (`owed.ts`).
 *
 * With `amount`, a sum the app worked out goes back instead of everything: a
 * column's value on the row as the move left it. It is kept with the job and
 * with each payment, so what the app works out afterwards changes nothing. The
 * newest online payment gives first (`shares.ts`); what was not paid online is
 * marked "Refund owed" with its sum (`refund-amount.ts`). Nothing in the
 * column: nothing goes back, and nothing is owed. A payment is refunded by
 * itself once, so what a second move still gives of it is a person's.
 *
 * Without it, all that the payment still holds is owed (`still-owed.ts`): what a
 * person gave back meanwhile, or ticked off as paid another way, is not given
 * again. Money the bank took with a lost dispute is settled, and owed again
 * if the dispute is won after all. A run that comes late, after a server was
 * stopped, asks the payment service first what it gave back already.
 */
import { compareAmounts, decimalToMinor } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { jobsRepo, payableProfilesRepo, paymentAttemptsRepo, refundsRepo, sumAmounts, type MetaDb, type PayableProfile, type PayableRef, type PaymentAttempt, type RefundOn, type RefundRow } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';

import { afterRecordWrite, type RecordWriteEvent } from '../crud/after-record-write.js';
import { pkLabel } from '../crud/records.js';
import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { sampleListsNaming } from '../apps/sample-ledger.js';
import type { JobRegistry } from '../jobs/registry.js';
import { askAppRefund, stampOf } from './app-refunds.js';
import { byHandWords, tellPaymentManagers } from './notices.js';
import { bankDecides, bankHasIt, isMarked, keepWait, markByHand, markOwed, REFUND_OWED, serviceSaid, smaller, waitedFor } from './owed.js';
import { exactAmount, resolvePayable, rowKeyOf } from './payables.js';
import { paidByHand, sumToGive } from './refund-amount.js';
import { asAttemptWriter, AUTO_REFUND_MARK, givesBackByItself, recordBehind, refundsKnown, refundsSaid, requestRefund, tellGivenByItself, type RefundDeps, type StillToGive } from './refunds.js';
import { AT_ONCE_MS, markAnew, owedOf, refundableOf, stands, type DueBack } from './still-owed.js';
import { profileOf } from './row-left.js';
import { enterOf } from './sample-money.js';
import { sharesOf, type SumOwed } from './shares.js';

export { REFUND_OWED } from './owed.js';
export { givesBackByItself } from './refunds.js';

export const PAYMENTS_AUTO_REFUND_JOB = 'payments.auto-refund';

/** Who made a move, as `refundOn` reads it. */
export type Mover = 'customer' | 'system' | 'refund-right' | 'staff' | 'other';

/** Who made the write an event tells of: the customer, a timed move, a staff member who may refund, or anyone else. */
export async function moverOf(event: RecordWriteEvent, ownerApp: string | null): Promise<Mover> {
  if (event.origin === 'public') return 'customer';
  const carried = event as RecordWriteEvent & { request?: FastifyRequest | null; actor?: { kind?: string } };
  if (event.origin === 'automation' && carried.actor?.kind === 'system' && (carried.request ?? null) === null) return 'system';
  const request = carried.request ?? null;
  if (request === null || typeof request.can !== 'function' || request.user == null) return 'other';
  try {
    if (await request.can('system:payments:refund')) return 'refund-right';
    if (ownerApp !== null && (await request.can(`payments:${ownerApp}:refund`))) return 'refund-right';
  } catch {
    return 'other';
  }
  // A person's own move on a staff screen: never a rule or a hook that ran inside their request.
  return event.origin === 'dashboard' || event.origin === 'bulk' ? 'staff' : 'other';
}

/** Whether the late window holds this mover to it: everyone, unless `binds` names whose moves it is about. */
function heldToWindow(binds: readonly ('customer' | 'system' | 'staff')[] | undefined, mover: Mover): boolean {
  if (binds === undefined) return true;
  return binds.some((who) => who === mover || (who === 'staff' && mover === 'refund-right'));
}

/** The money a payment still holds that a refund may give back: recorded, taken, not refunded in full. */
function refundable(attempt: PaymentAttempt): boolean {
  return attempt.state === 'recorded' && refundableOf(attempt) !== '0';
}

/** Any of it taken: refunds on their way may fail, and the bank may give back what a lost dispute took. */
const mayOwe = (attempt: PaymentAttempt): boolean => attempt.state === 'recorded' && attempt.takenAmount !== null;

export interface RefundMoveDeps extends RefundDeps {
  /** A column of the app's one-row settings table, read at the move. */
  setting?: (connectionId: string, table: string, column: string) => Promise<unknown>;
}

/** Whether a move refunds, owes, or does nothing. */
async function judge(deps: RefundMoveDeps, connectionId: string, on: RefundOn, move: RefundOn['moves'][number], mover: Mover, after: Record<string, unknown>): Promise<'refund' | 'owed' | 'none'> {
  if (on.before !== undefined && heldToWindow(on.before.binds, mover)) {
    const at = after[on.before.column];
    const moment = at instanceof Date ? at.getTime() : typeof at === 'string' || typeof at === 'number' ? new Date(at).getTime() : Number.NaN;
    const hours = Number((await deps.setting?.(connectionId, on.before.hours.table, on.before.hours.column)) ?? 0);
    // Past the late window: the app's own rules keep the money, and nothing is owed.
    if (Number.isNaN(moment) || moment - (deps.now ?? Date.now)() < (Number.isFinite(hours) ? hours : 0) * 3_600_000) return 'none';
  }
  // Who holds the refund right is staff too: a move open to all of them is open to them.
  if (!(move.by as readonly string[]).includes(mover) && !(mover === 'refund-right' && (move.by as readonly string[]).includes('staff'))) return 'owed';
  if (on.switch !== undefined) {
    const value = await deps.setting?.(connectionId, on.switch.table, on.switch.column);
    if (!(value === true || value === 1 || value === '1' || value === 'true')) return 'owed';
  }
  return 'refund';
}

/**
 * Hears a payable row's move: queues its automatic refund, or flags its
 * payments "Refund owed". Never throws: a payment flagged by nothing is still
 * refundable by a person in Activity.
 */
export function createRefundMoveWatch(deps: RefundMoveDeps & { warn?: (fields: Record<string, unknown>, message: string) => void }) {
  /** The sum the app worked out for the move: taken apart over the online payments, and what they cannot give marked for a person. */
  async function part(event: RecordWriteEvent, move: { profile: PayableProfile; ref: PayableRef; online: PaymentAttempt[]; paid: PaymentAttempt[]; column: string; to: string; asks: boolean; at: number }): Promise<void> {
    const { profile, ref, online, paid, asks, at } = move;
    const { meta } = deps;
    const [first] = paid;
    const payable = first === undefined ? await resolvePayable(deps.sources, ref, { taken: true }) : null;
    const currency = first === undefined ? (payable?.currency ?? '') : (first.takenCurrency ?? first.currency);
    const amount = currency === '' ? null : sumToGive(event.after![move.column], profile.mapping!.amount.unit, currencyScale(currency));
    if (amount === null) return;
    const owed = await withEarlier(deps, profile, paid, amount, at, currencyScale(currency));
    const { parts, left } = await sharesOf(meta, ref, owed, (one) => autoMark(one.id), true);
    // The service cannot be asked for a payment it gave no reference for: that one is a person's.
    const byItself = (one: PaymentAttempt): boolean => asks && one.paymentRef !== null;
    const payloadOf = (one: PaymentAttempt) => ({ attemptId: one.id, ...(byItself(one) ? { since: at } : { person: true }), owed });
    // Kept with each payment first: whatever happens to the job or to a refund later, this sum is what was owed.
    for (const [nth, payment] of paid.entries()) {
      await asAttemptWriter(meta, payment.id, async (held, now) => {
        const sum = now.owedWaits.find((one) => one.kind === PAYMENTS_AUTO_REFUND_JOB)?.amount ?? parts.find((one) => one.attempt.id === payment.id)?.amount ?? '0';
        await keepWait(held, now, { kind: PAYMENTS_AUTO_REFUND_JOB, payload: payloadOf(payment), amount: sum });
        if (nth > 0 || deps.enqueue === undefined) return;
        // Every payment's job in the same step as the sum: a server that stops here leaves both, or neither.
        // A key of this move's own: a job that runs already may have read the sum of an earlier one. One for a person is marked right below; its job, a minute later, finds that done.
        for (const one of paid) await jobsRepo(held).enqueue({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: payloadOf(one), ...(byItself(one) ? {} : { runAt: Date.now() + 60_000 }), dedupeKey: `${PAYMENTS_AUTO_REFUND_JOB}:${one.id}:${String(at)}`, maxAttempts: 20 });
      });
    }
    for (const one of paid) {
      if (!byItself(one)) await owedPart(deps, one.id, owed, (attempt, sum) => `${attempt.payableLabel} moved to ${move.to}: ${sum} ${attempt.takenCurrency ?? attempt.currency} of its online payment is owed back. Someone who may refund gives it back.`);
    }
    if (compareAmounts(left, '0') !== 1) return;
    const key = event.after![event.table.primaryKey[0]!];
    const byHand = smaller(left, await paidByHand(deps, profile.mapping!, ref, key, online, currency));
    if (compareAmounts(byHand, '0') !== 1) return;
    if (first !== undefined) return markByHand(deps, first.id, byHand);
    // Never paid online: there is no payment here to mark, so the managers are told, but never of a sample row.
    const found = await deps.sources.table(event.connectionId, event.table.id);
    const pk = Object.fromEntries(event.table.primaryKey.map((column) => [column, event.after![column]]));
    if (deps.notices === undefined || found === null || (await sampleListsNaming(meta, found.target.db, event.connectionId, found.table, pk)).length > 0) return;
    await tellPaymentManagers(deps.notices, {
      kind: 'payments.needs-look',
      about: `refund-by-hand:${event.connectionId}:${event.table.id}:${ref.rowKey}:${String(at)}`,
      urgent: true,
      words: (locale) => byHandWords(payable?.label ?? ref.rowKey, byHand, currency, locale),
    });
  }

  return {
    async onRecordEvent(event: RecordWriteEvent): Promise<void> {
      if (event.action !== 'update' || event.before === null || event.after === null) return;
      try {
        const profile = await profileOf(deps.meta, event.connectionId, event.table.id);
        const on = profile?.mapping?.refundOn;
        const status = profile?.mapping?.status;
        if (profile == null || on === undefined || status == null) return;
        const from = String(event.before[status.column] ?? '');
        const to = String(event.after[status.column] ?? '');
        if (from === to) return;
        const move = on.moves.find((one) => one.to === to && (one.from === undefined || one.from.includes(from)));
        if (move === undefined) return;
        const ref = { kind: profile.shape != null ? ('shape' as const) : ('profile' as const), connectionId: event.connectionId, tableName: event.table.id, rowKey: rowKeyOf(event.table, event.after) };
        const online = await paymentAttemptsRepo(deps.meta).forPayable(ref, 50);
        const paid = online.filter(mayOwe);
        if (paid.length === 0 && on.amount === undefined) return;
        const verdict = await judge(deps, event.connectionId, on, move, await moverOf(event, profile.ownerApp), event.after);
        if (verdict === 'none') return;
        const at = (deps.now ?? Date.now)();
        // The column is gone from the table, or has another name now: that is not "nothing is due". All of it is marked, for a person to look at.
        const lost = on.amount !== undefined && event.after[on.amount.column] === undefined;
        if (on.amount !== undefined && !lost) return await part(event, { profile, ref, online, paid, column: on.amount.column, to, asks: verdict === 'refund', at });
        for (const attempt of paid) {
          if (verdict === 'refund' && !lost) {
            await deps.enqueue?.({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: attempt.id, since: at }, dedupeKey: `${PAYMENTS_AUTO_REFUND_JOB}:${attempt.id}`, maxAttempts: 20 });
          } else {
            const message = `${attempt.payableLabel} moved to ${to}: its online payment is owed a refund. Someone who may refund gives it back.`;
            await asAttemptWriter(deps.meta, attempt.id, async (held, now) => {
              if (refundable(now)) await markAnew(held, now, { code: REFUND_OWED, message }, at);
              await keepWait(held, now, { kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: now.id, person: true }, amount: now.takenAmount ?? now.amount });
            });
          }
        }
      } catch (error) {
        deps.warn?.({ err: error, table: event.table.id }, 'payments: a refund on a move could not be judged');
      }
    },
  };
}

/** Asks for the refund of what a payable row still holds, paid online: for a row whose money goes back by something else than a move. Asked twice, it is given once. */
export async function refundHeld(deps: RefundDeps & { enqueue?: RefundMoveDeps['enqueue'] }, input: { connectionId: string; table: RecordWriteEvent['table']; row: Record<string, unknown> }): Promise<void> {
  const profile = await payableProfilesRepo(deps.meta).byTable(input.connectionId, input.table.id);
  if (profile == null) return;
  const ref = { kind: profile.shape != null ? ('shape' as const) : ('profile' as const), connectionId: input.connectionId, tableName: input.table.id, rowKey: rowKeyOf(input.table, input.row) };
  const refunds = refundsRepo(deps.meta);
  for (const attempt of (await paymentAttemptsRepo(deps.meta).forPayable(ref, 50)).filter(mayOwe)) {
    if ((await refunds.forAttempt(attempt.id)).some((one) => one.source === 'auto')) continue;
    await deps.enqueue?.({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: attempt.id, since: (deps.now ?? Date.now)() }, dedupeKey: `${PAYMENTS_AUTO_REFUND_JOB}:${attempt.id}`, maxAttempts: 20 });
  }
}

/** The mark an automatic refund row carries in its reference column until the provider's reference replaces it. */
const autoMark = (attemptId: string): string => `${AUTO_REFUND_MARK}${attemptId}`;

/**
 * The app's formula leaves out what its own books say went back before the move. A refund that is not on them yet (on
 * its way, or not written down) it cannot know of. So the sum kept is all that is to go back, with what the books say
 * added again, and every refund that stood counts towards it: one that fails later is owed again. One that failed
 * before, while the books still say it went back, is added too, and counts for nothing.
 */
async function withEarlier(deps: Pick<RefundDeps, 'meta' | 'sources'>, profile: PayableProfile, paid: readonly PaymentAttempt[], amount: string, since: number, scale: number): Promise<SumOwed> {
  const made = (await Promise.all(paid.map((one) => refundsRepo(deps.meta).forAttempt(one.id)))).flat();
  const standing = made.filter(stands);
  // The app's own refund row is on its books from the start.
  const onBooks = standing.filter((one) => one.appliedAt !== null || one.appRow !== null);
  for (const one of made) if (one.state === 'failed' && (await stillOnBooks(deps, profile, one))) onBooks.push(one);
  const all = sumAmounts([amount, ...onBooks.map((one) => one.amount)]);
  return { amount: exactAmount(all, scale) ?? all, since, earlier: standing.map((one) => one.idempotencyKey) };
}

/** Whether the app's books still take off a refund that failed: its own row does not say so yet, or the payment it was written to does not. */
async function stillOnBooks(deps: Pick<RefundDeps, 'sources'>, profile: PayableProfile, refund: RefundRow): Promise<boolean> {
  if (refund.appRow === null) return recordBehind(refund);
  const rows = profile.mapping?.refunds?.model === 'rows' ? profile.mapping.refunds : null;
  const row = rows === null ? null : await deps.sources.readRow(refund.appRow.connectionId, refund.appRow.table, refund.appRow.rowKey);
  return row !== null && row[rows!.state] !== stampOf(refund);
}

/** The sum kept with a payment that a move gives back a part of; null where everything goes back. */
const keptOwed = (attempt: PaymentAttempt): SumOwed | null => (attempt.owedWaits.find((one) => one.kind === PAYMENTS_AUTO_REFUND_JOB)?.payload['owed'] as SumOwed | undefined) ?? null;

/** Whether a payment is one of a record that a move gave back a part of. */
export const givesPart = (attempt: PaymentAttempt): boolean => keptOwed(attempt) !== null;

/** Keeps the sum with the payment where a mark that went took it along: without it, everything would read as owed. */
async function keepOwed(deps: Pick<RefundDeps, 'meta'>, attemptId: string, owed: SumOwed | null, person = true): Promise<void> {
  if (owed === null) return;
  await asAttemptWriter(deps.meta, attemptId, async (held, now) => {
    if (keptOwed(now) === null) await keepWait(held, now, { kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId, ...(person ? { person: true } : { since: owed.since }), owed }, amount: now.takenAmount ?? now.amount });
  });
}

/** What of an automatic refund a payment is still to give: its part of the sum, or all that it holds. */
async function dueOf(held: MetaDb, attempt: PaymentAttempt, owed: SumOwed | null): Promise<{ amount: string; unsure: boolean }> {
  if (owed === null) return { amount: (await owedOf(held, attempt, autoDue(attempt.id))).amount, unsure: false };
  const { parts } = await sharesOf(held, attempt.payable, owed, (one) => autoMark(one.id), true);
  const mine = parts.find((one) => one.attempt.id === attempt.id);
  return { amount: mine?.amount ?? '0', unsure: mine?.unsure ?? false };
}

/** Marks a payment's part of a sum for a person, and tells them. */
async function owedPart(deps: Pick<RefundDeps, 'meta' | 'notices' | 'now'>, attemptId: string, owed: SumOwed, message: (attempt: PaymentAttempt, amount: string) => string): Promise<void> {
  await markOwed(deps, attemptId, { marked: () => false, raises: true, amount: async (held, attempt) => (await dueOf(held, attempt, owed)).amount, message, reason: async () => null, job: PAYMENTS_AUTO_REFUND_JOB, again: { attemptId, person: true, owed } });
}

/** Asks anew about every payment of a record whose money goes back in part: what one gave, or gave back too little of, changes the others' parts. False where this is no such record. */
export async function partsAskedAgain(meta: MetaDb, attempt: PaymentAttempt): Promise<boolean> {
  if (keptOwed(attempt) === null) return false;
  for (const one of await paymentAttemptsRepo(meta).forPayable(attempt.payable, 50)) {
    const wait = one.owedWaits.find((kept) => kept.kind === PAYMENTS_AUTO_REFUND_JOB);
    // Never left to a job that runs already: it may have read what is owed before this news.
    if (wait !== undefined && keptOwed(one) !== null) await jobsRepo(meta).enqueue({ kind: wait.kind, payload: wait.payload, maxAttempts: 20 });
  }
  return true;
}

/** All that the payment holds goes back. */
const autoDue = (attemptId: string): DueBack => ({ amount: null, since: null, key: autoMark(attemptId) });

/** An automatic refund that was not made, or came back: owed, for a person. `refund` null: it could not be asked for at all. */
export async function autoRefundOwed(deps: Pick<RefundDeps, 'meta' | 'notices' | 'now'>, attemptId: string, refund: RefundRow | null, why: string | null = null): Promise<void> {
  const seen = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  const owed = seen === null ? null : keptOwed(seen);
  await markOwed(deps, attemptId, {
    marked: () => false,
    raises: true,
    amount: async (held, attempt) => (await dueOf(held, attempt, keptOwed(attempt))).amount,
    message: (attempt, amount) => `The automatic refund of ${attempt.payableLabel} was not made: ${amount} ${attempt.takenCurrency ?? attempt.currency}. Someone who may refund gives the money back.`,
    reason: async () => (refund === null ? why : serviceSaid(refund)),
    job: PAYMENTS_AUTO_REFUND_JOB,
    // Once marked for a person, it is not asked for by itself any more.
    again: { attemptId, person: true, ...(owed === null ? {} : { owed }) },
  });
  await keepOwed(deps, attemptId, owed);
}

/** What the paid record reads now in its status column; null where it cannot be told. */
async function recordStatus(deps: Pick<RefundDeps, 'meta' | 'sources'>, attempt: PaymentAttempt): Promise<string | null> {
  const { connectionId, tableName, rowKey } = attempt.payable;
  if (connectionId === null || tableName === null) return null;
  const column = (await payableProfilesRepo(deps.meta).byTable(connectionId, tableName))?.mapping?.status?.column;
  if (column === undefined) return null;
  const row = await deps.sources.readRow(connectionId, tableName, rowKey);
  return row === null ? null : String(row[column] ?? '');
}

/** The bank decides a dispute on the payment: its automatic refund waits for that, and is told as owed meanwhile. */
async function autoRefundWaits(deps: RefundDeps, attempt: PaymentAttempt, was: string | null): Promise<void> {
  const status = was ?? (await recordStatus(deps, attempt));
  const owed = keptOwed(attempt);
  await markOwed(deps, attempt.id, {
    marked: (attempt) => isMarked(attempt) && attempt.check === null,
    amount: async (held, now) => (await dueOf(held, now, keptOwed(now))).amount,
    message: (now, amount) => `The automatic refund of ${now.payableLabel} waits until the dispute on its payment is decided: ${amount} ${now.takenCurrency ?? now.currency}.`,
    reason: async () => null,
    job: PAYMENTS_AUTO_REFUND_JOB,
    after: { attemptId: attempt.id, ...(status === null ? {} : { while: status }), ...(owed === null ? {} : { owed }) },
  });
  await keepOwed(deps, attempt.id, owed);
}

interface AutoRefundHow {
  since?: number | undefined;
  person?: true | undefined;
  /** The sum the app worked out for the move; absent, all that the payment holds. */
  owed?: SumOwed | undefined;
}

export type AutoRefundOutcome = 'refunded' | 'asked' | 'nothing' | 'refused' | 'waits';

/**
 * Gives an automatic refund: once per payment, for what it still holds.
 * `asked`: the service has not answered yet, and is asked again. Throws while
 * it cannot finish (a database away), so the job tries again; `last` is its
 * last try, after which the money is owed. `waits`: a dispute is open, and it
 * is asked for once the bank has decided. `was`: it waited for that, while the
 * record read so. `since`: when it became owed; asked for long after that (a
 * server was stopped), the payment service is asked first what it gave back.
 * `person`: marked for a person before, so it is marked for them again. `owed`:
 * the sum a move gives back of the record, of which this payment gives its part.
 */
export async function giveAutoRefund(deps: RefundDeps, attemptId: string, last = false, was: string | null = null, how: AutoRefundHow = {}): Promise<AutoRefundOutcome> {
  try {
    await keepOwed(deps, attemptId, how.owed ?? null, how.person === true);
    const outcome = await giveOnce(deps, attemptId, was, how);
    if (outcome === 'refunded' || outcome === 'asked') await settled(deps, attemptId);
    return outcome;
  } catch (error) {
    if (last) await autoRefundOwed(deps, attemptId, null);
    throw error;
  }
}

/**
 * Nothing is left to ask for: given, or on its way, or the bank's. Kept with the payment all the same: where a refund
 * fails later, or the bank gives back what it took, the money is owed, and told to a person.
 */
async function settled(deps: RefundDeps, attemptId: string, person = true): Promise<void> {
  const before = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  const owed = before === null ? null : keptOwed(before);
  await waitedFor(deps, attemptId, PAYMENTS_AUTO_REFUND_JOB);
  await asAttemptWriter(deps.meta, attemptId, async (held, now) => keepWait(held, now, { kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId, ...(person ? { person: true } : {}), ...(owed === null ? {} : { owed }) }, amount: now.takenAmount ?? now.amount }));
}

async function giveOnce(deps: RefundDeps, attemptId: string, was: string | null, how: AutoRefundHow): Promise<AutoRefundOutcome> {
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (attempt === null) return 'nothing';
  const refunds = refundsRepo(deps.meta);
  const auto = async (): Promise<RefundRow | null> => (await refunds.forAttempt(attempt.id)).filter((one) => one.source === 'auto').at(-1) ?? null;
  const before = await auto();
  if (before !== null) {
    // Asked before by a run that stopped before it said so.
    if (givesBackByItself(before)) await sayHowItStands(deps, attempt, before);
    if (stands(before)) await settled(deps, attempt.id);
    // A payment is refunded by itself once: what a sum still asks of it is a person's.
    if (how.person === true || keptOwed(attempt) !== null) await autoRefundOwed(deps, attempt.id, null);
    return 'nothing';
  }
  if (!refundable(attempt)) {
    // Cancelled while the bank has the money: owed once the dispute is won after all.
    if (attempt.state === 'recorded' && attempt.takenAmount !== null) await settled(deps, attempt.id, how.person === true || !bankHasIt(attempt));
    return 'nothing';
  }
  if (how.person === true) {
    await autoRefundOwed(deps, attempt.id, null);
    return 'refused';
  }
  if (await bankDecides(deps.meta, attempt, (deps.now ?? Date.now)())) {
    await autoRefundWaits(deps, attempt, was);
    return 'waits';
  }
  // Somebody moved the record elsewhere while the bank decided: what was cancelled may stand again, so a person looks.
  if (was !== null) {
    const now = await recordStatus(deps, attempt);
    if (now !== was) {
      await autoRefundOwed(deps, attempt.id, null);
      return 'refused';
    }
  }
  // Somebody may have given it back at the payment service. Where that cannot say, only what became owed just now is asked for: later, a server was stopped, and a person looks.
  if (!(await refundsKnown(() => refundsSaid(deps, attempt.id))) && was === null && how.since !== undefined && (deps.now ?? Date.now)() - how.since > AT_ONCE_MS) {
    await autoRefundOwed(deps, attempt.id, null);
    return 'refused';
  }
  const fresh = (await paymentAttemptsRepo(deps.meta).byId(attempt.id)) ?? attempt;
  const { amount, unsure } = await dueOf(deps.meta, fresh, keptOwed(fresh));
  if (compareAmounts(amount, '0') !== 1) {
    await settled(deps, attempt.id);
    return 'nothing';
  }
  // The service named money it gave back, and not when or what for: a part of it may have been this.
  if (unsure) {
    await autoRefundOwed(deps, attempt.id, null);
    return 'refused';
  }
  const still: StillToGive = async (held, now, sum) => compareAmounts((await dueOf(held, now, keptOwed(now))).amount, sum) === 0;
  const ref = attempt.payable;
  const profile = ref.kind === 'profile' && ref.connectionId !== null && ref.tableName !== null ? await payableProfilesRepo(deps.meta).byTable(ref.connectionId, ref.tableName) : null;
  const rows = profile?.mapping?.refunds?.model === 'rows' ? profile.mapping.refunds : null;
  const payments = profile?.mapping?.payments.kind === 'table' ? profile.mapping.payments : null;

  let why: string | null = null;
  if (rows === null || payments === null || ref.connectionId === null) {
    // The column model: Adminium's own refund, as a person's.
    const answer = await requestRefund(deps, { attemptId: attempt.id, amount, reason: 'requested_by_customer', note: null, key: autoMark(attempt.id), requestedBy: null, source: 'auto', still });
    // Another refund of this payment was just made: worked out anew.
    if (!answer.ok && answer.refusal.code === 'BUSY') throw new Error(answer.refusal.message);
    if (!answer.ok) why = answer.refusal.message;
  } else {
    // The rows model: the app's own refund row, written by Adminium as the system, then its money sent back.
    await refundAsAppRow(deps, attempt, { rows, payments, connectionId: ref.connectionId }, amount, autoMark(attempt.id), null, 'auto', autoMark(attempt.id), still);
  }
  const made = await auto();
  if (made !== null) return sayHowItStands(deps, attempt, made);
  await autoRefundOwed(deps, attempt.id, null, why);
  return 'refused';
}

/** Tells where an automatic refund stands, once: given, or owed. One the service has not answered yet is told when it does. */
async function sayHowItStands(deps: RefundDeps, attempt: PaymentAttempt, refund: RefundRow): Promise<Exclude<AutoRefundOutcome, 'nothing' | 'waits'>> {
  if (refund.state === 'requested') return 'asked';
  if (refund.state === 'failed' || refund.state === 'cancelled') {
    await autoRefundOwed(deps, attempt.id, refund);
    return 'refused';
  }
  await tellGivenByItself(deps, refund);
  return 'refunded';
}

type RowsRefunds = Extract<NonNullable<NonNullable<PayableProfile['mapping']>['refunds']>, { model: 'rows' }>;
type TablePayments = Extract<NonNullable<PayableProfile['mapping']>['payments'], { kind: 'table' }>;

/**
 * Writes the app's own refund row for an amount of a payment, as the system,
 * then asks its money back. The row carries `mark` in its reference column
 * until the provider's reference replaces it, so a second call finds the row
 * it wrote and never writes two.
 */
async function refundAsAppRow(
  deps: RefundDeps,
  attempt: PaymentAttempt,
  place: { rows: RowsRefunds; payments: TablePayments; connectionId: string },
  amount: string,
  mark: string,
  requestedBy: string | null,
  source: 'app' | 'auto',
  key?: string,
  still?: StillToGive,
): Promise<'asked' | 'refused'> {
  const { rows, payments } = place;
  const refundTable = await deps.sources.table(place.connectionId, rows.table);
  const paymentTable = await deps.sources.table(place.connectionId, payments.table);
  if (refundTable === null || paymentTable === null) return 'refused';
  const db = refundTable.target.db;
  const marked = (await db.selectFrom(refundTable.table.id as never).selectAll().where(sql.ref(rows.providerRef), '=', mark).limit(1).execute()) as Record<string, unknown>[];
  let row = marked[0] ?? null;
  if (row === null) {
    const paymentRow = ((await paymentTable.target.db.selectFrom(paymentTable.table.id as never).selectAll().where(sql.ref(payments.reference), '=', attempt.id).limit(1).execute()) as Record<string, unknown>[])[0];
    if (paymentRow === undefined || paymentTable.table.primaryKey.length !== 1) return 'refused';
    const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
    const value = payments.amountUnit === 'minor' ? decimalToMinor(amount, scale) : amount;
    if (value === null) return 'refused';
    const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
    const actor = { kind: 'system' as const, id: null, label: 'Refund' };
    row = await writes.create({
      target: refundTable.target,
      values: { ...(rows.auto?.values ?? {}), [rows.payment]: paymentRow[paymentTable.table.primaryKey[0]!], [rows.amount]: value, [rows.providerRef]: mark, [rows.state]: 'asked' },
      context: { origin: 'payment', hops: 0, actor, request: null },
      // Told as any new row is (the audit row, the app's rules and mail); asked for below.
      announce: async (created) => {
        const pk = Object.fromEntries(refundTable.table.primaryKey.map((column) => [column, created[column]]));
        // The refund of a rehearsal's payment is the rehearsal's: entered before anybody hears of it, or its mail goes to whoever the row names.
        const paid = Object.fromEntries(paymentTable.table.primaryKey.map((column) => [column, paymentRow[column]]));
        const lists = await sampleListsNaming(deps.meta, paymentTable.target.db, place.connectionId, paymentTable.table, paid).catch(() => []);
        if (lists.length > 0) await enterOf(deps, refundTable, pk, lists, { kind: 'profile', connectionId: place.connectionId, tableName: paymentTable.table.id, rowKey: rowKeyOf(paymentTable.table, paymentRow) });
        if (deps.app === undefined) return;
        await afterRecordWrite(deps.app, {
          request: null,
          actor,
          meta: deps.meta,
          connectionId: refundTable.target.connectionId,
          table: refundTable.table,
          action: 'create',
          entity: { connectionId: refundTable.target.connectionId, table: refundTable.table.id, pk, label: pkLabel(refundTable.table, pk) },
          before: null,
          after: created,
          origin: 'payment',
        });
      },
    });
  }
  const outcome = await askAppRefund(deps, { connectionId: place.connectionId, table: refundTable.table.id, rowKey: rowKeyOf(refundTable.table, row) }, requestedBy, source, key, still);
  return outcome === 'not-sent' ? 'refused' : 'asked';
}

/**
 * A membership's refund, asked by the engine for a member's withdrawal or by
 * staff ending a membership now: Adminium's own refund, or, for an app that
 * keeps its refunds as rows, the app's own refund row written for it, so the
 * app's books say so. `still`: asked once more where the amount is held (`RefundRequest`).
 */
export async function membershipRefund(asked: RefundDeps, input: { attemptId: string; amount: string; key: string; note: string; requestedBy: string | null; byMember: boolean; still?: StillToGive | undefined }): Promise<boolean> {
  // Refused at once, it is owed: whoever asks marks it and tells so.
  const deps: RefundDeps = { ...asked, refusalTold: true };
  const attempt = await paymentAttemptsRepo(deps.meta).byId(input.attemptId);
  if (attempt === null) return false;
  const ref = attempt.payable;
  const profile = ref.kind === 'profile' && ref.connectionId !== null && ref.tableName !== null ? await payableProfilesRepo(deps.meta).byTable(ref.connectionId, ref.tableName) : null;
  const rows = profile?.mapping?.refunds?.model === 'rows' ? profile.mapping.refunds : null;
  const payments = profile?.mapping?.payments.kind === 'table' ? profile.mapping.payments : null;
  if (rows === null || payments === null || ref.connectionId === null) {
    const answer = await requestRefund(deps, { attemptId: attempt.id, amount: input.amount, key: input.key, reason: 'requested_by_customer', note: input.note, requestedBy: input.requestedBy, still: input.still, ...(input.byMember ? { source: 'member' as const } : {}) });
    return answer.ok;
  }
  // Asked before under this key: that refund stands for it, whatever the row's reference says now.
  const known = await refundsRepo(deps.meta).byKey(input.key);
  if (known !== null) return known.attemptId === attempt.id && known.state !== 'failed';
  if (!refundable(attempt)) return false;
  return (await refundAsAppRow(deps, attempt, { rows, payments, connectionId: ref.connectionId }, input.amount, `mbr:${input.key}`.slice(0, 60), input.requestedBy, 'auto', input.key, input.still)) === 'asked';
}

/** `while`: what its record read as it began to wait for a dispute. */
const autoRefundPayload = z.object({ attemptId: z.string().min(1).max(64), while: z.string().max(200).optional(), since: z.number().int().optional(), person: z.literal(true).optional(), owed: z.object({ amount: z.string().min(1).max(32), since: z.number().int(), earlier: z.array(z.string().min(1).max(200)).max(500).optional() }).strict().optional() }).strict();

export function registerAutoRefundHandler(registry: JobRegistry, deps: RefundDeps): void {
  registry.registerJobHandler(PAYMENTS_AUTO_REFUND_JOB, autoRefundPayload, async (payload, ctx) => ({ outcome: await giveAutoRefund(deps, payload.attemptId, ctx.attempt >= ctx.maxAttempts, payload.while ?? null, payload) }), { internal: true });
}
