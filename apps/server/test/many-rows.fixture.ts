// SPDX-License-Identifier: MIT
/**
 * A club's fee rounds, made to hold every kind of figure a save of many rows
 * settles: totals over totals three rows high (a line into its bill, the bill
 * into its round, the round into its year), counts, a quantity times a price,
 * a total that leaves rows out by a value and by a mark, a tax added up by its
 * rates, the newest row's
 * value, a total between two dates, balances with a cap and without, formulas
 * over all of them, places by the row's own currency; copies that follow, a
 * running number, a moment stamped, a mail for each new bill and each one
 * announced, and a rule that writes a row of its own.
 */
import { PERCENT_BY_FLOOR } from '@adminium/manifest';

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 120, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const fk = (ref: string, references: string, more: Record<string, unknown> = {}) => ({ ref, type: 'fk', references, nullable: true, ...more });
const money = (ref: string, rules?: Record<string, unknown>, scale: number | 'currency' = 'currency') => ({ ref, type: 'decimal', scale, nullable: true, ...(rules === undefined ? {} : { rules }) });
const whole = (ref: string, rules?: Record<string, unknown>) => ({ ref, type: 'int', nullable: true, ...(rules === undefined ? {} : { rules }) });
const total = (from: string, via: string, sum: string, more: Record<string, unknown> = {}) => ({ rollup: { from, via, sum, ...more } });
const count = (from: string, via: string, more: Record<string, unknown> = {}) => ({ rollup: { from, via, count: true, ...more } });

