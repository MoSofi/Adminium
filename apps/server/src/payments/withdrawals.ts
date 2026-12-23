// SPDX-License-Identifier: MIT
/**
 * A WITHDRAWAL, FINISHED WHATEVER HAPPENS IN BETWEEN.
 *
 * A buyer's withdrawal made online (`payments.payables[].withdraw`) is three
 * steps: its row is written, the purchase moves, and the refund is asked for.
 * The row is the buyer's right on record, so it stays once it is there, and
 * the other two must follow it, even when the server stops, the database cuts
 * a write off, or the buyer never asks again.
 *
 * So the door queues a look BEFORE it writes the row, for a few minutes later
 * (`PAYMENTS_WITHDRAW_FINISH_JOB`). The look holds the purchase as the door
 * does, finds the row (or none: nothing was withdrawn), does the move if it is
 * still to do, and asks for the refund. Each payment is refunded under a key
 * of its own (`withdraw:<attempt>`), so what was asked already is not asked
 * again.
 *
 * What is still to give is worked out anew each time it is asked (`shares`):
 * every refund of the purchase that stands and was made since the withdrawal
 * is this money, whoever made it and on whichever of its payments.
 *
 * Where it cannot be done (the app's rules refuse the move, the refund is
 * refused, somebody moved the purchase elsewhere or changed the withdrawal
 * meanwhile), the payment is marked "Refund owed" for a person, and the look
 * ends there. From then on nothing is asked by itself, checked or not, also
 * after the mark is gone: whoever was told may have paid it back another way.
 *
 * A refund that fails later, days after it was taken, is heard too
 * (`withdrawalRefundFailed`): what is missing again is marked, never asked for
 * by itself. Whoever marks a payment tells the payment managers.
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { jobsRepo, membershipsRepo, payableProfilesRepo, paymentAttemptsRepo, refundsRepo, sumAmounts, type AttemptWait, type EnqueueJobInput, type MetaDb, type PayableProfile, type PayableRef, type PaymentAttempt, type RefundRow } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { ConnectionManager } from '../connections/manager.js';
import { afterRecordWrite } from '../crud/after-record-write.js';
import { isWriteConflict, ranOutOfTime } from '../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import type { WriteContext } from '../crud/write-context.js';
import type { RecordWriteService } from '../crud/write-service.js';
import { AppError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import { rowsOf } from '../public-api/enrol.js';
import { bankDecides, isMarked, markOwed, markedSince, openMark, REFUND_OWED, saidReason, serviceSaid, smaller, tellOwed, waitedFor, written, type MarkDeps } from './owed.js';
import type { RefundFailing } from './record-deps.js';
import { exactAmount, fromMinorUnits, pkOfRowKey, rowKeyOf } from './payables.js';
import { autoRefundOwed, givesBackByItself, membershipRefund } from './refund-moves.js';
import { WITHDRAW_LOOK, changedByHand, movedByHand, withdrawalBegunHere, withdrawalMadeAt } from './withdrawal-begun.js';
import { asAttemptWriter, failureLooked, refundsKnown, refundsSaid, type RefundDeps, type StillToGive } from './refunds.js';
import { AT_ONCE_MS, markAnew, owedOf, refundableOf, stands } from './still-owed.js';

/** The refund of what the app gives back, on one payment. */
export const PAYMENTS_WITHDRAW_REFUND_JOB = 'payments.withdraw-refund';
/** The look that finishes a withdrawal whose later steps were lost. */
export const PAYMENTS_WITHDRAW_FINISH_JOB = 'payments.withdraw-finish';
/** The look after a refund of a purchase that failed once it had been taken. */
export const PAYMENTS_WITHDRAW_FAILED_JOB = 'payments.withdraw-refund-failed';
/** How long after the door began the look comes: past every round the door makes by itself. */
export const WITHDRAW_FINISH_AFTER_MS = 2 * 60_000;

type Enqueue = (input: EnqueueJobInput) => Promise<unknown>;
type Withdraw = NonNullable<NonNullable<PayableProfile['mapping']>['withdraw']>;

