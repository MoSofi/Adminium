// SPDX-License-Identifier: MIT
/**
 * DATED MONEY EVENTS (plan 92 LA21).
 *
 * A payment's money moves after it was taken: a refund (asked in Adminium,
 * by the app, by the member, or made in the service's own dashboard) and a
 * dispute (opened, then won or lost). Adminium keeps each of these in meta,
 * and writes the app's payment row a running total. A ledger needs more: a
 * line dated when the money moved, so a March refund never rewrites
 * January's statement, and one it can hear as it happens.
 *
 * An app that names a table for them (`payments.events` on a payable whose
 * payments are its own) gets one row per event, about the payment row:
 *
 *   refund          a refund done (its amount, when the service made it, by whom)
 *   refund_undone   a refund done and then failed: the money is the shop's again
 *   dispute_opened  the customer's bank opened a dispute (its amount)
 *   dispute_won     closed for the shop
 *   dispute_lost    closed for the customer: the money went back
 *
 * A lost dispute's money is its own event, never a refund too: what was
 * refunded since it opened is the same money, so the event holds only the rest,
 * and there is none where nothing is left. A refund on its way then that fails
 * later was no part of it: the bank took that much more, in an event of its own. Each event is
 * written ONCE, by an engine key in `ref` (a unique column), however often
 * the record follows: the rows are worked out from what meta holds each time,
 * so a retry, a sweep or two followers at once write nothing twice. The rows
 * are written by Adminium as a payment, and told to the app's outbox, rules
 * and postings as every write is (an add-on's ledger hears them there). No
 * one else may make, change or delete one (`crud/payment-rows.ts`). A test or
 * demo payment stays in Adminium, as its payment row does.
 */
import { DEMO_PAYMENT_KEY, compareAmounts, decimalToMinor, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale, type MoneyEventKind } from '@adminium/manifest';
import { refundsRepo, sumAmounts, type MoneyEventsMapping, type PaymentAttempt, type RefundRow } from '@adminium/meta';

import { sampleListsNaming } from '../apps/sample-ledger.js';
import { afterRecordWrite } from '../crud/after-record-write.js';
import { pkLabel } from '../crud/records.js';
import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import type { Row } from '../crud/mask.js';
import type { BalancePassed } from '../crud/write-context.js';
import { tellPostings } from '../ledgers/announce.js';
import { isOfDispute } from './dispute-rows.js';
import { pkOfRowKey, resolvePayable, rowKeyOf } from './payables.js';
import { flagPast, OnlyAsked, tellLeft, wentPast } from './refund-limit.js';
import { enterOf } from './sample-money.js';
import type { RecordDeps } from './record-deps.js';
import { takenOnline } from './taken-online.js';

/** One event as it is written. */
export interface MoneyEvent {
  ref: string;
  kind: MoneyEventKind;
  /** In major units ("12.50"), in the payment's currency. */
  amount: string;
  currency: string;
  /** When the money moved (epoch ms). */
  at: number;
  source: string | null;
  /** The refund it tells of; none for a dispute that has no row of its own. */
  refund?: string | undefined;
}

export type MoneyEventDeps = Pick<RecordDeps, 'meta'> & { sources?: RecordDeps['sources'] | undefined; writes?: RecordDeps['writes'] | undefined; app?: RecordDeps['app'] | undefined; log?: RecordDeps['log'] | undefined };

/**
 * The events a payment's money has had, from what meta holds: each refund
 * done (and undone) in the payment's currency but a lost dispute's, and the
 * dispute it stands under, if any. `disputed` is what a dispute event said
 * was disputed, when one just did.
 */
