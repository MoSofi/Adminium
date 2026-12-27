// SPDX-License-Identifier: MIT
/**
 * The record page's Payment panel: how a payable record stands, and
 * recording a payment by hand.
 *
 *   POST /payments/panel           one record: what is due, what was paid, what waits, what may be done
 *   POST /payments/record-payment  a payment taken by hand (bank transfer, cash, a card on the shop's
 *                                  own terminal, a cheque) written into the record's payments
 *
 * Both name a table's record (`connectionId`, `table`, `recordId`) or an
 * invoice made on the Invoices page (`documentId`), whose payments Adminium
 * keeps. A designer invoice is read by anyone signed in and changed by whoever
 * may change the workspace's documents, as the Invoices page is.
 *
 * ─── WHO SEES WHAT ─────────────────────────────────────────────────────────
 *
 * The panel is for whoever reads the record: a row their own row limits hide
 * answers as one that is not there. Recording a payment and making a pay link
 * are for whoever may change the record (the gate of its state actions); a
 * reader sees the panel with no actions. A table nobody marked payable, and
 * that is not built on the invoice shape, has no panel at all (`data: null`).
 *
 * A reader whose read limit hides the record's money — its total, or the
 * column that says what is due — gets no panel either, and no row state in a
 * list: the panel would tell the figures the record's own page leaves out (a
 * packer who reads an order's lines and address, never what it cost). Nor
 * may they record a payment, whose answer says what is still due.
 *
 * ─── ONE WRITE PATH ────────────────────────────────────────────────────────
 *
 * A payment recorded by hand goes through the record job's own write
 * (`writePaymentRow`, a `payment` write), as the person who recorded it, or is
 * kept by Adminium for a payable whose payments Adminium keeps. The amount
 * may not pass what is due, and no text of it may hold a full card number.
 *
 * The dialog sends a key it made when it opened; a second press with the
 * same key (a retry after a lost answer) records nothing new.
 */