/** `waited`: a dispute on the payment had to be decided first. */
const refundPayload = z.object({ attemptId: z.string().min(1).max(64), amount: z.string().min(1).max(32), key: z.string().min(1).max(120), owed: z.object({ refund: z.string().max(64), since: z.number().int() }).strict().optional(), waited: z.literal(true).optional() }).strict();
const finishPayload = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(300), key: z.string().min(1).max(200), rowKey: z.string().min(1).max(500), refund: z.string().max(64).nullable(), since: z.number().int() }).strict();
const failedPayload = z.object({ attemptId: z.string().min(1).max(64), refundId: z.string().min(1).max(64), at: z.number().int() }).strict();

/** The purchase as the payments know it. */
export function purchaseRef(profile: PayableProfile, connectionId: string, tableName: string, rowKey: string): PayableRef {
  return { kind: profile.shape != null ? 'shape' : 'profile', connectionId, tableName, rowKey };
}

/** Its online payments that were taken and are on record, the newest first. */
const paidOnline = async (meta: MetaDb, ref: PayableRef): Promise<PaymentAttempt[]> => (await paymentAttemptsRepo(meta).forPayable(ref, 50)).filter((attempt) => attempt.state === 'recorded' && attempt.paymentRef !== null);

const refundKey = (attempt: PaymentAttempt): string => `withdraw:${attempt.id}`;

/** What a withdrawal gives back (`refund`, the purchase's own figure in its own unit), and since when it stands. */
export interface WithdrawalOwed {
  refund: unknown;
  since: number;
}

/**
 * What is still to give back, taken apart over the purchase's online payments
 * as far as each goes (`still-owed.ts`). Every refund that stands and was made
 * since the withdrawal counts towards it, on whichever of them, and so does
 * what a person ticked off as paid another way. `asks`: the service may
 * be asked for this part by itself. Not where it was asked already, and
 * nowhere once one of the payments was marked "Refund owed" for a person. `profile` null: its app cannot be read, and the figure
 * is taken as written.
 */
async function shares(meta: MetaDb, profile: PayableProfile | null, ref: PayableRef, owed: WithdrawalOwed): Promise<{ attempt: PaymentAttempt; amount: string; asks: boolean }[]> {
  const attempts = await paidOnline(meta, ref);
  const first = attempts[0];
  if (first === undefined) return [];
  const scale = currencyScale(first.takenCurrency ?? first.currency);
  const whole = profile?.mapping?.amount.unit === 'minor' ? fromMinorUnits(owed.refund, scale) : exactAmount(owed.refund, scale);
  if (whole === null || compareAmounts(whole, '0') !== 1) return [];
  /** What each payment gave of it since, and has left. */
  const each = await Promise.all(
    attempts.map(async (attempt) => {
      const { left } = await owedOf(meta, attempt, { amount: whole, since: owed.since, key: '' });
      const { amount: room, own } = await owedOf(meta, attempt, { amount: null, since: null, key: refundKey(attempt) });
      return { attempt, given: subtractAmounts(whole, left, scale) ?? '0', room, own };
    }),
  );
  let left = subtractAmounts(whole, sumAmounts(each.map((one) => one.given)), scale) ?? '0';
  const marked = attempts.some((attempt) => markedSince(attempt, owed.since) || isMarked(attempt));
  const out: { attempt: PaymentAttempt; amount: string; asks: boolean }[] = [];
  for (const { attempt, room: can, own } of each) {
    if (compareAmounts(left, '0') !== 1) break;
    if (compareAmounts(can, '0') !== 1) continue;
    const amount: string = compareAmounts(left, can) === 1 ? can : left;
    out.push({ attempt, amount, asks: !marked && own === null });
    left = subtractAmounts(left, amount, scale) ?? '0';
  }
  return out;
}

/**
 * Asks for what is still to give back on each online payment of the purchase;
 * asked again, nothing is given twice. What may not be asked by itself is
 * marked for a person.
 */
