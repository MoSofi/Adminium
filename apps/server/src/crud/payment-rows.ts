// SPDX-License-Identifier: MIT
/**
 * Which tables hold payments taken online, for the write service's guard
 * ({@link WriteServiceOptions.paymentRows}).
 *
 * A payment taken online lands in a payable's own payments table, with the
 * attempt id in a unique reference column (`payments/record.ts`). From then on
 * the row is the provider's record: Adminium wrote it once, and only a refund
 * changes it. Two kinds of table hold such rows:
 *
 *  - the payments table a payable profile maps (`payments.kind = 'table'`),
 *    made by a person in Studio or by an app's manifest, switched on or off:
 *    a payment already taken stays what it is when its payable is switched off;
 *  - the payments part of an app's invoice built on the Invoices shape
 *    (`invoices/invoice@N#payments`), whose reference is `payment_ref` and whose
 *    service is `provider` (`payments/payables.ts`, `resolveShape`).
 *
 * The shape's credit notes part (`invoices/invoice@N#credits`) holds the note
 * Adminium writes for each online refund, found again by its `refund_ref`
 * (`payments/credit-notes.ts`). A person's note may stand beside it, but never
 * carries that reference: a note written first under it would be taken for
 * the refund's own, with its writer's amount and reason.
 *
 * Read from the meta store on each write, so a profile saved a moment ago
 * guards its table at once.
 */
import { appTablesRepo, payableProfilesRepo, type MetaDb, type RefundRowsMapping } from '@adminium/meta';

import { conditionHolds, rowKeyOf } from '../payments/payables.js';
import { profilesSeen } from '../payments/refund-notes.js';
import { takenOnline as tookOnline } from '../payments/taken-online.js';
import { realOfTableId } from '../installs/table-id.js';
import type { Row } from './mask.js';
import type { WriteContext } from './write-context.js';
import type { PaymentRowRule, WriteTarget } from './write-service.js';

/** The right that sends money back: the install's own, or the refunding app's. */
async function mayRefund(context: WriteContext, ownerApp: string | null): Promise<boolean> {
  const request = context.request;
  if (request === null || typeof request.can !== 'function') return false;
  try {
    if (await request.can('system:payments:refund')) return true;
    return ownerApp !== null && (await request.can(`payments:${ownerApp}:refund`));
  } catch {
    return false;
  }
}

/** A refund table's rule: the rows that send money back, and the stamps only Adminium fills. */
function refundRule(rows: RefundRowsMapping, ownerApp: string | null): Pick<PaymentRowRule, 'engineOnly' | 'refund'> {
  return {
    engineOnly: [rows.providerRef, rows.state],
    refund: { sendsMoney: (row) => rows.when.every((condition) => conditionHolds(condition, row)), mayRefund: (context) => mayRefund(context, ownerApp) },
  };
}

/** The columns of an invoice shape's payments part that name a payment taken online. */
const SHAPE_RULE: PaymentRowRule = { reference: 'payment_ref', engineOnly: ['payment_ref', 'provider'] };

const SHAPE_PAYMENTS = /^invoices\/invoice@\d+#payments$/;
const SHAPE_CREDITS = /^invoices\/invoice@\d+#credits$/;

export function paymentRowsOf(meta: MetaDb): (target: Pick<WriteTarget, 'connectionId' | 'view' | 'table'>) => Promise<PaymentRowRule | null> {
  return async (target) => {
    const tableId = target.table.id;
    const has = (column: string): boolean => target.table.columns.has(column);
    const profiles = await payableProfilesRepo(meta).list(target.connectionId);
    profilesSeen(meta, target.connectionId, profiles);
    // A refund table of the app's own; a payments table may be one too (a hotel keeps its given-back money there).
    const refunds = profiles.flatMap((profile) => (profile.mapping?.refunds?.model === 'rows' && profile.mapping.refunds.table === tableId ? [refundRule(profile.mapping.refunds, profile.ownerApp)] : []))[0];
    // A payable's dated money events (LA21): every row Adminium's alone, made, changed and deleted by nobody else.
    for (const profile of profiles) {
      const payments = profile.mapping?.payments;
      const events = payments?.kind === 'table' ? payments.events : undefined;
      if (events === undefined || events.table !== tableId) continue;
      const columns = [events.ref, events.payment, events.kind, events.amount, events.at, ...(events.currency === undefined ? [] : [events.currency]), ...(events.source === undefined ? [] : [events.source])];
      return { reference: events.ref, engineOnly: columns };
    }
    for (const profile of profiles) {
      const payments = profile.mapping?.payments;
      if (payments === undefined || payments.kind !== 'table' || payments.table !== tableId) continue;
      const elsewhere = payments.refundedElsewhere == null ? [] : [payments.refundedElsewhere];
      // The payer's country and the service's fee (LA16): the service's word, never a person's.
      const evidence = [payments.country, payments.fee].filter((one): one is string => typeof one === 'string');
      // Online by how it was taken (a service's attempt recorded into the row, the service that took it), never by its
      // reference: a bank transfer's typed at the desk stays a person's.
      const takenOnline = async (stored: Row): Promise<boolean> => {
        if (target.table.primaryKey.length !== 1) return false;
        const link = stored[payments.link];
        const payable = link === null || link === undefined ? null : { kind: 'profile' as const, connectionId: target.connectionId, tableName: profile.tableName, rowKey: String(link) };
        const provider = payments.provider == null ? null : stored[payments.provider];
        return tookOnline(meta, { connectionId: target.connectionId, table: tableId, payable, rowKey: rowKeyOf(target.table, stored), reference: stored[payments.reference], provider });
      };
      return { reference: payments.reference, engineOnly: [payments.reference, ...elsewhere, ...evidence, ...(refunds?.engineOnly ?? [])], takenOnline, ...(refunds?.refund === undefined ? {} : { refund: refunds.refund }) };
    }
    if (refunds !== undefined) return { reference: null, ...refunds };
    const real = realOfTableId(target.view.model, tableId);
    const records = await appTablesRepo(meta).byTable(target.connectionId, real);
    if (records.some((record) => SHAPE_PAYMENTS.test(record.builtOn ?? '')) && has('payment_ref')) {
      const takenOnline = async (stored: Row): Promise<boolean> => {
        return target.table.primaryKey.length === 1 && (await tookOnline(meta, { connectionId: target.connectionId, table: tableId, payable: null, rowKey: rowKeyOf(target.table, stored), reference: stored[SHAPE_RULE.reference!], provider: has('provider') ? stored['provider'] : null }));
      };
      return { reference: SHAPE_RULE.reference, engineOnly: SHAPE_RULE.engineOnly.filter(has), takenOnline };
    }
    if (records.some((record) => SHAPE_CREDITS.test(record.builtOn ?? '')) && has('refund_ref')) return { reference: null, engineOnly: ['refund_ref'] };
    return null;
  };
}
