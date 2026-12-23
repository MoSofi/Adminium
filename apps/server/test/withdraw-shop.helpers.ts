// SPDX-License-Identifier: MIT
/** A shop whose purchases may be withdrawn from within 14 days, for the tests of that door and of the money behind it. */
import { school } from '../../../packages/manifest/test/courses-fixture.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };

export function withdrawShop(): Doc {
  const held = { rows: [{ table: 'purchases', by: 'person_id', where: [{ column: 'status', in: ['paid'] }], match: { column: 'course_id', row: 'course_id' } }] };
  const doc = school({ lessons: { holds: held } });
  doc['compatibility'] = { minAdminiumVersion: '0.4.4' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  tables.push(
    {
      ref: 'purchases',
      columns: [
        pk,
        { ref: 'person_id', type: 'fk', references: 'customers' },
        { ref: 'course_id', type: 'fk', references: 'courses' },
        { ref: 'kind', type: 'enum', enum: ['digital', 'service'], default: 'digital' },
        { ref: 'total', type: 'decimal', scale: 2, default: 0 },
        { ref: 'balance', type: 'decimal', scale: 2, default: 0 },
        { ref: 'status', type: 'enum', enum: ['open', 'paid', 'withdrawn'], default: 'open' },
        { ref: 'paid_at', type: 'timestamptz', nullable: true },
        { ref: 'start_now_at', type: 'timestamptz', nullable: true },
        { ref: 'sessions', type: 'int', default: 0 },
        { ref: 'sessions_had', type: 'int', default: 0 },
        // What a service keeps is the sessions had; a digital course not started keeps nothing.
        { ref: 'kept', type: 'decimal', scale: 2, default: 0, rules: { formula: { if: [{ eq: ['kind', 'service'] }, { div: [{ mul: ['total', 'sessions_had'] }, 'sessions'] }, 0] } } },
        { ref: 'refund', type: 'decimal', scale: 2, default: 0, rules: { formula: { sub: ['total', 'kept'] } } },
      ],
    },
    {
      ref: 'purchase_payments',
      columns: [pk, { ref: 'purchase_id', type: 'fk', references: 'purchases' }, { ref: 'amount', type: 'decimal', scale: 2 }, { ref: 'method', type: 'text', maxLength: 20 }, { ref: 'paid_at', type: 'timestamptz', nullable: true }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, { ref: 'provider', type: 'text', maxLength: 40, nullable: true }],
    },
    {
      ref: 'withdrawals',
      columns: [
        pk,
        { ref: 'purchase_id', type: 'fk', references: 'purchases' },
        { ref: 'refund', type: 'decimal', scale: 2, nullable: true },
        { ref: 'kept', type: 'decimal', scale: 2, nullable: true },
        { ref: 'name', type: 'text', maxLength: 120 },
        { ref: 'email', type: 'text', maxLength: 254 },
        { ref: 'received_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: 'create' } } },
      ],
    },
  );
  const payments = (doc['payments'] ?? {}) as Doc;
  doc['payments'] = {
    ...payments,
    payables: [
      ...((payments['payables'] ?? []) as Doc[]),
      {
        table: 'purchases',
        amount: { column: 'total' },
        currency: { fixed: 'EUR' },
        due: { column: 'balance' },
        payments: { kind: 'table', table: 'purchase_payments', link: 'purchase_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', provider: 'provider' },
        status: { column: 'status', paid: 'paid', from: ['open'] },
        withdraw: { table: 'withdrawals', link: 'purchase_id', within: { days: 14, from: 'paid_at' }, refund: 'refund', kept: 'kept', noRight: { column: 'start_now_at', filled: true }, state: { column: 'status', to: 'withdrawn' } },
      },
    ],
  };
  (doc['publicAccess'] as Doc[]).push({ table: 'purchases', methods: ['GET'], select: ['id', 'status', 'refund', 'kept'], claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified' });
  return doc;
}