export async function startWithdrawalRefund(deps: MarkDeps & { enqueue: Enqueue }, profile: PayableProfile, ref: PayableRef, owed: WithdrawalOwed): Promise<{ asked: number; owed: number }> {
  const open = await shares(deps.meta, profile, ref, owed);
  const said = { refund: String(owed.refund), since: owed.since };
  for (const { attempt, amount } of open.filter((share) => share.asks)) {
    await deps.enqueue({ kind: PAYMENTS_WITHDRAW_REFUND_JOB, payload: { attemptId: attempt.id, amount, key: refundKey(attempt), owed: said }, dedupeKey: `${PAYMENTS_WITHDRAW_REFUND_JOB}:${attempt.id}`, maxAttempts: 20 });
  }
  const left = open.filter((share) => !share.asks);
  for (const { attempt } of left) await markOwedShare(deps, attempt.id, shareOf(profile, ref, owed), 'its refund did not start by itself', owed.since);
  return { asked: open.length - left.length, owed: left.length };
}

/** What one payment is still to give back, worked out again by whoever holds it; null for nothing. */
const shareOf =
  (profile: PayableProfile | null, ref: PayableRef, owed: WithdrawalOwed) =>
  async (held: MetaDb, attemptId: string): Promise<string | null> =>
    (await shares(held, profile, ref, owed)).find((one) => one.attempt.id === attemptId)?.amount ?? null;

const owedMessage = (attempt: PaymentAttempt, why: string, amount: string): string =>
  `${attempt.payableLabel} was withdrawn from, and ${why}: ${amount} ${attempt.takenCurrency ?? attempt.currency}. Someone who may refund gives the money back.`;

/** Why the payment service refused Adminium's own refund of a withdrawal, in its own words; null where it did not, or gave no reason. */
async function refusedWhy(held: MetaDb, attempt: PaymentAttempt): Promise<string | null> {
  const own = await refundsRepo(held).byKey(refundKey(attempt));
  return own === null || stands(own) ? null : serviceSaid(own);
}

/** How long the business has to give the money of a withdrawal back, from the withdrawal on. */
const REFUND_DUE_MS = 14 * 86_400_000;

/** Marks one payment of a purchase "Refund owed", once a withdrawal. `after`: what asks for it by itself once a dispute on it is decided. */
async function markOwedShare(deps: MarkDeps, attemptId: string, share: (held: MetaDb, attemptId: string) => Promise<string | null>, why: string, since: number, failed?: RefundRow | null, after?: z.infer<typeof refundPayload>): Promise<void> {
  await markOwed(deps, attemptId, {
    marked: (attempt) => markedSince(attempt, since),
    amount: (held) => share(held, attemptId),
    message: (attempt, amount) => owedMessage(attempt, why, amount),
    reason: async (held, attempt) => (failed?.attemptId === attempt.id ? serviceSaid(failed) : await refusedWhy(held, attempt)),
    due: since + REFUND_DUE_MS,
    job: PAYMENTS_WITHDRAW_REFUND_JOB,
    after,
  });
}

/**
 * The same for a payment of a purchase that was marked since its withdrawal
 * already, whose refund of `failed` failed at `failed.at`: that much more is
 * owed, up to all that is still missing. A mark that a person checked, or that
 * was paid off, stands for what it said; only what failed since is new.
 */