export function moneyEventsOf(attempt: PaymentAttempt, refunds: readonly RefundRow[], disputed: { amount: string | null; currency: string | null } | null = null): MoneyEvent[] {
  const currency = attempt.takenCurrency ?? attempt.currency;
  const taken = attempt.takenAmount ?? attempt.amount;
  const out: MoneyEvent[] = [];
  for (const refund of refunds) {
    if (refund.source === 'dispute' || refund.currency !== currency) continue;
    // Done: it reached `succeeded` once (settled), whatever it is now.
    if (refund.settledAt === null) continue;
    out.push({ ref: `refund:${refund.id}`, kind: 'refund', amount: refund.amount, currency, at: refund.occurredAt ?? refund.settledAt, source: refund.source, refund: refund.id });
    if (refund.state === 'failed') out.push({ ref: `refund-undone:${refund.id}`, kind: 'refund_undone', amount: refund.amount, currency, at: refund.undoneAt ?? refund.updatedAt, source: refund.source });
  }
  const dispute = attempt.dispute;
  if (dispute !== null) {
    const base = `${attempt.id}:${String(dispute.at)}`;
    // What the customer's bank took back: the lost dispute's own row, else what the event said, else what was taken.
    const lostRow = refunds.find((refund) => refund.source === 'dispute' && refund.idempotencyKey === `dispute:${base}`.slice(0, 80));
    const said = disputed !== null && disputed.amount !== null && (disputed.currency === null || disputed.currency === currency) ? disputed.amount : null;
    const more = refunds.filter((refund) => refund.source === 'dispute' && refund.currency === currency && refund !== lostRow && isOfDispute(refund, { id: attempt.id, dispute }));
    const tookAll = attempt.disputeTook?.dispute === dispute.at && attempt.disputeTook.currency === currency ? attempt.disputeTook.amount : null;
    const amount = lostRow !== undefined || more.length > 0 ? sumAmounts([...(lostRow === undefined ? [] : [lostRow]), ...more].map((row) => row.amount)) : (said ?? tookAll ?? taken);
    // Lost with no row of its own: a refund given since it opened is this same money, whole or in part.
    const given = refunds.filter((refund) => refund.source !== 'dispute' && refund.currency === currency && refund.createdAt >= dispute.at && refund.state !== 'failed' && refund.state !== 'cancelled');
    const took = lostRow !== undefined ? (lostRow.currency === currency ? lostRow.amount : null) : more.length > 0 ? null : given.reduce<string | null>((left, refund) => (left === null ? null : subtractAmounts(left, refund.amount, currencyScale(currency))), amount);
    out.push({ ref: `dispute-opened:${base}`, kind: 'dispute_opened', amount: said ?? amount, currency, at: dispute.at, source: null });
    if (dispute.state === 'closed' && dispute.outcome !== null) {
      const closedAt = dispute.closedAt ?? dispute.at;
      if (dispute.outcome === 'won') out.push({ ref: `dispute-won:${base}`, kind: 'dispute_won', amount, currency, at: closedAt, source: null });
      else if (took !== null && compareAmounts(took, '0') === 1) out.push({ ref: `dispute-lost:${base}`, kind: 'dispute_lost', amount: took, currency, at: closedAt, source: null, refund: lostRow?.id });
      if (dispute.outcome === 'lost') for (const row of more) out.push({ ref: `dispute-lost:${row.id}`, kind: 'dispute_lost', amount: row.amount, currency, at: row.occurredAt ?? closedAt, source: null, refund: row.id });
    }
  }
  return out;
}

/**
 * Write the events of one payment the app has no row for yet. Only a live
 * payment recorded in a payments table of the app's own whose payable names
 * an events table; anything else writes nothing. The number written.
 */