export function manyRowsTables(): Record<string, unknown>[] {
  return [
    { ref: 'settings', columns: [id, text('title', 40), text('currency', 3)] },
    { ref: 'people', columns: [id, text('name', 80), text('email', 254), text('currency', 3), { ref: 'from_on', type: 'date', nullable: true }, { ref: 'until_on', type: 'date', nullable: true }, money('in_time', total('dues', 'payer_id', 'amount', { within: { column: 'on_day', from: 'from_on', to: 'until_on' } }))] },
    // `in_time` is added up between two dates of the row itself: rows with such a total are settled apart, the bills beside them together.
    { ref: 'years', columns: [id, text('name', 40), whole('rounds', count('rounds', 'year_id')), money('total', total('rounds', 'year_id', 'total'), 2), money('open', total('rounds', 'year_id', 'open'), 2)] },
    {
      ref: 'rounds',
      columns: [
        id,
        fk('year_id', 'years'),
        text('name', 40),
        text('state', 16),
        whole('payers', count('bills', 'round_id')),
        whole('paid_bills', { rollup: { from: 'bills', via: 'round_id', sum: 'is_paid' } }),
        money('total', total('bills', 'round_id', 'total'), 2),
        money('open', total('bills', 'round_id', 'balance'), 2),
        whole('all_paid', { formula: { if: [{ gte: [{ coalesce: ['paid_bills', 0] }, { coalesce: ['payers', 0] }] }, 1, 0] } }),
      ],
    },
    {
      ref: 'bills',
      columns: [
        id,
        { ref: 'number', type: 'int', nullable: true, rules: { sequence: { start: 1 } } },
        fk('round_id', 'rounds'),
        fk('payer_id', 'people'),
        text('payer_name', 80, { rules: { copy: { via: 'payer_id', from: 'name', mode: 'always' } } }),
        text('payer_email', 254, { rules: { copy: { via: 'payer_id', from: 'email', mode: 'always', follow: true } } }),
        text('currency', 3, { rules: { copy: { via: 'payer_id', from: 'currency', mode: 'default' } } }),
        { ref: 'state', type: 'enum', enum: ['draft', 'announced'], default: 'draft' },
        { ref: 'announced_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { column: 'state', values: ['announced'] } } } },
        money('total', total('dues', 'bill_id', 'amount', { unlessSet: 'left_out' })),
        whole('lines', count('dues', 'bill_id')),
        money('tax', total('dues', 'bill_id', 'amount', { unlessSet: 'left_out', percentBy: 'rate' })),
        money('fee'),
        money('owed', { formula: { add: [{ coalesce: ['total', 0] }, { coalesce: ['tax', 0] }, { coalesce: ['fee', 0] }] } }),
        money('debited', total('payments', 'bill_id', 'amount', { where: { column: 'way', eq: 'debit' } })),
        money('paid', total('payments', 'bill_id', 'amount', { where: { column: 'way', eq: 'cash' }, balance: { column: 'balance', of: 'owed', minus: ['debited'] } })),
        money('balance'),
        money('last_paid', { rollup: { from: 'payments', via: 'bill_id', latest: { of: 'amount', by: 'paid_on' } } }),
        whole('is_paid', { formula: { if: [{ lte: [{ coalesce: ['balance', 0] }, 0] }, 1, 0] } }),
      ],
    },
    {
      ref: 'dues',
      columns: [
        id,
        fk('bill_id', 'bills'),
        fk('payer_id', 'people', { rules: { copy: { via: 'bill_id', from: 'payer_id', mode: 'always' } } }),
        text('currency', 3, { rules: { copy: { via: 'bill_id', from: 'currency', mode: 'always' } } }),
        text('name', 80, { rules: { required: true } }),
        text('once_as', 40, { unique: true }),
        { ref: 'qty', type: 'decimal', scale: 3, default: 1 },
        { ref: 'price', type: 'decimal', scale: 4, default: 0, rules: { validation: { min: -5000 } } },
        money('amount', { formula: { round: { mul: ['qty', 'price'] } } }),
        { ref: 'rate', type: 'decimal', scale: 3, nullable: true },
        { ref: 'on_day', type: 'date', nullable: true },
        text('left_out', 40),
      ],
    },
    { ref: 'payments', columns: [id, fk('bill_id', 'bills'), { ref: 'way', type: 'enum', enum: ['cash', 'debit'], default: 'cash' }, money('amount'), { ref: 'paid_on', type: 'date', nullable: true }] },
    // A box that may not be taken below nothing: its balance is capped.
    {
      ref: 'boxes',
      columns: [id, money('put_in', undefined, 2), money('taken', { rollup: { from: 'takings', via: 'box_id', sum: 'amount', balance: { column: 'left_in', of: 'put_in' }, cap: true } }, 2), money('left_in', undefined, 2)],
    },
    { ref: 'takings', columns: [id, fk('box_id', 'boxes'), fk('trip_id', 'trips'), money('amount', undefined, 2)] },
    { ref: 'trips', columns: [id, text('name', 40), money('cost', total('takings', 'trip_id', 'amount'), 2)] },
    { ref: 'notes', columns: [id, fk('bill_id', 'bills'), text('said', 80)] },
    {
      ref: 'messages',
      columns: [id, { ref: 'kind', type: 'enum', enum: ['made', 'announced', 'paid'] }, { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' }, text('to_address', 254), fk('person_id', 'people'), fk('bill_id', 'bills'), fk('round_id', 'rounds'), text('error', 200), { ref: 'sent_at', type: 'timestamptz', nullable: true }],
    },
  ];
}

const mail = (kind: string, words: string) => ({ key: `rounds-${kind}`, name: kind, locales: { 'en-US': { subject: words, blocks: [{ block: 'email.text', data: { text: `${words}: {{bill.total}}` } }] } } });

export function manyRowsManifest(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'rounds',
    name: 'Rounds',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Fee rounds.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: PERCENT_BY_FLOOR },
    requiredSchema: { prefixed: true, tables: manyRowsTables() },
    pages: [{ ref: 'rounds-bills', template: 'page-crud', title: { key: 't', fallback: 'Bills' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'bills' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at' },
      links: { bill: 'bill_id', round: 'round_id' },
      recipient: { via: 'person_id', table: 'people', email: 'email', name: 'name' },
      kinds: { made: 'rounds-made', announced: 'rounds-announced', paid: 'rounds-paid' },
      classes: { made: 'service', announced: 'service', paid: 'service' },
      producers: [
        { kind: 'made', link: 'bill_id', onCreate: { table: 'bills' } },
        { kind: 'announced', link: 'bill_id', onChange: { table: 'bills', column: 'state', to: 'announced' } },
      ],
    },
    emailTemplates: [mail('made', 'A new bill'), mail('announced', 'Your bill'), mail('paid', 'Paid')],
    automations: [
      {
        key: 'note-large',
        name: { 'en-US': 'A note on a large payment' },
        enabled: true,
        trigger: { kind: 'record', event: 'created', table: 'payments', when: [{ left: { field: 'amount' }, op: 'gt', right: 40 }] },
        graph: {
          version: 1,
          nodes: [
            { id: 't', kind: 'trigger', title: { 'en-US': 'A payment' } },
            { id: 'a', kind: 'action', title: { 'en-US': 'Write it down' }, action: { kind: 'record.create', table: 'notes', values: { bill_id: '{{record.bill_id}}', said: 'Large: {{record.amount}}' } } },
          ],
        },
      },
    ],
  };
}
