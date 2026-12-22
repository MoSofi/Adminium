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
 * again. Where it cannot be done (the app's rules refuse the move, the refund
 * is refused, somebody moved the purchase elsewhere meanwhile), the payment is
 * marked "Refund owed" for a person.
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { payableProfilesRepo, paymentAttemptsRepo, refundsRepo, type EnqueueJobInput, type MetaDb, type PayableProfile, type PayableRef, type PaymentAttempt } from '@adminium/meta';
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
import { exactAmount, fromMinorUnits, rowKeyOf } from './payables.js';
import { membershipRefund, REFUND_OWED } from './refund-moves.js';
import { refundableOf, type RefundDeps } from './refunds.js';

/** The refund of what the app gives back, on one payment. */
export const PAYMENTS_WITHDRAW_REFUND_JOB = 'payments.withdraw-refund';
/** The look that finishes a withdrawal whose later steps were lost. */
export const PAYMENTS_WITHDRAW_FINISH_JOB = 'payments.withdraw-finish';
/** How long after the door began the look comes: past every round the door makes by itself. */
export const WITHDRAW_FINISH_AFTER_MS = 2 * 60_000;

type Enqueue = (input: EnqueueJobInput) => Promise<unknown>;
type Withdraw = NonNullable<NonNullable<PayableProfile['mapping']>['withdraw']>;

const refundPayload = z.object({ attemptId: z.string().min(1).max(64), amount: z.string().min(1).max(32), key: z.string().min(1).max(120) }).strict();
const finishPayload = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(300), key: z.string().min(1).max(200), rowKey: z.string().min(1).max(500), refund: z.string().max(64).nullable() }).strict();

/** The purchase as the payments know it. */
export function purchaseRef(profile: PayableProfile, connectionId: string, tableName: string, rowKey: string): PayableRef {
  return { kind: profile.shape != null ? 'shape' : 'profile', connectionId, tableName, rowKey };
}

/** Its online payments that were taken and are on record, the newest first. */
const paidOnline = async (meta: MetaDb, ref: PayableRef): Promise<PaymentAttempt[]> => (await paymentAttemptsRepo(meta).forPayable(ref, 50)).filter((attempt) => attempt.state === 'recorded' && attempt.paymentRef !== null);

const refundKey = (attempt: PaymentAttempt): string => `withdraw:${attempt.id}`;

/**
 * What is given back, taken apart over the purchase's online payments, as far
 * as each goes: what one gave already for this withdrawal, and what one has
 * still to give. `refund` is the purchase's own figure, in its own unit.
 */
async function shares(meta: MetaDb, profile: PayableProfile, ref: PayableRef, refund: unknown): Promise<{ attempt: PaymentAttempt; amount: string; asked: boolean }[]> {
  const out: { attempt: PaymentAttempt; amount: string; asked: boolean }[] = [];
  let left: string | null = null;
  for (const attempt of await paidOnline(meta, ref)) {
    const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
    left ??= profile.mapping?.amount.unit === 'minor' ? fromMinorUnits(refund, scale) : exactAmount(refund, scale);
    if (left === null || compareAmounts(left, '0') !== 1) break;
    const known = await refundsRepo(meta).byKey(refundKey(attempt));
    const can = known?.amount ?? refundableOf(attempt);
    if (compareAmounts(can, '0') !== 1) continue;
    const amount: string = compareAmounts(left, can) === 1 ? can : left;
    out.push({ attempt, amount, asked: known !== null });
    left = subtractAmounts(left, amount, scale);
  }
  return out;
}

/**
 * Asks for the refund on each online payment of the purchase; asked again,
 * nothing is given twice. One marked "Refund owed" is left to the person who
 * was told: they may have paid it back another way.
 */
export async function startWithdrawalRefund(deps: { meta: MetaDb; enqueue: Enqueue }, profile: PayableProfile, ref: PayableRef, refund: unknown): Promise<number> {
  const open = (await shares(deps.meta, profile, ref, refund)).filter((share) => !share.asked && share.attempt.problem?.code !== REFUND_OWED);
  for (const { attempt, amount } of open) {
    await deps.enqueue({ kind: PAYMENTS_WITHDRAW_REFUND_JOB, payload: { attemptId: attempt.id, amount, key: refundKey(attempt) }, dedupeKey: `${PAYMENTS_WITHDRAW_REFUND_JOB}:${attempt.id}`, maxAttempts: 20 });
  }
  return open.length;
}

