// SPDX-License-Identifier: MIT
/**
 * REFUNDS AN APP KEEPS AS ROWS OF ITS OWN (E4, the rows model).
 *
 * Tickets, Ordering, Hotel and the till keep a refund as a row of their own
 * refund table. Their staff write that row as they always did; a row that
 * sends money back (the mapping's `when`, such as `method eq online`) was
 * already held to the refund right before it committed (`crud/payment-rows.ts`).
 * After the commit, Adminium sends the money back FOR THAT ROW:
 *
 *  1. The row is read again: its payment row (the mapping's `payment` link)
 *     names the payment taken online by its reference (the attempt id), and
 *     its amount is read once, now, in the payment's own decimals. That amount
 *     is what is asked, and it is frozen in Adminium's own refund: a later
 *     change to the row is never sent again.
 *  2. The refund is asked under one key per row (`app:<hash>`), so a retry,
 *     a second worker or the sweep below never asks twice.
 *  3. Adminium stamps the row with what it alone writes: the provider's
 *     refund reference and where the refund stands (`asked`, `pending`, `done`,
 *     `not-sent`). It never writes an amount into the app's formulas: the
 *     app's own rollups count a row by its stamp.
 *
 * A refund that cannot be asked (the payment was not taken online, more than
 * is left, disputed) is stamped `not-sent` and kept in Adminium as a failed
 * refund with the reason, so Activity shows it to a person. A refund that
 * fails later (a closed card) is stamped again by the refund's own moves.
 *
 * Every row is reached by a job (`payments.app-refund`), queued when the row
 * is written and by a sweep every five minutes for a row nothing queued (a
 * write that crashed between its commit and its queue), and for one that still
 * says `asked` or `pending` while its refund has moved on (a stamp that was
 * lost, or written over by an older one). The latter is only put right where
 * no person changed the row since, and nobody is mailed of a refund that was
 * done long ago.
 */
import { compareAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { appRefundKeyOf, auditRepo, payableProfilesRepo, paymentAttemptsRepo, refundsRepo, type AppRefundRow, type MetaDb, type PayableMapping, type RefundRow, type RefundRowsMapping } from '@adminium/meta';
import { sql } from 'kysely';
import { z } from 'zod';

import { afterRecordWrite, type RecordWriteEvent } from '../crud/after-record-write.js';
import { pkLabel } from '../crud/records.js';
import type { BalancePassed } from '../crud/write-context.js';
import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { rehashSampleRow } from '../apps/sample-ledger.js';
import type { JobRegistry } from '../jobs/registry.js';
import { conditionHolds, exactAmount, fromMinorUnits, pkOfRowKey, rowKeyOf } from './payables.js';
import { PAYMENTS_APP_REFUND_JOB, enqueueAppRefund } from './app-refund-queue.js';
import { flagPast, tellLeft, wentPast } from './refund-limit.js';
import { requestRefund, type RefundDeps, type StillToGive } from './refunds.js';
import { onlineAttemptOf } from './taken-online.js';

export { PAYMENTS_APP_REFUND_JOB, enqueueAppRefund } from './app-refund-queue.js';

/** Where a refund row stands, as Adminium stamps it. */
export type AppRefundStamp = 'asked' | 'pending' | 'done' | 'not-sent';

/** The stamp of a refund's state: asked of the provider, on its way, done, or not sent (failed, cancelled, refused). */
export function stampOf(refund: Pick<RefundRow, 'state'>): AppRefundStamp {
  switch (refund.state) {
    case 'requested':
      return 'asked';
    case 'pending':
    case 'requires_action':
      return 'pending';
    case 'succeeded':
      return 'done';
    default:
      return 'not-sent';
  }
}

/** The refund table's mapping, with its payable's payments table: the profile that keeps refunds as rows of this table. */
export async function refundTableOf(
  meta: MetaDb,
  connectionId: string,
  tableId: string,
): Promise<{ rows: RefundRowsMapping; payments: Extract<PayableMapping['payments'], { kind: 'table' }>; payable: string } | null> {
  for (const profile of await payableProfilesRepo(meta).list(connectionId)) {
    const refunds = profile.mapping?.refunds;
    const payments = profile.mapping?.payments;
    if (refunds?.model === 'rows' && refunds.table === tableId && payments?.kind === 'table') return { rows: refunds, payments, payable: profile.tableName };
  }
  return null;
}

/**
 * Stamps a refund row with what Adminium alone writes. A row since deleted is
 * left alone. A stamp that changed the row is announced as the paid move is:
 * the audit row, the app's rules and its mail (a "Refund sent" mail on the
 * stamp turning `done`), each once — the outbox's own log keeps a mail to one
 * however often the stamp is written again.
 *
 * The refund may move while the stamp is written (the service says "done"
 * before the job that asked has stamped "pending"): how it stands is read
 * again inside the write, and an older stamp never goes over a newer one.
 * `null`: nothing was asked of the service at all.
 */
async function stamp(deps: RefundDeps, rows: RefundRowsMapping, row: AppRefundRow, refund: RefundRow | null, left?: LeftRow): Promise<void> {
  let stands = refund;
  for (let tries = 1; ; tries += 1) {
    try {
      return await stampAs(deps, rows, row, stands, left);
    } catch (error) {
      if (!(error instanceof RefundMovedOn) || tries === STAMP_TRIES) throw error;
      stands = error.now;
    }
  }
}

/** The refund moved while its stamp was being written from how it stood before. */
class RefundMovedOn extends Error {
  override readonly name = 'RefundMovedOn';
  constructor(readonly now: RefundRow) {
    super('The refund moved while its row was stamped.');
  }
}

/** A row put right long after its refund moved. `mine`: whether it still reads as Adminium left it; one a person changed is theirs. */
interface LeftRow {
  mine: (row: Record<string, unknown>, refund: RefundRow) => boolean;
  /** Nobody is told of it: it was done long ago. */
  quiet: boolean;
}

/** A person changed the row while it was put right. */
class RowChanged extends Error {
  override readonly name = 'RowChanged';
}

/** A refund moves a few times in its life: asked, on its way, done, failed after all. */
const STAMP_TRIES = 10;

async function stampAs(deps: RefundDeps, rows: RefundRowsMapping, row: AppRefundRow, refund: RefundRow | null, left?: LeftRow): Promise<void> {
  const state = refund === null ? 'not-sent' : stampOf(refund);
  const providerRef = refund?.providerRefundId ?? null;
  const found = await deps.sources.table(row.connectionId, row.table);
  if (found === null) return;
  const pk = pkOfRowKey(found.table, row.rowKey);
  if (pk === null) return;
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const actor = { kind: 'system' as const, id: null, label: 'Refund' };
  const passed: BalancePassed[] = [];
  const unmoved = new Set<string>();
  await writes.update({
    target: found.target,
    pk,
    values: { [rows.providerRef]: providerRef, [rows.state]: state },
    // An app may count a refund row only from here on: one that takes its limit below what it allows is a person's to look at, said before the stamp is kept.
    inside: async (_held, after) => {
      if (left !== undefined && refund !== null && !left.mine(after, refund)) throw new RowChanged();
      const now = refund === null ? null : await refundsRepo(deps.meta).byId(refund.id);
      if (now !== null && (stampOf(now) !== state || now.providerRefundId !== providerRef)) throw new RefundMovedOn(now);
      if (refund !== null && wentPast(passed)) await flagPast(deps.meta, refund.id, (deps.now ?? Date.now)());
    },
    // Where a refund stands is what happened to it: no lock or limit of the app keeps it from being said.
    context: { origin: 'payment', hops: 0, actor, request: null, moneyMoved: { passed, left: unmoved }, ...(left?.quiet === true ? { quiet: true as const } : {}) },
    skipIfNone: true,
    announce: async (outcome) => {
      tellLeft(deps.log, refund?.attemptId ?? null, unmoved);
      if (outcome.count === 0 || outcome.after === null || outcome.after === undefined) return;
      // A sample row Adminium stamped is still the sample's own to take away.
      await rehashSampleRow(deps.meta, found.target, pk, { before: outcome.before ?? null, after: outcome.after, set: new Set([rows.providerRef, rows.state]) }).catch(() => undefined);
      if (deps.app === undefined) return;
      const before = outcome.before ?? null;
      // Written again as it stood: nothing changed, nothing to say.
      if (before !== null && before[rows.state] === outcome.after[rows.state] && before[rows.providerRef] === outcome.after[rows.providerRef]) return;
      await afterRecordWrite(deps.app, {
        request: null,
        actor,
        meta: deps.meta,
        connectionId: found.target.connectionId,
        table: found.table,
        action: 'update',
        entity: { connectionId: found.target.connectionId, table: found.table.id, pk, label: pkLabel(found.table, pk) },
        before,
        after: outcome.after,
        origin: 'payment',
        ...(left?.quiet === true ? { quiet: true as const } : {}),
      });
    },
  });
}

export type AppRefundOutcome = 'asked' | 'not-sent' | 'stamped' | 'skipped';

/**
 * Asks the money back for one refund row of an app, and stamps the row. Run
 * again, it asks nothing new: it stamps the row with where its refund stands.
 * Its refund is kept under the row's own key, or under `key` when the engine
 * wrote the row for a refund it was asked under a key of its own.
 */
export async function askAppRefund(deps: RefundDeps, row: AppRefundRow, requestedBy: string | null = null, source: 'app' | 'auto' = 'app', key: string = appRefundKeyOf(row), still?: StillToGive): Promise<AppRefundOutcome> {
  const mapping = await refundTableOf(deps.meta, row.connectionId, row.table);
  if (mapping === null) return 'skipped';
  const { rows, payments } = mapping;
  const refunds = refundsRepo(deps.meta);
  // Asked before (this job again, the sweep, a second worker): the row says where it stands.
  const known = await refunds.forAppRow(row);
  if (known !== null) {
    await stamp(deps, rows, row, known);
    return 'stamped';
  }
  const refund = await deps.sources.readRow(row.connectionId, row.table, row.rowKey);
  if (refund === null || !rows.when.every((condition) => conditionHolds(condition, refund))) return 'skipped';

  // The payment it refunds: taken online, by the attempt recorded into it.
  const paymentKey = refund[rows.payment];
  const payment = paymentKey === null || paymentKey === undefined ? null : await deps.sources.readRow(row.connectionId, payments.table, String(paymentKey));
  // Online by the attempt recorded into that payment row, never by what its reference holds: a typed one that reads
  // like another payment's attempt sends nothing back on that payment.
  const reference = payment?.[payments.reference];
  const paymentsTable = payment === null ? null : await deps.sources.table(row.connectionId, payments.table);
  const link = payment?.[payments.link];
  const payable = link === null || link === undefined ? null : { kind: 'profile' as const, connectionId: row.connectionId, tableName: mapping.payable, rowKey: String(link) };
  const attempt =
    payment === null || paymentsTable === null ? null : await onlineAttemptOf(deps.meta, { connectionId: row.connectionId, table: payments.table, payable, rowKey: rowKeyOf(paymentsTable.table, payment), reference });
  const refuse = async (message: string): Promise<AppRefundOutcome> => {
    await keepRefused(deps, row, attempt, refund[rows.amount], message, requestedBy, source);
    await stamp(deps, rows, row, null);
    return 'not-sent';
  };
  if (attempt === null || attempt.paymentRef === null) return refuse('The payment this refund names was not taken online, so nothing can be sent back online.');

  // The amount, once, in the payment's own decimals.
  const currency = attempt.takenCurrency ?? attempt.currency;
  const scale = currencyScale(currency);
  const raw = refund[rows.amount];
  const amount = payments.amountUnit === 'minor' && (typeof raw === 'number' || typeof raw === 'string') ? fromMinorUnits(Number(raw), scale) : exactAmount(raw, scale);
  if (amount === null) return refuse('The refund row holds no amount that can be sent.');

  const answer = await requestRefund(deps, { attemptId: attempt.id, amount, reason: 'requested_by_customer', note: null, key, requestedBy, source, appRow: row, still });
  if (!answer.ok) return refuse(answer.refusal.message);
  await stamp(deps, rows, row, answer.refund);
  return 'asked';
}

/** A refund done longer ago than this is no news to the customer any more. */
const NO_NEWS_MS = 24 * 60 * 60_000;

/** When a refund ended: as the payment service says it was made, or as it was heard of here. */
const endedAt = (refund: RefundRow): number => Math.min(refund.occurredAt ?? Infinity, refund.settledAt ?? refund.updatedAt);

/** Whether a refund row still reads as it did when its money was asked for: it sends money back online, and that sum. */
function readsAsAsked(place: { rows: RefundRowsMapping; amountUnit: string | undefined }, row: Record<string, unknown>, refund: RefundRow): boolean {
  if (!place.rows.when.every((condition) => conditionHolds(condition, row))) return false;
  const scale = currencyScale(refund.currency);
  const raw = row[place.rows.amount];
  const amount = place.amountUnit === 'minor' && (typeof raw === 'number' || typeof raw === 'string') ? fromMinorUnits(Number(raw), scale) : exactAmount(raw, scale);
  return amount !== null && compareAmounts(amount, refund.amount) === 0;
}

/**
 * Stamps a row that its refund left behind with where that stands. One whose
 * money a person changed since stays as they left it: they may have given it
 * another way.
 */
async function putRight(deps: RefundDeps, row: AppRefundRow): Promise<AppRefundOutcome> {
  const mapping = await refundTableOf(deps.meta, row.connectionId, row.table);
  const known = mapping === null ? null : await refundsRepo(deps.meta).forAppRow(row);
  if (mapping === null || known === null || (await changedByPerson(deps, mapping.rows, row, known))) return 'skipped';
  const place = { rows: mapping.rows, amountUnit: mapping.payments.amountUnit };
  try {
    await stamp(deps, mapping.rows, row, known, { mine: (now, refund) => readsAsAsked(place, now, refund), quiet: (deps.now ?? Date.now)() - endedAt(known) > NO_NEWS_MS });
  } catch (error) {
    if (error instanceof RowChanged) return 'skipped';
    throw error;
  }
  return 'stamped';
}

/** Whether somebody changed what a refund row says of its money since that was asked for: its state, sum, payment or reference, or what makes it one that is sent. A note typed into it says nothing of that. */
const changedByPerson = (deps: Pick<RefundDeps, 'meta'>, rows: RefundRowsMapping, row: AppRefundRow, refund: RefundRow): Promise<boolean> =>
  auditRepo(deps.meta).changedByPerson(row.connectionId, row.table, row.rowKey, refund.createdAt, [rows.state, rows.amount, rows.payment, rows.providerRef, ...rows.when.map((condition) => condition.column)]);

/** A refund that could not be asked, kept as a failed refund with the reason, so Activity shows it to a person. */
async function keepRefused(deps: RefundDeps, row: AppRefundRow, attempt: Awaited<ReturnType<ReturnType<typeof paymentAttemptsRepo>['byId']>>, raw: unknown, message: string, requestedBy: string | null, source: 'app' | 'auto'): Promise<void> {
  const currency = attempt === null ? 'XXX' : (attempt.takenCurrency ?? attempt.currency);
  const amount = attempt === null ? '0' : (exactAmount(raw, currencyScale(currency)) ?? '0');
  await refundsRepo(deps.meta).create(
    {
      attemptId: attempt?.id ?? null,
      paymentId: null,
      provider: attempt?.provider ?? 'none',
      mode: attempt?.mode ?? 'live',
      paymentRef: attempt?.paymentRef ?? 'none',
      amount,
      currency,
      reason: 'requested_by_customer',
      note: null,
      idempotencyKey: appRefundKeyOf(row),
      source,
      requestedBy,
      state: 'failed',
      failureMessage: message.slice(0, 2000),
      appRow: row,
    },
    (deps.now ?? Date.now)(),
  );
}

/**
 * Hears a write to an app's refund table: a row that sends money back is
 * queued to be asked. Never throws: the sweep picks up what it misses.
 */
export function createAppRefundWatch(deps: { meta: MetaDb; enqueue: NonNullable<RefundDeps['enqueue']>; warn?: (fields: Record<string, unknown>, message: string) => void }) {
  return {
    async onRecordEvent(event: RecordWriteEvent): Promise<void> {
      if (event.action === 'delete' || event.after === null) return;
      // Adminium's own writes of the row (its stamps, an automatic refund's row) are asked by the one that wrote them.
      if (event.origin === 'payment') return;
      try {
        const mapping = await refundTableOf(deps.meta, event.connectionId, event.table.id);
        if (mapping === null || !mapping.rows.when.every((condition) => conditionHolds(condition, event.after!))) return;
        await enqueueAppRefund(deps, { connectionId: event.connectionId, table: event.table.id, rowKey: rowKeyOf(event.table, event.after) });
      } catch (error) {
        deps.warn?.({ err: error, table: event.table.id }, 'payments: a refund row could not be queued');
      }
    },
  };
}

/**
 * The sweep: refund rows that send money back and carry no stamp yet (the
 * write committed, and its queue never ran), and those left behind by their
 * refund (`leftBehind`). How many it queued.
 */
export async function pickUpAppRefunds(deps: RefundDeps, limit = 100): Promise<number> {
  let queued = 0;
  const seen = new Set<string>();
  for (const profile of await payableProfilesRepo(deps.meta).list()) {
    const rows = profile.mapping?.refunds;
    const payments = profile.mapping?.payments;
    const connectionId = profile.connectionId;
    if (rows?.model !== 'rows' || seen.has(`${connectionId}\u0000${rows.table}`)) continue;
    seen.add(`${connectionId}\u0000${rows.table}`);
    const found = await deps.sources.table(connectionId, rows.table);
    if (found === null || !found.table.columns.has(rows.state)) continue;
    const unstamped = (await found.target.db
      .selectFrom(found.table.id as never)
      .selectAll()
      .where(sql.ref(rows.state), 'is', null)
      .limit(limit)
      .execute()) as Record<string, unknown>[];
    for (const one of unstamped) {
      if (!rows.when.every((condition) => conditionHolds(condition, one))) continue;
      await enqueueAppRefund(deps, { connectionId, table: found.table.id, rowKey: rowKeyOf(found.table, one) });
      queued += 1;
    }
    queued += await leftBehind(deps, { connectionId, rows, amountUnit: payments?.kind === 'table' ? payments.amountUnit : undefined, found, size: limit });
  }
  return queued;
}

/**
 * Rows that still say their refund is asked for or on its way, and it is done,
 * failed, or further on by now: each is stamped with where it stands. Nothing
 * is asked of the payment service for it, and a row no refund was made for is
 * left alone, as is one whose money a person has changed since. A refund rests there for days at most, so all of them are read.
 */
async function leftBehind(deps: RefundDeps, place: { connectionId: string; rows: RefundRowsMapping; amountUnit: string | undefined; found: NonNullable<Awaited<ReturnType<RefundDeps['sources']['table']>>>; size: number }): Promise<number> {
  const { connectionId, rows, found, size } = place;
  const refunds = refundsRepo(deps.meta);
  const [key] = found.table.primaryKey;
  if (key === undefined || found.table.primaryKey.length !== 1) return 0;
  let queued = 0;
  let after: unknown;
  for (;;) {
    const page = (await found.target.db
      .selectFrom(found.table.id as never)
      .selectAll()
      .where(sql.ref(rows.state), 'in', ['asked', 'pending'])
      .$if(after !== undefined, (query) => query.where(sql.ref(key), '>', after))
      .orderBy(sql.ref(key))
      .limit(size)
      .execute()) as Record<string, unknown>[];
    for (const one of page) {
      const row: AppRefundRow = { connectionId, table: found.table.id, rowKey: rowKeyOf(found.table, one) };
      const refund = await refunds.forAppRow(row);
      if (refund === null || stampOf(refund) === one[rows.state] || !readsAsAsked(place, one, refund) || (await changedByPerson(deps, rows, row, refund))) continue;
      await enqueueAppRefund(deps, row, refund.state, true);
      queued += 1;
    }
    if (page.length < size) return queued;
    after = page.at(-1)![key];
  }
}

const appRefundPayload = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(255), rowKey: z.string().min(1).max(512), left: z.literal(true).optional() }).strict();

export function registerAppRefundHandler(registry: JobRegistry, deps: RefundDeps): void {
  registry.registerJobHandler(PAYMENTS_APP_REFUND_JOB, appRefundPayload, async ({ left, ...row }) => ({ outcome: left === true ? await putRight(deps, row) : await askAppRefund(deps, row) }), { internal: true });
}