import { addAmounts, compareAmounts, sameAmount, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { createHash } from 'node:crypto';

import { appTablesRepo, isDuplicateKeyError, keptPaymentsRepo, payableKeyOf, payableProfilesRepo, paymentAttemptsRepo, refundsRepo, sumAmounts, type KeptPayment, type MetaDb, type PayableRef, type PaymentAttempt } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { isUniqueViolation } from '../../crud/decided-columns.js';
import type { ResolvedColumn } from '../../crud/identifiers.js';
import { readDay, readInstant } from '../../crud/moments.js';
import { venueClock, wallTimeToInstant } from '../../crud/venue-time.js';
import type { Row } from '../../crud/mask.js';
import { fetchVisible } from '../../crud/row-limit.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import type { RecordWriteService } from '../../crud/write-service.js';
import { ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { holdsCardNumber } from '../../payments/card-number.js';
import { payReachable } from '../../payments/links.js';
import { exactAmount, fromMinorUnits, pkOfRowKey, resolvePayable, rowKeyOf, type PayableSources, type ResolvedPayable } from '../../payments/payables.js';
import { mayRecordOn, type PaymentRecorder } from '../../payments/record-right.js';
import { recordedByOf, setPaidStatus, writePaymentRow, type PaymentActor } from '../../payments/record.js';
import { refundableOf, refundRefusalOf } from '../../payments/refunds.js';
import { OutsideRefundRefused, recordOutsideRefund } from '../../payments/money-events.js';
import { HAND_WAYS } from '@adminium/manifest';
import { handWaysNow, handWaysState, receiptOf, requireHandWay } from '../../payments/hand-ways.js';
import { isTestPayable } from '../../payments/test-payables.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { createPublicViews } from '../../public-api/runtime.js';
import type { PermissionSet } from '../../rbac/resolver.js';
import { labelHidden, moneyHidden } from '../../payments/money-hidden.js';
import { refundNamesOf, refundView, refundViewOf, toldRefundViewOf } from './refunds.js';
import { HAND_REFERENCE_PREFIX } from '../../crud/write-service.js';
import { mayRefundPayment } from '../../payments/app-refund-queue.js';
import { tagRoutes } from '../../security/route-audience.js';
import { VisitorMap } from '../../demo/per-visitor.js';

export interface PaymentPanelDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  sources: PayableSources;
  networkFeatures: boolean;
  desktop: boolean;
  trustProxy: boolean;
  /** The write service the record job uses (its stores and hooks). */
  writes?: RecordWriteService;
}


const recordQuery = z.object({
  connectionId: z.string().min(1).max(64),
  table: z.string().min(1).max(255),
  recordId: z.string().min(1).max(512),
});
/** An invoice made on the Invoices page. */
const documentQuery = z.object({ documentId: z.string().min(1).max(64) });
const panelBody = z.union([recordQuery, documentQuery]);

const paymentFields = {
  amount: z.string().trim().min(1).max(32),
  way: z.enum(HAND_WAYS),
  /** The day it was paid, `YYYY-MM-DD`. */
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().trim().max(500).nullable(),
  approvalCode: z.string().trim().max(32).nullable(),
  last4: z.string().trim().max(32).nullable(),
  /** The number on the till receipt, which `till-receipt` needs and no other way takes. */
  receipt: z.string().trim().max(64).nullable().optional(),
  /** Made by the dialog when it opened; the same key twice records once. */
  // `hand_<key>` is written to a 64-character reference column: 59 at most.
  key: z.string().regex(/^[A-Za-z0-9_-]{16,59}$/),
};
const recordBody = z.union([recordQuery.extend(paymentFields), documentQuery.extend(paymentFields)]);
/** A refund the business gave outside, of a payment recorded by hand: which payment (`row:<key>`), how much, and the day. */
const refundBody = recordQuery.extend({
  payment: z.string().min(1).max(200),
  amount: z.string().trim().min(1).max(32),
  /** The day it was given back, `YYYY-MM-DD`. */
  refundedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** How it was given back. Asked for where the business says which ways it records (`payments/hand-ways.ts`). */
  way: z.enum(HAND_WAYS).optional(),
  /** The number on the till receipt, for `till-receipt`. */
  receipt: z.string().trim().max(64).nullable().optional(),
});
const refundReply = z.object({ data: z.object({ ref: z.string(), refunded: z.string(), left: z.string() }) });

const refusalView = z.object({ code: z.string(), message: z.string() });
const paymentView = z.object({
  id: z.string(),
  number: z.string().nullable(),
  amount: z.string(),
  currency: z.string(),
  /** What was refunded of it so far. */
  refunded: z.string(),
  way: z.string(),
  /** The provider's or the person's label for the way ("Visa ••4242", "SEPA Direct Debit"). */
  wayLabel: z.string().nullable(),
  /** The service that took it, online; null when it was recorded by hand. */
  provider: z.string().nullable(),
  test: z.boolean(),
  paidOn: z.string(),
  recordedBy: z.string().nullable(),
  cardLast4: z.string().nullable(),
  /** The online payment behind it (what a refund is asked against); null when recorded by hand. */
  attemptId: z.string().nullable(),
  /** What may still be refunded online, and why not when nothing may. */
  refundable: z.string(),
  refundRefusal: refusalView.nullable(),
  /** Its refunds, oldest first: asked here or made in the provider's dashboard. */
  refunds: z.array(refundView),
  /**
   * A dispute the provider told of. `outcome`: how a closed one ended, when
   * the provider said (`lost`: the money went back to the customer, and a
   * refund of `source: 'dispute'` stands for it). Its deadline is read in the
   * provider's dashboard.
   */
  dispute: z.object({ state: z.enum(['open', 'closed']), at: z.number(), closedAt: z.number().nullable(), outcome: z.enum(['won', 'lost']).nullable() }).nullable(),
});
const waitingView = z.object({ id: z.string(), provider: z.string(), wayLabel: z.string().nullable(), startedAt: z.number(), test: z.boolean() });
const panelView = z.object({
  /** A designer invoice names no connection or table. */
  payable: z.object({ kind: z.enum(['shape', 'profile', 'document']), connectionId: z.string().nullable(), tableName: z.string().nullable(), rowKey: z.string() }),
  label: z.string(),
  currency: z.string(),
  total: z.string(),
  due: z.string(),
  /** Paid so far, net of refunds; never more than the total. */
  paid: z.string(),
  refusal: refusalView.nullable(),
  /** Customers can open pay links here (and why not, when they cannot). */
  links: z.object({ on: z.boolean(), reason: z.string().nullable() }),
  /** May make and revoke pay links and record payments: the record's update grant. */
  mayChange: z.boolean(),
  /** A payment can be recorded by hand now. */
  mayRecord: z.boolean(),
  /** The ways it may be recorded by hand (`payments/hand-ways.ts`). */
  handWays: z.array(z.enum(HAND_WAYS)),
  /** May refund online payments: a signed-in person holding the refund permission. */
  mayRefund: z.boolean(),
  waiting: z.array(waitingView),
  payments: z.array(paymentView),
});
const panelReply = z.object({ data: panelView.nullable() });

/** Many records of one table, for an app's list ("Paid", "Part paid", "Refund owed" beside each row). */
const rowsBody = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(255), recordIds: z.array(z.string().min(1).max(512)).min(1).max(50) }).strict();
/** One record's payment state, in a word, with what a list shows beside it. */
const rowStateView = z.object({
  recordId: z.string(),
  /** `none`: nothing is due and nothing was paid; `unpaid`, `part` (paid in part), `paid`; `waiting` (a payment on its way). */
  state: z.enum(['none', 'unpaid', 'part', 'paid', 'waiting']),
  currency: z.string(),
  due: z.string(),
  paid: z.string(),
  /** What may still be refunded online, over its payments. */
  refundable: z.string(),
  /** A payment of it is owed a refund (a cancel nobody who may refund made), or disputed. */
  refundOwed: z.boolean(),
  disputed: z.boolean(),
});
const rowsReply = z.object({ data: z.array(rowStateView) });
const recordReply = z.object({ data: z.object({ key: z.string(), already: z.boolean(), due: z.string() }) });

type PanelView = z.infer<typeof panelView>;
type PaymentView = z.infer<typeof paymentView>;

/**
 * How long a key is remembered in this process, for a table whose payments
 * carry no unique reference (an `@1` invoice table). A payment kept by
 * Adminium carries its key in a unique column, so a retry there is caught by
 * the database in every process and for good.
 */
const KEY_MEMORY_MS = 15 * 60_000;