async function markFailed(deps: MarkDeps, profile: PayableProfile, ref: PayableRef, owed: WithdrawalOwed, failed: { attemptId: string; amount: string; at: number; reason: string | null }): Promise<void> {
  const why = 'a refund of it failed afterwards';
  const marked = await asAttemptWriter(deps.meta, failed.attemptId, async (held, attempt) => {
    const mark = openMark(attempt);
    // Marked after it failed: it was counted then.
    if (mark === null && (await paidOnline(held, ref)).some((one) => one.flaggedAt !== null && one.flaggedAt >= failed.at)) return null;
    const holds = refundableOf(attempt);
    // A mark's sum is counted from the day it was set: what was given back since is a part of it.
    const since = mark === null ? [] : (await refundsRepo(held).forAttempt(attempt.id)).filter((one) => stands(one) && one.createdAt >= attempt.flaggedAt!).map((one) => one.amount);
    const missing = smaller(sumAmounts((await shares(held, profile, ref, owed)).map((one) => one.amount)), holds);
    const before = mark === null ? '0' : (mark.amount ?? holds);
    const amount = written(attempt, smaller(sumAmounts([before, failed.amount]), sumAmounts([missing, ...since])));
    if (compareAmounts(amount, before) !== 1) return null;
    const at = (deps.now ?? Date.now)();
    const problem = { code: REFUND_OWED, message: owedMessage(attempt, why, amount), amount, ...saidReason(failed.reason), due: owed.since + REFUND_DUE_MS };
    return mark === null ? markAnew(held, attempt, problem, at) : paymentAttemptsRepo(held).flagRecorded(attempt.id, problem, at, undefined, attempt.flaggedAt!);
  });
  if (marked === true) await tellOwed(deps, failed.attemptId, { corrected: true });
}

/** The door's word that a withdrawal begins, given before anything of it is written. */
export async function expectWithdrawal(enqueue: Enqueue, input: { connectionId: string; table: ResolvedTable; row: Row; refund: unknown; since: number }): Promise<void> {
  await enqueue({
    kind: PAYMENTS_WITHDRAW_FINISH_JOB,
    payload: { connectionId: input.connectionId, table: input.table.id, key: String(input.row[input.table.primaryKey[0]!]), rowKey: rowKeyOf(input.table, input.row), refund: input.refund === null || input.refund === undefined ? null : String(input.refund), since: input.since },
    runAt: Date.now() + WITHDRAW_FINISH_AFTER_MS,
    maxAttempts: 20,
  });
}

/** What an earlier withdrawal row says otherwise than the purchase now: the figures are those of now. */
export function newerFigures(w: Withdraw, withdrawals: ResolvedTable, earlier: Row, purchase: Row): Row {
  return Object.fromEntries([w.refund, w.kept].flatMap((column) => (column === undefined || !withdrawals.columns.has(column) || Number(earlier[column]) === Number(purchase[column]) ? [] : [[column, purchase[column]]])));
}

export interface WithdrawalDeps extends RefundDeps {
  app: FastifyInstance;
  enqueue: Enqueue;
  writes: RecordWriteService;
  manager: Pick<ConnectionManager, 'data'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  zoneOf: (connectionId: string) => Promise<string>;
  /** Looks at the charge of a membership withdrawn from or ended (`memberships/give-back.ts`); `not-ours` for any other payment. */
  withdrawnCharge?: (attemptId: string) => Promise<string>;
}

/** The purchase's app, or its tables, cannot be read now. */
const UNREADABLE = 'The purchase cannot be read now.';

/** Whether what a write met passes by itself: the look comes again, and nobody is troubled yet. */
const passes = (error: unknown): boolean => isWriteConflict(error) || ranOutOfTime(error) || (error instanceof AppError && (error.code === 'CAPACITY_BUSY' || error.code === 'WRITE_CONFLICT'));