export async function writeMoneyEvents(deps: MoneyEventDeps, attempt: PaymentAttempt, disputed: { amount: string | null; currency: string | null } | null = null): Promise<number> {
  if (deps.sources === undefined) return 0;
  if (attempt.mode !== 'live' || attempt.provider === DEMO_PAYMENT_KEY) return 0;
  const key = attempt.recordedKey;
  if (attempt.state !== 'recorded' || key === null || !key.startsWith('row:') || attempt.payable.connectionId === null) return 0;
  const payable = await resolvePayable(deps.sources, attempt.payable, { mode: attempt.mode, taken: true });
  if (payable === null || payable.recordInto.kind !== 'table') return 0;
  const into = payable.recordInto;
  const events: MoneyEventsMapping | null | undefined = into.events;
  if (events === null || events === undefined) return 0;
  const connectionId = attempt.payable.connectionId;
  const paymentsTable = await deps.sources.table(connectionId, into.tableName);
  const found = await deps.sources.table(connectionId, events.table);
  if (paymentsTable === null || found === null) return 0;
  const rest = key.slice('row:'.length);
  const paymentKey = pkOfRowKey(paymentsTable.table, rest.slice(rest.indexOf(':') + 1));
  const paymentPk = paymentKey === null ? undefined : Object.values(paymentKey)[0];
  if (paymentPk === undefined || paymentsTable.table.primaryKey.length !== 1) return 0;

  const wanted = moneyEventsOf(attempt, await refundsRepo(deps.meta).forAttempt(attempt.id), disputed);
  if (wanted.length === 0) return 0;
  const db = found.target.db;
  const have = new Set(
    (
      (await db
        .selectFrom(found.table.id)
        .select(db.dynamic.ref(events.ref))
        .where(db.dynamic.ref(events.ref), 'in', wanted.map((event) => event.ref) as never)
        .execute()) as Row[]
    ).map((row) => String(row[events.ref])),
  );
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const actor = { kind: 'system' as const, id: null, label: 'Payment' };
  const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
  let written = 0;
  for (const event of wanted) {
    if (have.has(event.ref)) continue;
    const amount = into.amountUnit === 'minor' ? decimalToMinor(event.amount, scale) : event.amount;
    if (amount === null) continue;
    const values: Row = {
      [events.payment]: paymentPk,
      [events.ref]: event.ref,
      [events.kind]: event.kind,
      [events.amount]: amount,
      [events.at]: new Date(event.at).toISOString(),
      ...(events.currency === undefined ? {} : { [events.currency]: event.currency }),
      ...(events.source === undefined || event.source === null ? {} : { [events.source]: event.source }),
    };
    const prepared: Row = {};
    for (const [column, value] of Object.entries(values)) {
      const resolved = found.table.columns.get(column);
      if (resolved !== undefined) prepared[column] = normalizeWriteValue(resolved, value);
    }
    const passed: BalancePassed[] = [];
    const left = new Set<string>();
    try {
      await writes.create({
        target: found.target,
        values: prepared,
        // The money moved already: written down whatever the payment, or what it was paid for, has become.
        context: { origin: 'payment', hops: 0, actor, request: null, moneyMoved: { passed, left } },
        announce: async (created, _values, postings) => {
          if (deps.app === undefined) return;
          const pk = Object.fromEntries(found.table.primaryKey.map((column) => [column, created[column]]));
          await afterRecordWrite(deps.app, {
            request: null,
            actor,
            meta: deps.meta,
            connectionId,
            table: found.table,
            action: 'create',
            entity: { connectionId, table: found.table.id, pk, label: pkLabel(found.table, pk) },
            before: null,
            after: created,
            origin: 'payment',
          });
          // What the event handed an add-on's ledger (an earnings line given back), told as every door tells it.
          await tellPostings(deps.app, { connectionId, view: found.target.view, postings, origin: 'payment', request: null, actor });
        },
      });
      written += 1;
      tellLeft(deps.log, attempt.id, left);
      // A limit of the app that counts these rows: what it did not allow is a person's to look at.
      if (event.refund !== undefined && wentPast(passed)) await flagPast(deps.meta, event.refund, Date.now());
    } catch (error) {
      // Written a moment ago by another follower (its unique key): that one stands.
      const again = await db.selectFrom(found.table.id).select(db.dynamic.ref(events.ref)).where(db.dynamic.ref(events.ref), '=', event.ref as never).executeTakeFirst();
      if (again === undefined) {
        deps.log?.warn({ attempt: attempt.id, event: event.kind, err: error }, 'a money event could not be written to the app');
        throw error;
      }
    }
  }
  return written;
}

/**
 * A REFUND OF A PAYMENT TAKEN OUTSIDE (plan 92 LA55): money the business gave
 * back by bank or in cash for a payment recorded by hand. Adminium moves no
 * money: it writes down what the business did, as one dated `refund` event of
 * the app's events table about the payment row (`source: staff`), told to the
 * app's outbox, rules and postings as an online refund's event is (an
 * add-on's ledger gives back its share), and the payment row's `refunded`
 * moves with it.
 *
 * Only a payment no payment service took (`taken-online.ts`), whatever its reference says:
 * an online payment is refunded through its service, by its own path. Never
 * more than is left: the refunds already written of the payment are counted,
 * and the new one's key is the next of them (`outside-refund:<payment>:<n>`),
 * so two refunds asked at once take the same key and one of them is refused
 * by the events table's unique `ref`, then counted afresh.
 */
export const OUTSIDE_REFUND_PREFIX = 'outside-refund:';

export class OutsideRefundRefused extends Error {
  constructor(
    readonly reason: 'NOT_PAYABLE' | 'NO_EVENTS' | 'NO_PAYMENT' | 'ONLINE' | 'AMOUNT' | 'MORE_THAN_LEFT',
    message: string,
    readonly left?: string,
  ) {
    super(message);
  }
}