function personOf(request: FastifyRequest): { id: string; label: string } {
  if (request.apiKeyPrincipal != null) {
    throw new ForbiddenError('A payment is recorded by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
  }
  const user = (request as unknown as { user?: { id?: string; name?: string | null; email?: string | null } }).user;
  if (user?.id === undefined) throw new UnauthorizedError();
  return { id: user.id, label: user.name?.trim() || user.email || 'someone' };
}

/** The caller, as `recordBy` judges them. */
function recorderOf(request: FastifyRequest): PaymentRecorder {
  const user = (request as unknown as { user?: { id?: string } }).user;
  return { kind: 'user', id: user?.id ?? null, can: (permission) => request.can(permission) };
}

function positive(amount: string): boolean {
  return compareAmounts(amount, '0') === 1;
}

function textOf(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  return text === '' ? null : text;
}

/**
 * The day a payment was paid (`YYYY-MM-DD`) on the shop's own calendar, as
 * the payment's write gives a date column (`localDate` in `payments/record.ts`).
 * A date column, or a plain day anywhere, is that day. A moment is read as the
 * instant it names (a zone-less one, SQLite's, is this server's wall clock, as
 * the write path stored it) and told on the shop's clock, so neither the
 * server's zone nor the engine moves the day.
 */
function paidDayOf(column: Pick<ResolvedColumn, 'logicalType'> | undefined, value: unknown, zone: string): string | null {
  if (column?.logicalType === 'date') return readDay(value);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const instant = readInstant(value);
  return instant === null ? null : venueClock(instant, zone).day;
}

/** The online fields of a payment: none for one recorded by hand. */
const BY_HAND = { attemptId: null, refundable: '0', refundRefusal: null, refunds: [], dispute: null } as const;

function keptView(row: KeptPayment): Omit<PaymentView, keyof typeof BY_HAND> & { attemptId: string | null } {
  return {
    id: `kept:${row.id}`,
    number: row.number,
    amount: row.amount,
    currency: row.currency,
    refunded: row.refundedAmount,
    way: row.method,
    wayLabel: row.methodNote,
    provider: row.provider,
    test: row.mode === 'test',
    paidOn: new Date(row.paidOn).toISOString().slice(0, 10),
    recordedBy: row.recordedByUser !== null ? row.recordedBy : row.provider === null ? row.recordedBy : recordedByOf(row.provider),
    cardLast4: row.cardLast4,
    attemptId: row.attemptId,
  };
}

export function paymentPanelRoutes(deps: PaymentPanelDeps): FastifyPluginAsyncZod {
  const { meta, sources } = deps;
  const views = createPublicViews(meta);
  const recentKeys = new VisitorMap<string, { at: number; due: string }>();

  /**
   * The record as this person reaches it: refuses a table they may not read,
   * and answers a row their row limits hide as one that is not there.
   */
  async function reach(request: FastifyRequest, input: z.infer<typeof recordQuery>, action: 'read' | 'update') {
    const found = await sources.table(input.connectionId, input.table);
    if (found === null) throw new NotFoundError('No such table.');
    const table = found.table;
    if (!(await request.can(`table:${input.connectionId}:${table.id}:read`))) throw new ForbiddenError('You may not read this record.', 'TABLE_FORBIDDEN');
    if (action === 'update' && !(await request.can(`table:${input.connectionId}:${table.id}:update`))) {
      throw new ForbiddenError('You may not record a payment on this record.', 'TABLE_FORBIDDEN');
    }
    const pk = table.primaryKey.length === 1 ? pkOfRowKey(table, input.recordId) : null;
    if (pk === null) throw new NotFoundError('No such record.');
    // When the row limits cannot be worked out, nothing is shown: never a row read past them.
    const set = (request as unknown as { rbacResolution?: PermissionSet }).rbacResolution;
    const view = await views.viewFor(input.connectionId);
    if (set === undefined || view === null || !view.model.tables.some((one) => one.id === table.id)) {
      throw new ForbiddenError('You may not read this record.', 'TABLE_FORBIDDEN');
    }
    const context = await rowLimitContextOf(meta, set, input.connectionId, view.model);
    const row =
      context === null
        ? await found.target.db.selectFrom(table.id).selectAll().where((eb) => eb.and(Object.entries(pk).map(([column, value]) => eb(found.target.db.dynamic.ref(column), '=', value)))).executeTakeFirst()
        : await fetchVisible(context, found.target.db, table, pk, action);
    if (row === undefined) throw new NotFoundError('No such record.');
    // The row's own spelling of its key ("7", not "007"; "INV-1", not "inv-1" on a case-blind database),
    // so the payable is counted under the one key links and kept payments use.
    return { found, rowKey: rowKeyOf(table, row as Row) };
  }

  /** Whether any table of the connection can be paid: one built on the invoice shape, or one marked payable. */
  async function anyPayableOn(connectionId: string): Promise<boolean> {
    if ((await payableProfilesRepo(meta).list(connectionId)).some((profile) => profile.enabled)) return true;
    return (await appTablesRepo(meta).forConnection(connectionId)).some((record) => /^invoices\/invoice@\d+#document$/.test(record.builtOn ?? ''));
  }

  /** Which kind of payable the table is, or null when it is none. */
  async function kindOf(connectionId: string, tableId: string): Promise<'shape' | 'profile' | null> {
    if ((await sources.shapeOf(connectionId, tableId)) !== null) return 'shape';
    const profile = await sources.profile(connectionId, tableId);
    return profile !== null && profile.enabled && profile.mapping !== null ? 'profile' : null;
  }

  /**
   * Pay links work when customers can reach the pay address: the same answer
   * Setup's reachability card gives. Off, the reason is that card's state
   * (`not-set`: this server has no public address, and none was chosen).
   */
  async function linksOn(request: FastifyRequest): Promise<{ on: boolean; reason: string | null }> {
    const forwarded = request.headers['x-forwarded-for'] !== undefined || request.headers['x-forwarded-proto'] !== undefined || request.headers['forwarded'] !== undefined;
    const answer = await payReachable(meta, { networkFeatures: deps.networkFeatures, desktop: deps.desktop, trustProxy: deps.trustProxy, forwarded });
    return answer.state === 'reachable' ? { on: true, reason: null } : { on: false, reason: answer.state };
  }

  /** The payments in the record's own payments table (live, online and by hand). */
  async function tablePayments(request: FastifyRequest, payable: ResolvedPayable): Promise<(Omit<PaymentView, keyof typeof BY_HAND> & { attemptId: string | null })[]> {
    const into = payable.recordInto;
    if (into.kind !== 'table' || payable.ref.connectionId === null) return [];
    const found = await sources.table(payable.ref.connectionId, into.tableName);
    if (found === null) return [];
    // The payments table's rows are shown only to someone who may read that table too.
    if (!(await request.can(`table:${payable.ref.connectionId}:${found.table.id}:read`))) return [];
    const has = (column: string | null): column is string => column !== null && found.table.columns.has(column);
    const rows = (await found.target.db
      .selectFrom(found.table.id)
      .selectAll()
      .where((eb) => eb(eb.ref(into.link as never), '=', into.linkValue as never))
      .limit(200)
      .execute()) as Row[];
    const scale = currencyScale(payable.currency);
    const zone = found.target.timezone ?? 'UTC';
    const out: (Omit<PaymentView, keyof typeof BY_HAND> & { attemptId: string | null })[] = [];
    for (const row of rows) {
      if (into.shapeColumns && (row['voided'] === true || row['voided'] === 1 || row['voided'] === '1')) continue;
      const raw = row[into.amount];
      const amount = into.amountUnit === 'minor' ? fromMinorUnits(raw, scale) : exactAmount(raw, scale);
      if (amount === null) continue;
      const rawRefunded = has(into.refunded) ? (row[into.refunded] ?? 0) : 0;
      const refunded = (into.amountUnit === 'minor' ? fromMinorUnits(rawRefunded, scale) : exactAmount(rawRefunded, scale)) ?? '0';
      // A shape's own columns, or the ones an app's payable maps (`provider`, `paidAt`, `last4`, `currency`).
      const mapped = (column: string | null | undefined): string | null => (has(column ?? null) ? textOf(row[column!]) : null);
      const provider = into.shapeColumns ? textOf(row['provider']) : mapped(into.provider);
      out.push({
        id: `row:${String(row[found.table.primaryKey[0] ?? 'id'])}`,
        number: into.shapeColumns ? textOf(row['number']) : null,
        amount,
        currency: (into.shapeColumns ? textOf(row['currency']) : mapped(into.currency)) ?? payable.currency,
        refunded,
        way: into.method === null ? 'other' : (textOf(row[into.method.column]) ?? 'other'),
        wayLabel: into.note === null ? null : textOf(row[into.note]),
        provider,
        test: false,
        paidOn: (into.date === null ? null : paidDayOf(found.table.columns.get(into.date), row[into.date], zone)) ?? (has(into.paidAt ?? null) ? paidDayOf(found.table.columns.get(into.paidAt!), row[into.paidAt!], zone) : null) ?? '',
        recordedBy: into.shapeColumns ? textOf(row['recorded_by']) : null,
        cardLast4: into.shapeColumns ? textOf(row['card_last4']) : mapped(into.last4),
        attemptId: into.reference === null ? null : textOf(row[into.reference]),
      });
    }
    return out.sort((a, b) => (a.paidOn < b.paidOn ? -1 : a.paidOn > b.paidOn ? 1 : 0));
  }

  /** Each online payment with what may still be refunded, its refunds and any dispute. */
  async function withRefunds(attempts: PaymentAttempt[], rows: (Omit<PaymentView, keyof typeof BY_HAND> & { attemptId: string | null })[], told: boolean): Promise<PaymentView[]> {
    const byId = new Map(attempts.map((attempt) => [attempt.id, attempt]));
    const names = refundNamesOf(meta);
    const out: PaymentView[] = [];
    for (const row of rows) {
      // A reference that is not one of this record's attempts was written by someone else: shown as by hand.
      const attempt = row.attemptId === null ? undefined : byId.get(row.attemptId);
      if (attempt === undefined) {
        out.push({ ...row, ...BY_HAND, refunds: [] });
        continue;
      }
      out.push({
        ...row,
        attemptId: attempt.id,
        refundable: refundableOf(attempt),
        refundRefusal: refundRefusalOf(attempt),
        // Who asked for each and why: only for someone who may see payments, or refund these.
        refunds: await Promise.all((await refundsRepo(meta).forAttempt(attempt.id)).map((refund) => (told ? toldRefundViewOf(refund, names) : refundViewOf(refund)))),
        dispute: attempt.dispute,
      });
    }
    return out;
  }

  /** A designer invoice's own ref, or null for a test payable's id (which has no panel). */
  function documentOf(documentId: string): PayableRef | null {
    const ref: PayableRef = { kind: 'document', connectionId: null, tableName: null, rowKey: documentId };
    return isTestPayable(ref) ? null : ref;
  }

  function requireSession(request: FastifyRequest): void {
    const user = (request as unknown as { user?: { id?: string } }).user;
    if (user?.id === undefined && request.apiKeyPrincipal == null) throw new UnauthorizedError();
  }

  /** The panel of a designer invoice: its payments are the ones Adminium keeps. */
  async function documentPanelOf(request: FastifyRequest, documentId: string): Promise<PanelView | null> {
    requireSession(request);
    const ref = documentOf(documentId);
    if (ref === null) return null;
    const payable = await resolvePayable(sources, ref);
    if (payable === null) return null;
    const mayChange = await request.can(PERMISSIONS.settingsManage);
    return viewOf(request, ref, payable, mayChange, []);
  }

  /** The panel as the person sees it, from a resolved payable and the payments in its own table. */
  async function viewOf(
    request: FastifyRequest,
    ref: PayableRef,
    payable: ResolvedPayable,
    mayChange: boolean,
    tableRows: (Omit<PaymentView, keyof typeof BY_HAND> & { attemptId: string | null })[],
  ): Promise<PanelView> {
    const scale = payable.currency === '' ? 2 : currencyScale(payable.currency);
    const paid = subtractAmounts(payable.total, payable.due, scale) ?? '0';
    const attempts = await paymentAttemptsRepo(meta).forPayable(ref);
    const kept = (await keptPaymentsRepo(meta).forPayable(ref)).filter((row) => !row.voided);
    const mayRefund = await mayRefundPayment(meta, request, ref);
    const payments = await withRefunds(attempts, [...tableRows, ...kept.map(keptView)], mayRefund || (await request.can(PERMISSIONS.paymentsView)));
    // Paid by hand whatever state the record is in: only online payments wait for the app's own moment (`NOT_NOW`).
    const handOk = payable.refusal === null || payable.refusal.code === 'NEEDS_UPDATE' || payable.refusal.code === 'NOT_NOW';
    return {
      payable: { kind: ref.kind as PanelView['payable']['kind'], connectionId: ref.connectionId, tableName: ref.tableName, rowKey: ref.rowKey },
      label: payable.label,
      currency: payable.currency,
      total: payable.total,
      due: payable.due,
      paid: compareAmounts(paid, '0') === -1 ? '0' : paid,
      refusal: payable.refusal,
      links: await linksOn(request),
      mayChange,
      mayRecord: mayChange && handOk && payable.currency !== '' && positive(payable.due) && (await mayRecordOn(meta, ref, recorderOf(request))),
      handWays: await handWaysNow(meta),
      mayRefund,
      waiting: attempts
        .filter((attempt) => attempt.state === 'processing')
        .map((attempt) => ({ id: attempt.id, provider: attempt.provider, wayLabel: (attempt.paidWith as { label?: string } | null)?.label ?? null, startedAt: attempt.createdAt, test: attempt.mode === 'test' })),
      payments,
    };
  }

  async function panelOf(request: FastifyRequest, input: z.infer<typeof panelBody>): Promise<PanelView | null> {
    if ('documentId' in input) return documentPanelOf(request, input.documentId);
    // Most record pages are of tables that take no payments: answered from meta alone, before the
    // source is opened. The name as the page sent it first; a connection with no payable table at all
    // needs nothing more.
    if ((await kindOf(input.connectionId, input.table)) === null && !(await anyPayableOn(input.connectionId))) return null;
    let table: Awaited<ReturnType<PayableSources['table']>>;
    try {
      table = await sources.table(input.connectionId, input.table);
    } catch {
      // The schema is being read again: no panel this time, never an error on the record page.
      return null;
    }
    if (table === null || (await kindOf(input.connectionId, table.table.id)) === null) return null;
    const { found, rowKey } = await reach(request, input, 'read');
    const kind = await kindOf(input.connectionId, found.table.id);
    if (kind === null) return null;
    // Money the person's read of the record leaves out is not told here either: no panel, as for a table that takes no payments.
    if (await moneyHidden(request, sources, input.connectionId, found.table)) return null;
    const ref: PayableRef = { kind, connectionId: input.connectionId, tableName: found.table.id, rowKey };
    const payable = await resolvePayable(sources, ref);
    if (payable === null) return null;
    const mayChange = await request.can(`table:${input.connectionId}:${found.table.id}:update`);
    // A label read from a column the person does not read (a customer's name): the record's key instead.
    const named = (await labelHidden(request, sources, input.connectionId, found.table)) ? { ...payable, label: rowKey } : payable;
    return viewOf(request, ref, named, mayChange, await tablePayments(request, named));
  }

  /** A key's claim: a counters row in a day-long window that only one insert can make. */
  function claimOf(memoryKey: string, now: number): { bucket: string; windowStart: number } {
    return { bucket: `hand-key:${createHash('sha256').update(memoryKey).digest('hex')}`, windowStart: Math.floor(now / 86_400_000) * 86_400_000 };
  }

  async function claimed(claim: { bucket: string; windowStart: number }): Promise<boolean> {
    const row = await meta.db.selectFrom('adminium_payment_counters').select('hits').where('bucket', '=', claim.bucket).where('windowStart', '=', claim.windowStart).executeTakeFirst();
    return row !== undefined;
  }

  async function takeClaim(claim: { bucket: string; windowStart: number }): Promise<boolean> {
    try {
      await meta.db.insertInto('adminium_payment_counters').values({ ...claim, hits: 1 }).execute();
      return true;
    } catch (error) {
      if (isDuplicateKeyError(error)) return false;
      throw error;
    }
  }

  async function dropClaim(claim: { bucket: string; windowStart: number }): Promise<void> {
    await meta.db.deleteFrom('adminium_payment_counters').where('bucket', '=', claim.bucket).where('windowStart', '=', claim.windowStart).execute();
  }

  /** Whether the payments table already holds a row with this reference. */
  async function referenceWritten(connectionId: string, tableName: string, column: string | null, value: string): Promise<boolean> {
    if (column === null) return false;
    const found = await sources.table(connectionId, tableName);
    if (found === null || !found.table.columns.has(column)) return false;
    const row = await found.target.db.selectFrom(found.table.id).selectAll().where(found.target.db.dynamic.ref(column), '=', value).limit(1).executeTakeFirst();
    return row !== undefined;
  }

  function forget(now: number): void {
    for (const [key, entry] of recentKeys) if (now - entry.at > KEY_MEMORY_MS) recentKeys.delete(key);
  }

  /**
   * A payment Adminium keeps, checked again once it is in: two people recording
   * at once each saw the whole balance, and an invoice's currency may have been
   * changed while this was on its way. The later of two payments that together
   * pay more than is due, or one in a currency the record no longer has, is
   * taken back (voided) and refused, so a kept record is never overpaid.
   */
  async function holdKeptPayment(ref: PayableRef, payable: ResolvedPayable, kept: KeptPayment, at: number): Promise<void> {
    const repo = keptPaymentsRepo(meta);
    const now = await resolvePayable(sources, ref);
    if (now === null || now.currency !== payable.currency) {
      await repo.void(kept.id, 'currency-changed', at);
      throw new ValidationFailedError("This record's currency changed while the payment was being recorded. Nothing was recorded.", { reason: 'CURRENCY_CHANGED' });
    }
    const scale = currencyScale(payable.currency);
    const standing = (await repo.forPayable(ref))
      .filter((row) => !row.voided && row.mode === 'live' && row.currency === payable.currency)
      .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    let sum = '0';
    for (const row of standing) {
      sum = addAmounts(sum, subtractAmounts(row.amount, row.refundedAmount, scale) ?? '0', scale) ?? sum;
      if (compareAmounts(sum, now.total) === 1) {
        // The first payment that takes the sum past the total, and every one after it, is over.
        if (standing.indexOf(row) <= standing.findIndex((one) => one.id === kept.id)) {
          await repo.void(kept.id, 'over-balance', at);
          throw new ValidationFailedError(`More than the ${payable.due} ${payable.currency} that is due.`, { field: 'amount', reason: 'BALANCE_EXCEEDED', due: payable.due });
        }
        return;
      }
    }
  }

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    app.post(
      '/payments/panel',
      { config: { audit: auditExempt('reading how a record stands changes nothing') }, schema: { body: panelBody, response: { 200: panelReply } } },
      async (request) => ({ data: await panelOf(request, request.body) }),
    );

    /*
     * THE LIST READ: each record's payment state, for an app's list. Each
     * record is read as the panel reads it, through the person's own grants and
     * row limits: a record they may not read is left out, never said.
     */
    app.post(
      '/payments/panel/rows',
      { config: { audit: auditExempt('reading how records stand changes nothing') }, schema: { body: rowsBody, response: { 200: rowsReply } } },
      async (request) => {
        const out: z.infer<typeof rowStateView>[] = [];
        for (const recordId of [...new Set(request.body.recordIds)]) {
          let panel: PanelView | null;
          try {
            panel = await panelOf(request, { connectionId: request.body.connectionId, table: request.body.table, recordId });
          } catch (error) {
            if (error instanceof ForbiddenError || error instanceof NotFoundError) continue;
            throw error;
          }
          if (panel === null) continue;
          const scale = panel.currency === '' ? 2 : currencyScale(panel.currency);
          const refundable = sumAmounts(panel.payments.map((payment) => payment.refundable));
          const attempts = await paymentAttemptsRepo(meta).forPayable(panel.payable as PayableRef);
          const paidSome = compareAmounts(panel.paid, '0') === 1;
          const dueSome = compareAmounts(panel.due, '0') === 1;
          out.push({
            recordId,
            state: panel.waiting.length > 0 ? 'waiting' : paidSome && dueSome ? 'part' : paidSome ? 'paid' : dueSome ? 'unpaid' : 'none',
            currency: panel.currency,
            due: panel.due,
            paid: panel.paid,
            refundable: exactAmount(refundable, scale) ?? refundable,
            refundOwed: attempts.some((attempt) => attempt.problem?.code === 'REFUND_OWED' && attempt.check === null),
            disputed: panel.payments.some((payment) => payment.dispute?.state === 'open'),
          });
        }
        return { data: out };
      },
    );

    app.post(
      '/payments/record-payment',
      { config: { audit: audited('rbac') }, schema: { body: recordBody, response: { 200: recordReply } } },
      async (request) => {
        const person = personOf(request);
        const body = request.body;
        let ref: PayableRef;
        if ('documentId' in body) {
          if (!(await request.can(PERMISSIONS.settingsManage))) throw new ForbiddenError('You may not record a payment on this invoice.');
          const document = documentOf(body.documentId);
          if (document === null) throw new NotFoundError('No such invoice.');
          ref = document;
        } else {
          const { found, rowKey } = await reach(request, body, 'update');
          const kind = await kindOf(body.connectionId, found.table.id);
          if (kind === null) throw new NotFoundError('This record takes no payments.');
          // Its answer says what is still due: not for someone whose read of the record leaves its money out.
          if (await moneyHidden(request, sources, body.connectionId, found.table)) throw new ForbiddenError('You may not record a payment on this record.', 'TABLE_FORBIDDEN');
          ref = { kind, connectionId: body.connectionId, tableName: found.table.id, rowKey };
          if (!(await mayRecordOn(meta, ref, recorderOf(request)))) throw new ForbiddenError('Only some roles may record a payment here.', 'PAYMENT_RECORD_NOT_ALLOWED');
        }
        const payable = await resolvePayable(sources, ref);
        if (payable === null) throw new NotFoundError('No such record.');

        const now = app.rbac.now();
        forget(now);
        // A key belongs to one person and one record: the same key elsewhere is a different payment.
        const memoryKey = `${person.id}:${payableKeyOf(ref)}:${body.key}`;
        const remembered = recentKeys.get(memoryKey);
        if (remembered !== undefined) return { data: { key: body.key, already: true, due: remembered.due } };
        // Claimed already, by this process or another: the same payment, answered as it stands now.
        const claim = claimOf(memoryKey, now);
        if (await claimed(claim)) return { data: { key: body.key, already: true, due: sameAmount(payable.due, '0') ? '0' : payable.due } };

        if (payable.refusal !== null && payable.refusal.code !== 'NEEDS_UPDATE' && payable.refusal.code !== 'NOT_NOW') {
          throw new ValidationFailedError(payable.refusal.message, { reason: payable.refusal.code });
        }
        const scale = currencyScale(payable.currency);
        const amount = exactAmount(body.amount, scale);
        if (amount === null || !positive(amount)) throw new ValidationFailedError('Enter an amount above zero.', { field: 'amount', reason: 'AMOUNT' });
        if (compareAmounts(amount, payable.due) === 1) {
          throw new ValidationFailedError(`More than the ${payable.due} ${payable.currency} that is due.`, { field: 'amount', reason: 'BALANCE_EXCEEDED', due: payable.due });
        }
        await requireHandWay(meta, body.way);
        const receipt = receiptOf(body.way, body.receipt, 'receipt');
        const terminal = body.way === 'card';
        if (terminal) {
          if (body.approvalCode === null || !/^[A-Za-z0-9]{1,12}$/.test(body.approvalCode)) {
            throw new ValidationFailedError('Use letters and digits only, up to 12.', { field: 'approvalCode', reason: 'APPROVAL_CODE' });
          }
          if (body.last4 === null || !/^\d{4}$/.test(body.last4)) throw new ValidationFailedError('Enter the last four digits only.', { field: 'last4', reason: 'LAST_FOUR' });
        } else if ((body.approvalCode ?? '') !== '' || (body.last4 ?? '') !== '') {
          throw new ValidationFailedError('An approval code and the last four digits belong to a card payment only.', { field: 'way', reason: 'NOT_A_CARD' });
        }
        for (const [field, text] of [['note', body.note], ['approvalCode', body.approvalCode]] as const) {
          if (holdsCardNumber(text)) throw new ValidationFailedError('This looks like a full card number. Never write card numbers here.', { field, reason: 'CARD_NUMBER' });
        }
        const paidAt = Date.parse(`${body.paidOn}T12:00:00Z`);
        if (Number.isNaN(paidAt) || paidAt > now + 36 * 3600_000) throw new ValidationFailedError('The day it was paid cannot be in the future.', { field: 'paidOn', reason: 'DATE' });

        const actor: PaymentActor = { kind: 'user', id: person.id, label: person.label };
        const note = body.note === null || body.note === '' ? null : body.note;
        const recordDeps = { meta, sources, app: app as unknown as FastifyInstance, ...(deps.writes === undefined ? {} : { writes: deps.writes }) };
        let already = false;
        // One insert only one request can win, in every process: the key's claim, made before the write.
        if (!(await takeClaim(claim))) return { data: { key: body.key, already: true, due: sameAmount(payable.due, '0') ? '0' : payable.due } };
        try {
          if (payable.recordInto.kind === 'table') {
            const into = payable.recordInto;
            const referenced = into.receipt == null ? receipt : null;
            // The day typed is the shop's: noon on the shop's clock, so its date column and its moment both
            // say that day. Noon UTC is the next day already at UTC+12 and beyond (Fiji, New Zealand, Kiribati).
            const zone = (ref.connectionId === null ? null : await sources.table(ref.connectionId, into.tableName))?.target.timezone ?? 'UTC';
            const shopNoon = wallTimeToInstant(`${body.paidOn} 12:00`, zone)?.getTime() ?? paidAt;
            try {
              const written = await writePaymentRow(recordDeps, payable, {
                ref,
                amount,
                currency: payable.currency,
                method: body.way,
                manual: true,
                note,
                // The till's own number, in the app's column for it; without one it is the reference, and one receipt is one payment.
                reference: referenced ?? `${HAND_REFERENCE_PREFIX}${body.key}`,
                receipt,
                paidAt: shopNoon,
                provider: null,
                approvalCode: terminal ? body.approvalCode : null,
                cardLast4: terminal ? body.last4 : null,
                actor,
                request,
              });
              if (written === 'refused') throw new ValidationFailedError("The payment cannot be written into this record's payments.", { reason: 'NOT_PAYABLE' });
            } catch (error) {
              // The same key already wrote its row (a retry after a lost answer) — and only then: another
              // unique column colliding is a refusal, never "already on file".
              if (!isUniqueViolation(error)) throw error;
              if (referenced !== null && (await referenceWritten(ref.connectionId!, into.tableName, into.reference, referenced))) throw new ValidationFailedError('This receipt number is on another payment already.', { field: 'receipt', reason: 'RECEIPT_USED' });
              if (referenced !== null || !(await referenceWritten(ref.connectionId!, into.tableName, into.reference, `hand_${body.key}`))) throw error;
              already = true;
            }
          } else {
            const kept = await keptPaymentsRepo(meta).insert(
              {
                payable: ref,
                // Unique across every record, so scoped to this person and record: a hash of the three.
              requestKey: createHash('sha256').update(memoryKey).digest('hex'),
                number: null,
                amount,
                currency: payable.currency,
                method: body.way,
                methodNote: receipt,
                provider: null,
                mode: 'live',
                attemptId: null,
                approvalCode: terminal ? body.approvalCode : null,
                cardLast4: terminal ? body.last4 : null,
                note,
                paidOn: paidAt,
                recordedBy: person.label,
                recordedByUser: person.id,
              },
              now,
            );
            // The same key already kept its payment: a retry after a lost answer, here or in another process.
            if (kept === null) already = true;
            else await holdKeptPayment(ref, payable, kept, now);
          }
        } catch (error) {
          // Nothing was written: the key may be tried again.
          await dropClaim(claim);
          throw error;
        }
        if (!already) await setPaidStatus(recordDeps, ref, payable, actor, request);
        const after = await resolvePayable(sources, ref);
        const due = after?.due ?? payable.due;
        recentKeys.set(memoryKey, { at: now, due });
        if (!already) {
          await app.rbac.audit(request, {
            category: 'payments',
            action: 'payments.payment.recorded',
            connectionId: ref.connectionId,
            changes: { after: { kind: ref.kind, connectionId: ref.connectionId, tableName: ref.tableName, rowKey: ref.rowKey, amount, currency: payable.currency, way: body.way, ...(receipt === null ? {} : { receipt }), paidOn: body.paidOn } },
          });
        }
        return { data: { key: body.key, already, due: sameAmount(due, '0') ? '0' : due } };
      },
    );

    /*
     * A REFUND GIVEN OUTSIDE (plan 92 LA55): the business paid back a payment
     * recorded by hand, by bank or in cash. Written down as a dated money
     * event, heard by the app's outbox, rules and an add-on's ledger as an
     * online refund's is (`payments/money-events.ts`). Adminium moves no money.
     */
    app.post(
      '/payments/record-refund',
      { config: { audit: audited('rbac') }, schema: { body: refundBody, response: { 200: refundReply } } },
      async (request) => {
        const person = personOf(request);
        const body = request.body;
        const { found, rowKey } = await reach(request, body, 'update');
        const kind = await kindOf(body.connectionId, found.table.id);
        if (kind === null) throw new NotFoundError('This record takes no payments.');
        if (await moneyHidden(request, sources, body.connectionId, found.table)) throw new ForbiddenError('You may not record a refund on this record.', 'TABLE_FORBIDDEN');
        const ref: PayableRef = { kind, connectionId: body.connectionId, tableName: found.table.id, rowKey };
        if (!(await mayRefundPayment(meta, request, ref))) throw new ForbiddenError('Recording a refund needs the right to refund payments.', 'FORBIDDEN', { permission: PERMISSIONS.paymentsRefund });
        // Where the business says which ways it records, a refund says which it was; elsewhere it may.
        if (body.way === undefined && (await handWaysState(meta)).saidBy.length > 0) throw new ValidationFailedError('Say how it was given back.', { field: 'way', reason: 'HAND_WAY', ways: await handWaysNow(meta) });
        if (body.way !== undefined) await requireHandWay(meta, body.way);
        const receipt = body.way === undefined ? null : receiptOf(body.way, body.receipt, 'receipt');
        const now = app.rbac.now();
        const day = Date.parse(`${body.refundedOn}T12:00:00Z`);
        if (Number.isNaN(day) || day > now + 36 * 3600_000) throw new ValidationFailedError('The day it was refunded cannot be in the future.', { field: 'refundedOn', reason: 'DATE' });
        // The day typed is the shop's: noon on its clock, as a payment recorded by hand is dated.
        const zone = (await sources.table(body.connectionId, found.table.id))?.target.timezone ?? 'UTC';
        const at = wallTimeToInstant(`${body.refundedOn} 12:00`, zone)?.getTime() ?? day;
        const actor = { kind: 'user' as const, id: person.id, label: person.label };
        let done: Awaited<ReturnType<typeof recordOutsideRefund>>;
        try {
          done = await recordOutsideRefund({ meta, sources, app: app as unknown as FastifyInstance, ...(deps.writes === undefined ? {} : { writes: deps.writes }) }, { ref, paymentKey: body.payment, amount: body.amount, at, actor });
        } catch (error) {
          if (!(error instanceof OutsideRefundRefused)) throw error;
          if (error.reason === 'NO_PAYMENT') throw new NotFoundError(error.message);
          throw new ValidationFailedError(error.message, { field: error.reason === 'AMOUNT' || error.reason === 'MORE_THAN_LEFT' ? 'amount' : 'payment', reason: error.reason, ...(error.left === undefined ? {} : { left: error.left }) });
        }
        await app.rbac.audit(request, {
          category: 'payments',
          action: 'payments.refund.recorded',
          connectionId: ref.connectionId,
          changes: { after: { kind: ref.kind, connectionId: ref.connectionId, tableName: ref.tableName, rowKey: ref.rowKey, payment: body.payment, amount: body.amount, refundedOn: body.refundedOn, outside: true, ...(body.way === undefined ? {} : { way: body.way }), ...(receipt === null ? {} : { receipt }) } },
        });
        return { data: done };
      },
    );
  };
}
