// SPDX-License-Identifier: MIT
/** Trips: an app whose cancelled trip gives back what was paid less its fee, under both refund models. */
import { invoicingManifest } from './invoicing-install.helpers.js';

export type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string, rules?: Doc) => ({ ref, type: 'decimal', scale: 2, default: 0, ...(rules === undefined ? {} : { rules }) });

/** Trips: cancelled, a trip gives back what was paid less its fee, and never less than nothing. `whole`: all of it goes back, and no column says a sum. `fees`: its fee is the total of rows of its own. `counted`: what was paid is the total of its payments; `less`: and what went back of them is taken off what is to go back. */
export function trips(model: 'rows' | 'column', whole = false, fees = false, counted: boolean | 'less' = false): Doc {
  const m = invoicingManifest([
    { ref: 'trips', columns: [id, { ref: 'number', type: 'text', maxLength: 40, nullable: true }, money('total'), money('balance'), money('paid', counted !== false ? { rollup: { from: 'trip_payments', via: 'trip_id', sum: 'amount' } } : undefined), money('fee', fees ? { rollup: { from: 'trip_fees', via: 'trip_id', sum: 'amount' } } : undefined), { ref: 'status', type: 'enum', enum: ['held', 'booked', 'cancelled'], default: 'booked' }, ...(counted === 'less' ? [money('returned', { rollup: { from: 'trip_payments', via: 'trip_id', sum: 'refunded' } })] : []), money('to_return', { formula: { if: [{ eq: ['status', 'cancelled'] }, { max: [0, { sub: [counted === 'less' ? { sub: ['paid', 'returned'] } : 'paid', 'fee'] }] }, 0] } })] },
    {
      ref: 'trip_payments',
      columns: [id, { ref: 'trip_id', type: 'fk', references: 'trips' }, money('amount'), { ref: 'method', type: 'enum', enum: ['transfer', 'online'], default: 'transfer' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, { ref: 'paid_on', type: 'date', nullable: true }, { ref: 'voided', type: 'bool', default: false }, money('refunded')],
    },
    ...(fees ? [{ ref: 'trip_fees', columns: [id, { ref: 'trip_id', type: 'fk', references: 'trips' }, money('amount')] }] : []),
    ...(model === 'rows'
      ? [{ ref: 'trip_refunds', columns: [id, { ref: 'payment_id', type: 'fk', references: 'trip_payments' }, money('amount'), { ref: 'method', type: 'enum', enum: ['transfer', 'online'], default: 'transfer' }, { ref: 'provider_ref', type: 'text', maxLength: 255, nullable: true }, { ref: 'refund_state', type: 'text', maxLength: 16, nullable: true }] }]
      : []),
  ]);
  m['key'] = 'trips';
  m['compatibility'] = { minAdminiumVersion: '0.4.16' };
  (m['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'trips' };
  m['payments'] = {
    payables: [
      {
        table: 'trips',
        label: 'number',
        amount: { column: 'total' },
        currency: { fixed: 'EUR' },
        due: { column: 'balance' },
        status: { column: 'status', paid: 'booked', from: ['held'] },
        payments: { kind: 'table', table: 'trip_payments', link: 'trip_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', voided: 'voided', ...(model === 'rows' ? { refundedElsewhere: 'refunded' } : { refunded: 'refunded' }) },
        refunds: model === 'rows' ? { model, table: 'trip_refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'provider_ref', state: 'refund_state', auto: { values: { method: 'online' } } } : { model },
        refundOn: { moves: [{ from: ['booked'], to: 'cancelled', by: ['customer', 'refund-right'] }], ...(whole ? {} : { amount: { column: 'to_return' } }) },
      },
    ],
  };
  return m;
}