export async function recordOutsideRefund(
  deps: MoneyEventDeps & { sources: NonNullable<RecordDeps['sources']> },
  input: { ref: Parameters<typeof resolvePayable>[1]; paymentKey: string; amount: string; at: number; actor: { kind: 'user' | 'system'; id: string | null; label: string } },
): Promise<{ ref: string; refunded: string; left: string }> {
  const payable = await resolvePayable(deps.sources, input.ref);
  const connectionId = input.ref.connectionId;
  if (payable === null || connectionId === null || payable.recordInto.kind !== 'table') throw new OutsideRefundRefused('NOT_PAYABLE', "This record's payments are not kept in a table of its app, so a refund cannot be written down here.");
  const into = payable.recordInto;
  const events = into.events;
  if (events === null || events === undefined) throw new OutsideRefundRefused('NO_EVENTS', 'This app keeps no money events, so a refund given outside cannot be written down here.');
  const paymentsTable = await deps.sources.table(connectionId, into.tableName);
  const found = await deps.sources.table(connectionId, events.table);
  if (paymentsTable === null || found === null || paymentsTable.table.primaryKey.length !== 1) throw new OutsideRefundRefused('NOT_PAYABLE', "This record's payments cannot be read.");
  const pkColumn = paymentsTable.table.primaryKey[0]!;
  const key = input.paymentKey.startsWith('row:') ? input.paymentKey.slice('row:'.length) : input.paymentKey;
  const db = paymentsTable.target.db;
  const row = (await db
    .selectFrom(paymentsTable.table.id)
    .selectAll()
    .where(db.dynamic.ref(pkColumn), '=', key as never)
    .where(db.dynamic.ref(into.link), '=', into.linkValue as never)
    .executeTakeFirst()) as Row | undefined;
  if (row === undefined) throw new OutsideRefundRefused('NO_PAYMENT', 'No such payment of this record.');
  // Online is how it was taken (a service's attempt recorded into this row), never what its reference holds: a bank
  // transfer's reference typed at the desk keeps the payment one given outside.
  const reference = into.reference === null ? null : row[into.reference];
  const provider = into.provider === null || into.provider === undefined ? null : row[into.provider];
  if (await takenOnline(deps.meta, { connectionId, table: into.tableName, payable: payable.ref, rowKey: rowKeyOf(paymentsTable.table, row), reference, provider })) {
    throw new OutsideRefundRefused('ONLINE', 'This payment was taken online: refund it through its payment service.');
  }
  const currency = (into.currency === null || into.currency === undefined ? null : (row[into.currency] as string | null)) ?? payable.currency;
  const scale = currencyScale(currency);
  const majorOf = (raw: unknown): string | null => {
    if (raw === null || raw === undefined || raw === '') return null;
    const text = String(raw);
    if (into.amountUnit !== 'minor') return text;
    const minor = Number(text);
    return Number.isFinite(minor) ? (minor / 10 ** scale).toFixed(scale) : null;
  };
  const minorOf = (major: string | null): number | null => {
    const minor = major === null ? null : decimalToMinor(major.trim(), scale);
    return minor === null ? null : Number(minor);
  };
  const paid = majorOf(row[into.amount]);
  const amount = minorOf(input.amount);
  if (paid === null || amount === null || amount <= 0) throw new OutsideRefundRefused('AMOUNT', 'Enter an amount above zero.');
  const paidMinor = minorOf(paid) ?? 0;
  const pk = row[pkColumn];
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const eventsDb = found.target.db;
  const prefix = `${OUTSIDE_REFUND_PREFIX}${String(pk)}:`;
  for (let tries = 0; tries < 3; tries += 1) {
    // The refunds already written of this payment, by their own keys: what is left, and the next key.
    const before = (await eventsDb
      .selectFrom(found.table.id)
      .select([eventsDb.dynamic.ref(events.ref), eventsDb.dynamic.ref(events.amount)] as never)
      .where(eventsDb.dynamic.ref(events.payment), '=', pk as never)
      .execute()) as Row[];
    const mine = before.filter((one) => String(one[events.ref]).startsWith(prefix));
    const done = mine.reduce((sum, one) => sum + (minorOf(majorOf(one[events.amount]) ?? '0') ?? 0), 0);
    const left = paidMinor - done;
    if (amount > left) {
      const leftText = (Math.max(left, 0) / 10 ** scale).toFixed(scale);
      throw new OutsideRefundRefused('MORE_THAN_LEFT', `More than the ${leftText} ${currency} left to refund of this payment.`, leftText);
    }
    const ref = `${prefix}${String(mine.length + 1)}`;
    const values: Row = {
      [events.payment]: pk,
      [events.ref]: ref,
      [events.kind]: 'refund',
      [events.amount]: into.amountUnit === 'minor' ? amount : (amount / 10 ** scale).toFixed(scale),
      [events.at]: new Date(input.at).toISOString(),
      ...(events.currency === undefined ? {} : { [events.currency]: currency }),
      ...(events.source === undefined ? {} : { [events.source]: 'staff' }),
    };
    const prepared: Row = {};
    for (const [column, value] of Object.entries(values)) {
      const resolved = found.table.columns.get(column);
      if (resolved !== undefined) prepared[column] = normalizeWriteValue(resolved, value);
    }
    const refunded = done + amount;
    // The payment row says what was given back of it, as an online refund's does.
    const total =
      into.refunded === null || into.refunded === undefined || !paymentsTable.table.columns.has(into.refunded)
        ? null
        : { [into.refunded]: normalizeWriteValue(paymentsTable.table.columns.get(into.refunded)!, into.amountUnit === 'minor' ? refunded : (refunded / 10 ** scale).toFixed(scale)) };
    const follow = (inside?: () => Promise<void>) =>
      writes.update({
        target: paymentsTable.target,
        pk: { [pkColumn]: pk },
        values: total!,
        context: { origin: 'payment', hops: 0, actor: input.actor, request: null, ...(inside === undefined ? { moneyMoved: { passed: [] } } : {}) },
        ...(inside === undefined ? {} : { inside }),
        announce: async () => undefined,
      });
    // What a person writes down keeps to the app's limits and locks. Asked before the first of the two writes, so neither stands without the other.
    if (total !== null) {
      await follow(() => Promise.reject(new OnlyAsked())).catch((error: unknown) => {
        if (!(error instanceof OnlyAsked)) throw error;
      });
    }
    try {
      await writes.create({
        target: found.target,
        values: prepared,
        context: { origin: 'payment', hops: 0, actor: input.actor, request: null },
        announce: async (created, _values, postings) => {
          const createdPk = Object.fromEntries(found.table.primaryKey.map((column) => [column, created[column]]));
          // Of a rehearsal's payment, the rehearsal's: entered before anybody hears of it, or its mail goes to whoever the row names.
          const lists = await sampleListsNaming(deps.meta, db, connectionId, paymentsTable.table, { [pkColumn]: pk }).catch(() => []);
          if (lists.length > 0) await enterOf(deps, found, createdPk, lists, { kind: 'profile', connectionId, tableName: paymentsTable.table.id, rowKey: rowKeyOf(paymentsTable.table, row) });
          if (deps.app === undefined) return;
          await afterRecordWrite(deps.app, {
            request: null,
            actor: input.actor,
            meta: deps.meta,
            connectionId,
            table: found.table,
            action: 'create',
            entity: { connectionId, table: found.table.id, pk: createdPk, label: pkLabel(found.table, createdPk) },
            before: null,
            after: created,
            origin: 'payment',
          });
          // What the refund handed an add-on's ledger (an earnings line given back), told as every door tells it.
          await tellPostings(deps.app, { connectionId, view: found.target.view, postings, origin: 'payment', request: null, actor: input.actor });
        },
      });
    } catch (error) {
      // Another refund of this payment took that key a moment ago: counted again, and tried once more.
      const taken = await eventsDb.selectFrom(found.table.id).select(eventsDb.dynamic.ref(events.ref)).where(eventsDb.dynamic.ref(events.ref), '=', ref as never).executeTakeFirst();
      if (taken !== undefined) continue;
      throw error;
    }
    if (total !== null) await follow();
    return { ref, refunded: (refunded / 10 ** scale).toFixed(scale), left: ((paidMinor - refunded) / 10 ** scale).toFixed(scale) };
  }
  throw new OutsideRefundRefused('MORE_THAN_LEFT', 'Other refunds of this payment were written at the same moment: look at what is left, and try again.');
}