/** Finishes a withdrawal on record. Throws while it cannot, so the job tries again; `last` is its last try. */
export async function finishWithdrawal(deps: WithdrawalDeps, input: z.infer<typeof finishPayload>, last: boolean): Promise<'nothing' | 'moved' | 'asked' | 'owed'> {
  const { meta, writes } = deps;
  const { connectionId, key } = input;
  const profile = await payableProfilesRepo(meta).byTable(connectionId, input.table);
  const w = profile?.mapping?.withdraw;
  const status = profile?.mapping?.status;
  const ref: PayableRef = profile === null ? { kind: 'profile', connectionId, tableName: input.table, rowKey: input.rowKey } : purchaseRef(profile, connectionId, input.table, input.rowKey);
  let since = input.since;
  const owed = async (refund: unknown, why: string): Promise<'owed'> => {
    for (const share of await shares(meta, profile, ref, { refund, since })) await markOwedShare(deps, share.attempt.id, shareOf(profile, ref, { refund, since }), why, since);
    return 'owed';
  };
  try {
    const view = await deps.viewFor(connectionId);
    // Not to be read at this moment (its app is being updated, its tables read anew): looked at again.
    if (profile === null || w === undefined || status == null || view === null) throw new Error(UNREADABLE);
    const table = view.table(input.table);
    const withdrawals = view.table(w.table);
    const { db, dialect } = await deps.manager.data(connectionId);
    const zone = await deps.zoneOf(connectionId);
    const store = { db: db as never, view, dialect };
    const purchase = async (): Promise<Row | undefined> => (await rowsOf(store, table, [{ column: table.primaryKey[0]!, op: 'eq', value: key }], 1))[0];
    return await deps.app.bookKeep.holdSale({ connectionId, view, db, dialect, zone, table, key }, async (sale) => {
      const [made] = await rowsOf(store, withdrawals, [{ column: w.link, op: 'eq', value: key }], 1);
      let row = await purchase();
      if (made === undefined || row === undefined) return 'nothing' as const;
      // Asked for twice by the buyer: what was given back since the first ask counts.
      since = Math.min(since, (await withdrawalMadeAt(meta, { connectionId, withdrawals, withdrawal: made })) ?? since);
      const state = String(row[status.column] ?? '');
      let refund = withdrawals.columns.has(w.refund) ? (made[w.refund] ?? row[w.refund]) : row[w.refund];
      if (state !== status.paid && state !== w.state.to) {
        // Somebody moved the purchase elsewhere, and may have paid it back another way: a person looks.
        return owed(refund, `is "${state}" now, so its refund did not start by itself`);
      }
      if (state === w.state.to && (await movedByHand(meta, { connectionId, purchases: table, purchase: row, since }))) return owed(refund, 'its record was moved by hand, so its refund did not start by itself');
      if (state === status.paid) {
        if ((await withdrawalBegunHere(meta, { connectionId, withdrawals, withdrawal: made, purchases: table, purchase: row, expected: since })) === null) return owed(refund, 'its withdrawal was changed before it was finished, so its refund did not start by itself');
        try {
          for (const step of sale === null ? [] : [() => sale.settle(), () => sale.clear(), () => sale.settle()]) await step();
          row = (await purchase()) ?? row;
          refund = row[w.refund];
          const before = row;
          const context: WriteContext = { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: WITHDRAW_LOOK }, request: null };
          const target = (one: ResolvedTable) => ({ connectionId, view, table: one, db, dialect, timezone: zone });
          const figures = newerFigures(w, withdrawals, made, row);
          if (Object.keys(figures).length > 0) await writes.update({ target: target(withdrawals), pk: Object.fromEntries(withdrawals.primaryKey.map((column) => [column, made[column]])), values: figures, before: made, context, announce: async () => undefined });
          const pk = Object.fromEntries(table.primaryKey.map((column) => [column, before[column]]));
          await writes.update({
            target: target(table),
            pk,
            values: { [w.state.column]: w.state.to },
            before,
            context,
            // The buyer's own move, told and judged as the door tells it, only later.
            announce: async (outcome) => {
              const after = (outcome.after as Row | null | undefined) ?? { ...before, [w.state.column]: w.state.to };
              await afterRecordWrite(deps.app, { request: null, actor: { kind: 'system', id: null, label: WITHDRAW_LOOK }, meta, connectionId, table, action: 'update', entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before, after, origin: 'public' });
            },
          });
        } catch (error) {
          if (passes(error)) throw error;
          // Refused: a person's from here. Unless the move itself was made, and only what follows it was not.
          if (String((await purchase())?.[status.column] ?? '') !== w.state.to) return owed(refund, 'its record could not be moved');
        }
      }
      const said = await startWithdrawalRefund(deps, profile, ref, { refund, since });
      return said.asked > 0 ? ('asked' as const) : said.owed > 0 ? ('owed' as const) : state === status.paid ? ('moved' as const) : ('nothing' as const);
    });
  } catch (error) {
    if (last) await owed(input.refund, 'its refund did not start by itself');
    throw error;
  }
}

