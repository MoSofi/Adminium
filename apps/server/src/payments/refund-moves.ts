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
 * Each one is in Activity and tells the payment managers.
 */
import { decimalToMinor } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { payableProfilesRepo, paymentAttemptsRepo, refundsRepo, type PayableProfile, type PaymentAttempt, type RefundOn } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';

import { afterRecordWrite, type RecordWriteEvent } from '../crud/after-record-write.js';
import { pkLabel } from '../crud/records.js';
import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { sampleListsNaming } from '../apps/sample-ledger.js';
import type { JobRegistry } from '../jobs/registry.js';
import { askAppRefund } from './app-refunds.js';
import { noticeMoney, tellPaymentManagers } from './notices.js';
import { rowKeyOf } from './payables.js';
import { enterOf } from './sample-money.js';
import { refundableOf, requestRefund, type RefundDeps } from './refunds.js';

export const PAYMENTS_AUTO_REFUND_JOB = 'payments.auto-refund';

/** What a payment is flagged with when a move would have refunded it, but nobody who may refund made it (or the app's switch is off). */
export const REFUND_OWED = 'REFUND_OWED';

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
  return {
    async onRecordEvent(event: RecordWriteEvent): Promise<void> {
      if (event.action !== 'update' || event.before === null || event.after === null) return;
      try {
        const profile = await payableProfilesRepo(deps.meta).byTable(event.connectionId, event.table.id);
        const on = profile?.mapping?.refundOn;
        const status = profile?.mapping?.status;
        if (profile == null || on === undefined || status == null) return;
        const from = String(event.before[status.column] ?? '');
        const to = String(event.after[status.column] ?? '');
        if (from === to) return;
        const move = on.moves.find((one) => one.to === to && (one.from === undefined || one.from.includes(from)));
        if (move === undefined) return;
        const ref = { kind: profile.shape != null ? ('shape' as const) : ('profile' as const), connectionId: event.connectionId, tableName: event.table.id, rowKey: rowKeyOf(event.table, event.after) };
        const paid = (await paymentAttemptsRepo(deps.meta).forPayable(ref, 50)).filter(refundable);
        if (paid.length === 0) return;
        const verdict = await judge(deps, event.connectionId, on, move, await moverOf(event, profile.ownerApp), event.after);
        if (verdict === 'none') return;
        for (const attempt of paid) {
          if (verdict === 'refund') {
            await deps.enqueue?.({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: attempt.id }, dedupeKey: `${PAYMENTS_AUTO_REFUND_JOB}:${attempt.id}`, maxAttempts: 20 });
          } else {
            await paymentAttemptsRepo(deps.meta).flagRecorded(attempt.id, { code: REFUND_OWED, message: `${attempt.payableLabel} moved to ${to}: its online payment is owed a refund. Someone who may refund gives it back.` }, (deps.now ?? Date.now)());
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
  for (const attempt of (await paymentAttemptsRepo(deps.meta).forPayable(ref, 50)).filter(refundable)) {
    if ((await refunds.forAttempt(attempt.id)).some((one) => one.source === 'auto')) continue;
    await deps.enqueue?.({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: attempt.id }, dedupeKey: `${PAYMENTS_AUTO_REFUND_JOB}:${attempt.id}`, maxAttempts: 20 });
  }
}

/** The mark an automatic refund row carries in its reference column until the provider's reference replaces it. */
const autoMark = (attemptId: string): string => `auto:${attemptId}`;

/**
 * Gives an automatic refund: once per payment, for what it still holds.
 * Throws while it cannot finish (a database away), so the job tries again.
 */
export async function giveAutoRefund(deps: RefundDeps, attemptId: string): Promise<'refunded' | 'nothing' | 'refused'> {
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (attempt === null || !refundable(attempt)) return 'nothing';
  const refunds = refundsRepo(deps.meta);
  if ((await refunds.forAttempt(attempt.id)).some((one) => one.source === 'auto')) return 'nothing';
  const amount = refundableOf(attempt);
  const ref = attempt.payable;
  const profile = ref.kind === 'profile' && ref.connectionId !== null && ref.tableName !== null ? await payableProfilesRepo(deps.meta).byTable(ref.connectionId, ref.tableName) : null;
  const rows = profile?.mapping?.refunds?.model === 'rows' ? profile.mapping.refunds : null;
  const payments = profile?.mapping?.payments.kind === 'table' ? profile.mapping.payments : null;

  if (rows === null || payments === null || ref.connectionId === null) {
    // The column model: Adminium's own refund, as a person's.
    const answer = await requestRefund(deps, { attemptId: attempt.id, amount, reason: 'requested_by_customer', note: null, key: autoMark(attempt.id), requestedBy: null, source: 'auto' });
    if (!answer.ok) return 'refused';
    await tellAuto(deps, attempt, profile, amount);
    return 'refunded';
  }

  // The rows model: the app's own refund row, written by Adminium as the system, then its money sent back.
  const outcome = await refundAsAppRow(deps, attempt, { rows, payments, connectionId: ref.connectionId }, amount, autoMark(attempt.id), null, 'auto');
  if (outcome !== 'asked') return 'refused';
  await tellAuto(deps, attempt, profile, amount);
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
  const outcome = await askAppRefund(deps, { connectionId: place.connectionId, table: refundTable.table.id, rowKey: rowKeyOf(refundTable.table, row) }, requestedBy, source, key);
  return outcome === 'not-sent' ? 'refused' : 'asked';
}

/**
 * A membership's refund, asked by the engine for a member's withdrawal or by
 * staff ending a membership now: Adminium's own refund, or, for an app that
 * keeps its refunds as rows, the app's own refund row written for it, so the
 * app's books say so.
 */
export async function membershipRefund(deps: RefundDeps, input: { attemptId: string; amount: string; key: string; note: string; requestedBy: string | null; byMember: boolean }): Promise<boolean> {
  const attempt = await paymentAttemptsRepo(deps.meta).byId(input.attemptId);
  if (attempt === null) return false;
  const ref = attempt.payable;
  const profile = ref.kind === 'profile' && ref.connectionId !== null && ref.tableName !== null ? await payableProfilesRepo(deps.meta).byTable(ref.connectionId, ref.tableName) : null;
  const rows = profile?.mapping?.refunds?.model === 'rows' ? profile.mapping.refunds : null;
  const payments = profile?.mapping?.payments.kind === 'table' ? profile.mapping.payments : null;
  if (rows === null || payments === null || ref.connectionId === null) {
    const answer = await requestRefund(deps, { attemptId: attempt.id, amount: input.amount, key: input.key, reason: 'requested_by_customer', note: input.note, requestedBy: input.requestedBy, ...(input.byMember ? { source: 'member' as const } : {}) });
    return answer.ok;
  }
  // Asked before under this key: that refund stands for it, whatever the row's reference says now.
  const known = await refundsRepo(deps.meta).byKey(input.key);
  if (known !== null) return known.attemptId === attempt.id && known.state !== 'failed';
  if (!refundable(attempt)) return false;
  return (await refundAsAppRow(deps, attempt, { rows, payments, connectionId: ref.connectionId }, input.amount, `mbr:${input.key}`.slice(0, 60), input.requestedBy, 'auto', input.key)) === 'asked';
}

/** The payment managers are told of each automatic refund, once. */
async function tellAuto(deps: RefundDeps, attempt: PaymentAttempt, profile: PayableProfile | null, amount: string): Promise<void> {
  if (deps.notices === undefined) return;
  // A try-out's refund is told as one, or it reads as a member's.
  const test = attempt.mode !== 'live';
  await tellPaymentManagers(deps.notices, {
    kind: 'payments.auto-refund',
    about: `auto-refund:${attempt.id}`,
    words: (locale) => ({
      title: test ? { key: 'autoRefund.titleTest', fallback: 'Test payment refunded automatically' } : { key: 'autoRefund.title', fallback: 'Refunded automatically' },
      body: { key: 'autoRefund.body', fallback: '{amount} for {label}, after its free cancellation in {app}' },
      values: { amount: noticeMoney(amount, attempt.takenCurrency ?? attempt.currency, locale), label: attempt.payableLabel, app: profile?.ownerApp ?? '' },
    }),
  }).catch(() => 0);
}

const autoRefundPayload = z.object({ attemptId: z.string().min(1).max(64) }).strict();

/** A buyer's withdrawal made online (`payments.payables[].withdraw`): the refund of what the app gives back, started by a job. */
export const PAYMENTS_WITHDRAW_REFUND_JOB = 'payments.withdraw-refund';

const withdrawRefundPayload = z.object({ attemptId: z.string().min(1).max(64), amount: z.string().min(1).max(32), key: z.string().min(1).max(120) }).strict();

export function registerAutoRefundHandler(registry: JobRegistry, deps: RefundDeps): void {
  registry.registerJobHandler(PAYMENTS_AUTO_REFUND_JOB, autoRefundPayload, async (payload) => ({ outcome: await giveAutoRefund(deps, payload.attemptId) }), { internal: true });
  // Started as a member's own withdrawal is: the buyer's, recorded as such, in the app's own refund rows where it keeps them.
  registry.registerJobHandler(
    PAYMENTS_WITHDRAW_REFUND_JOB,
    withdrawRefundPayload,
    async (payload) => ({ asked: await membershipRefund(deps, { attemptId: payload.attemptId, amount: payload.amount, key: payload.key, note: 'Withdrawn within the legal period.', requestedBy: null, byMember: true }) }),
    { internal: true },
  );
}