/** Marks one payment "Refund owed" for a person, once, unless it holds nothing more to give. */
async function markOwed(meta: MetaDb, attemptId: string, amount: string, why: string, at: number): Promise<void> {
  const attempt = await paymentAttemptsRepo(meta).byId(attemptId);
  if (attempt === null || refundableOf(attempt) === '0' || attempt.problem?.code === REFUND_OWED) return;
  await paymentAttemptsRepo(meta).flagRecorded(attempt.id, { code: REFUND_OWED, message: `${attempt.payableLabel} was withdrawn from, and ${why}. Someone who may refund gives the money back.`, amount }, at);
}

/** The door's word that a withdrawal begins, given before anything of it is written. */
export async function expectWithdrawal(enqueue: Enqueue, input: { connectionId: string; table: ResolvedTable; row: Row; refund: unknown }): Promise<void> {
  await enqueue({
    kind: PAYMENTS_WITHDRAW_FINISH_JOB,
    payload: { connectionId: input.connectionId, table: input.table.id, key: String(input.row[input.table.primaryKey[0]!]), rowKey: rowKeyOf(input.table, input.row), refund: input.refund === null || input.refund === undefined ? null : String(input.refund) },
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
}

/** Whether what a write met passes by itself: the look comes again, and nobody is troubled yet. */
const passes = (error: unknown): boolean => isWriteConflict(error) || ranOutOfTime(error) || (error instanceof AppError && (error.code === 'CAPACITY_BUSY' || error.code === 'WRITE_CONFLICT'));

/** Finishes a withdrawal on record. Throws while it cannot, so the job tries again; `last` is its last try. */
export async function finishWithdrawal(deps: WithdrawalDeps, input: z.infer<typeof finishPayload>, last: boolean): Promise<'nothing' | 'moved' | 'asked' | 'owed'> {
  const { meta, writes } = deps;
  const { connectionId, key } = input;
  const profile = await payableProfilesRepo(meta).byTable(connectionId, input.table);
  const w = profile?.mapping?.withdraw;
  const status = profile?.mapping?.status;
  if (profile == null || w === undefined || status == null) return 'nothing';
  const ref = purchaseRef(profile, connectionId, input.table, input.rowKey);
  const owed = async (refund: unknown, why: string): Promise<void> => {
    for (const share of await shares(meta, profile, ref, refund)) if (!share.asked) await markOwed(meta, share.attempt.id, share.amount, why, (deps.now ?? Date.now)());
  };
  try {
    const view = await deps.viewFor(connectionId);
    if (view === null) return 'nothing';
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
      const state = String(row[status.column] ?? '');
      let refund = withdrawals.columns.has(w.refund) ? (made[w.refund] ?? row[w.refund]) : row[w.refund];
      if (state !== status.paid && state !== w.state.to) {
        // Somebody moved the purchase elsewhere, and may have paid it back another way: a person looks.
        await owed(refund, `is "${state}" now, so its refund did not start by itself`);
        return 'owed' as const;
      }
      if (state === status.paid) {
        try {
          for (const step of sale === null ? [] : [() => sale.settle(), () => sale.clear(), () => sale.settle()]) await step();
          row = (await purchase()) ?? row;
          refund = row[w.refund];
          const before = row;
          const context: WriteContext = { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Withdrawal' }, request: null };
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
              await afterRecordWrite(deps.app, { request: null, actor: { kind: 'system', id: null, label: 'Withdrawal' }, meta, connectionId, table, action: 'update', entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before, after, origin: 'public' });
            },
          });
        } catch (error) {
          if (!last && !passes(error)) await owed(refund, 'its record could not be moved');
          throw error;
        }
      }
      const asked = await startWithdrawalRefund(deps, profile, ref, refund);
      return asked > 0 ? ('asked' as const) : state === status.paid ? ('moved' as const) : ('nothing' as const);
    });
  } catch (error) {
    if (last) await owed(input.refund, 'its refund did not start by itself');
    throw error;
  }
}

export function registerWithdrawalHandlers(registry: JobRegistry, deps: WithdrawalDeps): void {
  // Started as a member's own withdrawal is: the buyer's, recorded as such, in the app's own refund rows where it keeps them.
  registry.registerJobHandler(
    PAYMENTS_WITHDRAW_REFUND_JOB,
    refundPayload,
    async (payload) => {
      const asked = await membershipRefund(deps, { attemptId: payload.attemptId, amount: payload.amount, key: payload.key, note: 'Withdrawn within the legal period.', requestedBy: null, byMember: true });
      if (!asked) await markOwed(deps.meta, payload.attemptId, payload.amount, 'its refund did not start by itself', (deps.now ?? Date.now)());
      return { asked };
    },
    { internal: true },
  );
  registry.registerJobHandler(PAYMENTS_WITHDRAW_FINISH_JOB, finishPayload, async (payload, ctx) => ({ outcome: await finishWithdrawal(deps, payload, ctx.attempt >= ctx.maxAttempts) }), { internal: true });
}