/** A payment's purchase and what is owed on it. Throws while its app cannot be read, so the job tries again; null for a payment that is gone. */
async function owesNow(meta: MetaDb, attemptId: string, owed: WithdrawalOwed): Promise<{ profile: PayableProfile; ref: PayableRef; owed: WithdrawalOwed } | null> {
  const attempt = await paymentAttemptsRepo(meta).byId(attemptId);
  if (attempt === null) return null;
  const { connectionId, tableName } = attempt.payable;
  const profile = connectionId === null || tableName === null ? null : await payableProfilesRepo(meta).byTable(connectionId, tableName);
  if (profile === null || attempt.state !== 'recorded') throw new Error(UNREADABLE);
  return { profile, ref: attempt.payable, owed };
}

/** Whether a purchase reads withdrawn from no more: somebody moved its record while the bank decided. */
async function movedElsewhere(deps: Pick<WithdrawalDeps, 'sources'>, { profile, ref }: { profile: PayableProfile; ref: PayableRef }): Promise<boolean> {
  const w = profile.mapping?.withdraw;
  const status = profile.mapping?.status;
  if (w === undefined || status == null || ref.connectionId === null || ref.tableName === null) return false;
  const row = await deps.sources.readRow(ref.connectionId, ref.tableName, ref.rowKey);
  return row !== null && String(row[status.column] ?? '') !== w.state.to;
}

/** Whether a payment is one that money may be owed back on by itself: a purchase that may be withdrawn from, or an ended membership's charge. */
async function mayBeOwed(held: MetaDb, attempt: PaymentAttempt): Promise<boolean> {
  const { kind, connectionId, tableName } = attempt.payable;
  if (!attempt.subscription && kind === 'profile' && connectionId !== null && tableName !== null) {
    const profile = await payableProfilesRepo(held).byTable(connectionId, tableName);
    if (profile === null || profile.mapping?.withdraw !== undefined) return true;
  }
  const memberships = membershipsRepo(held);
  const period = await memberships.periodByAttempt(attempt.id);
  return period !== null && (await memberships.get(period.membershipId))?.status === 'ended';
}

/** What is owed on a payment for something else than a withdrawal, a cancelled order or a pause fee, is worked out again by this job; null for none. */
const askedAgain = (attempt: PaymentAttempt): AttemptWait | null => attempt.owedWaits.find((one) => one.kind !== PAYMENTS_WITHDRAW_REFUND_JOB) ?? null;

/**
 * Hears that a refund failed after all: a purchase's, an ended membership's,
 * or one that started by itself after a cancellation, is looked at by a job,
 * which tells of it. Queued on the store the failure is being written on, so
 * there is never one without the other.
 */
export async function heardRefundFailed(attempt: PaymentAttempt, { held, refund: failed }: RefundFailing): Promise<boolean> {
  // A dispute lost and then won: what waited for it is asked for by its own job (`owed.ts`).
  if (failed.source === 'dispute' && attempt.owedWaits.length > 0) return false;
  if (!givesBackByItself(failed) && askedAgain(attempt) === null && !(await mayBeOwed(held, attempt))) return false;
  await jobsRepo(held).enqueue({ kind: PAYMENTS_WITHDRAW_FAILED_JOB, payload: { attemptId: attempt.id, refundId: failed.id, at: failed.updatedAt }, dedupeKey: `${PAYMENTS_WITHDRAW_FAILED_JOB}:${failed.id}`, maxAttempts: 20 });
  return true;
}

/**
 * A refund of a purchase failed, at once or days later. Where the buyer
 * withdrew from the purchase here, what is missing again is marked for a
 * person: every way of it, Adminium's own refund, one that staff made since
 * and that counted, and one from before that left less to ask for.
 */
export async function withdrawalRefundFailed(deps: WithdrawalDeps, input: z.infer<typeof failedPayload>, last: boolean): Promise<'nothing' | 'looked' | 'waiting'> {
  const { meta } = deps;
  const attempt = await paymentAttemptsRepo(meta).byId(input.attemptId);
  const refund = await refundsRepo(meta).byId(input.refundId);
  if (attempt === null || refund === null || stands(refund)) return 'nothing';
  if (givesBackByItself(refund)) {
    await autoRefundOwed(deps, attempt.id, refund);
    return 'looked';
  }
  // One a person made of what a cancelled order or a pause fee owes: that is owed again.
  const again = askedAgain(attempt);
  if (again !== null) {
    await jobsRepo(meta).enqueue({ kind: again.kind, payload: again.payload, dedupeKey: `${again.kind}:${attempt.id}:${refund.id}`, maxAttempts: 20 });
    return 'looked';
  }
  const { connectionId, tableName, rowKey } = attempt.payable;
  if (connectionId === null || tableName === null) return 'nothing';
  const own = refund.idempotencyKey === refundKey(attempt);
  try {
    const charge = (await deps.withdrawnCharge?.(attempt.id)) ?? 'not-ours';
    if (charge !== 'not-ours') return charge === 'waiting' ? 'waiting' : 'looked';
    const profile = await payableProfilesRepo(meta).byTable(connectionId, tableName);
    const view = await deps.viewFor(connectionId);
    if (profile === null || view === null) throw new Error(UNREADABLE);
    const w = profile.mapping?.withdraw;
    const status = profile.mapping?.status;
    if (w === undefined || status == null) return 'nothing';
    const [table, withdrawals] = [view.table(tableName), view.table(w.table)];
    const key = pkOfRowKey(table, rowKey)?.[table.primaryKey[0]!];
    if (key === undefined) return 'nothing';
    const { db, dialect } = await deps.manager.data(connectionId);
    const store = { db: db as never, view, dialect };
    const [made] = await rowsOf(store, withdrawals, [{ column: w.link, op: 'eq', value: key }], 1);
    const [row] = await rowsOf(store, table, [{ column: table.primaryKey[0]!, op: 'eq', value: key }], 1);
    if (made === undefined || row === undefined) return 'nothing';
    // One that staff entered is theirs. Adminium's own refund says by itself that the buyer withdrew here.
    const since = (await withdrawalMadeAt(meta, { connectionId, withdrawals, withdrawal: made })) ?? (own ? refund.createdAt : null);
    if (since === null) return 'nothing';
    // Put back by staff: the buyer keeps what they bought.
    if (String(row[status.column] ?? '') === status.paid && (await changedByHand(meta, { connectionId, purchases: table, purchase: row, since }))) return 'nothing';
    const owed = { refund: withdrawals.columns.has(w.refund) ? (made[w.refund] ?? row[w.refund]) : row[w.refund], since };
    if ((await paidOnline(meta, attempt.payable)).some((one) => markedSince(one, since))) await markFailed(deps, profile, attempt.payable, owed, { attemptId: attempt.id, amount: refund.amount, at: input.at, reason: serviceSaid(refund) });
    else for (const share of await shares(meta, profile, attempt.payable, owed)) await markOwedShare(deps, share.attempt.id, shareOf(profile, attempt.payable, owed), 'a refund of it failed afterwards', since, refund);
    return 'looked';
  } catch (error) {
    if (last && own) await markOwedShare(deps, attempt.id, async () => refund.amount, 'its refund failed afterwards', refund.createdAt, refund);
    throw error;
  }
}

export function registerWithdrawalHandlers(registry: JobRegistry, deps: WithdrawalDeps): void {
  // Started as a member's own withdrawal is: the buyer's, recorded as such, in the app's own refund rows where it keeps them.
  registry.registerJobHandler(
    PAYMENTS_WITHDRAW_REFUND_JOB,
    refundPayload,
    async (payload, ctx) => {
      const { meta } = deps;
      const since = payload.owed?.since ?? (deps.now ?? Date.now)();
      const known = await refundsRepo(meta).byKey(payload.key);
      let amount = known?.amount ?? payload.amount;
      const mark = async (share: (held: MetaDb, attemptId: string) => Promise<string | null> = async () => amount, why = 'its refund did not start by itself'): Promise<{ asked: false }> => {
        await markOwedShare(deps, payload.attemptId, share, why, since);
        await waitedFor(deps, payload.attemptId, PAYMENTS_WITHDRAW_REFUND_JOB);
        return { asked: false };
      };
      try {
        // What is still to give, as it is now: some of it may have been given back since it was asked for.
        const owes = known !== null || payload.owed === undefined ? null : await owesNow(meta, payload.attemptId, payload.owed);
        const still: StillToGive | undefined =
          owes === null
            ? undefined
            : async (held, attempt, sum) => {
                const share = (await shares(held, owes.profile, attempt.payable, owes.owed)).find((one) => one.attempt.id === attempt.id);
                return share !== undefined && share.asks && compareAmounts(share.amount, sum) === 0;
              };
        const attempt = await paymentAttemptsRepo(meta).byId(payload.attemptId);
        if (known === null && attempt !== null && (await bankDecides(meta, attempt, (deps.now ?? Date.now)()))) {
          // The bank has the money until it has decided: asked for then, and told as owed meanwhile.
          await markOwedShare(deps, attempt.id, owes === null ? async () => amount : shareOf(owes.profile, owes.ref, owes.owed), 'its refund waits until the dispute on its payment is decided', since, null, { ...payload, waited: true });
          return { asked: false };
        }
        if (payload.waited === true && owes !== null && (await movedElsewhere(deps, owes))) return await mark(shareOf(owes.profile, owes.ref, owes.owed), 'its record was moved while its dispute was open, so its refund did not start by itself');
        // Somebody may have given it back at the payment service. Where that cannot say, only what became owed just now is asked for: later, a server was stopped, and a person looks.
        if (owes !== null && !(await refundsKnown(() => refundsSaid(deps, payload.attemptId))) && payload.waited !== true && (deps.now ?? Date.now)() - since > AT_ONCE_MS)
          return await mark(shareOf(owes.profile, owes.ref, owes.owed), 'its refund did not start by itself, for it may have been given back already');
        let refused: string | null = null;
        for (;;) {
          if (owes !== null) {
            const share = (await shares(meta, owes.profile, owes.ref, owes.owed)).find((one) => one.attempt.id === payload.attemptId);
            if (share === undefined) return { asked: false };
            amount = share.amount;
            if (!share.asks || (refused !== null && compareAmounts(amount, refused) === 0)) return await mark(shareOf(owes.profile, owes.ref, owes.owed));
          }
          const asked = await membershipRefund(deps, { attemptId: payload.attemptId, amount, key: payload.key, note: 'Withdrawn within the legal period.', requestedBy: null, byMember: true, still });
          // Asked, and refused by the service, stands as a failed refund.
          const made = await refundsRepo(meta).byKey(payload.key);
          if (made === null ? asked : stands(made)) {
            await waitedFor(deps, payload.attemptId, PAYMENTS_WITHDRAW_REFUND_JOB);
            return { asked: true };
          }
          if (made !== null || owes === null) return await mark();
          // Not asked: another refund came between, and the sum is another now. The same sum again is a person's.
          refused = amount;
        }
      } catch (error) {
        const made = await refundsRepo(meta).byKey(payload.key);
        if (ctx.attempt >= ctx.maxAttempts && (made === null || !stands(made))) await mark();
        throw error;
      }
    },
    { internal: true },
  );
  registry.registerJobHandler(PAYMENTS_WITHDRAW_FINISH_JOB, finishPayload, async (payload, ctx) => ({ outcome: await finishWithdrawal(deps, payload, ctx.attempt >= ctx.maxAttempts) }), { internal: true });
  registry.registerJobHandler(PAYMENTS_WITHDRAW_FAILED_JOB, failedPayload, async (payload, ctx) => {
    const last = ctx.attempt >= ctx.maxAttempts;
    let looked = last;
    try {
      const outcome = await withdrawalRefundFailed(deps, payload, last);
      // Waiting for its record or its dispute: told once that is there.
      looked = outcome !== 'waiting';
      return { outcome };
    } finally {
      // Owed or not, the payment managers hear of it once.
      if (looked) await failureLooked(deps, payload.refundId, payload.at);
    }
  }, { internal: true });
}
