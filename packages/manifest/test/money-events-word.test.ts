// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `payments.events` (plan 92 LA21): a payable's dated money events, written
 * to a table of the app's own that Adminium alone writes. Each refusal one
 * break at a time: the table and its columns are the app's, the payment link
 * names the payments table, the key is unique text, the kind holds every
 * kind, the moment is a moment, no public entry writes the table, and the
 * word asks its floor.
 */
import { describe, expect, it } from 'vitest';

import { MONEY_EVENT_KINDS, validateManifest, WORD_FLOORS } from '../src/index.js';

type Doc = Record<string, unknown>;
const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });
const EVENTS = { table: 'money_events', payment: 'payment_id', ref: 'ref', kind: 'kind', amount: 'amount', at: 'at', currency: 'currency', source: 'source' };

function app(events: Doc = EVENTS, eventColumns: Doc[] | null = null, floor = '0.4.0-rc.17', over: Doc = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 's.desc', fallback: 'A school.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: floor },
    requiredSchema: {
      tables: [
        { ref: 'purchases', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'number', type: 'text', maxLength: 40 }, money('total'), money('balance')] },
        {
          ref: 'payments',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'purchase_id', type: 'fk', references: 'purchases' },
            money('amount'),
            { ref: 'paid_on', type: 'date', nullable: true },
            { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' },
            { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true },
          ],
        },
        {
          ref: 'money_events',
          columns: eventColumns ?? [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'payment_id', type: 'fk', references: 'payments' },
            { ref: 'ref', type: 'text', maxLength: 120, unique: true },
            { ref: 'kind', type: 'enum', enum: [...MONEY_EVENT_KINDS] },
            money('amount'),
            { ref: 'at', type: 'timestamptz' },
            { ref: 'currency', type: 'text', maxLength: 3, nullable: true },
            { ref: 'source', type: 'text', maxLength: 16, nullable: true },
          ],
        },
      ],
    },
    pages: [{ ref: 'school-purchases', template: 'page-crud', title: { key: 's.p', fallback: 'Purchases' }, nav: { group: 'manifest:school', icon: 'list', order: 1 }, bindings: { main: 'purchases' } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    payments: {
      payables: [
        {
          table: 'purchases',
          label: 'number',
          amount: { column: 'total' },
          currency: { fixed: 'EUR' },
          due: { column: 'balance' },
          payments: { kind: 'table', table: 'payments', link: 'purchase_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', events },
        },
      ],
    },
    ...over,
  };
}

const issues = (doc: Doc): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};

/** The events table's columns with one changed. */
const columnsWith = (ref: string, column: Doc | null): Doc[] =>
  (((app()['requiredSchema'] as Doc)['tables'] as Doc[])[2]!['columns'] as Doc[]).flatMap((one) => (one['ref'] === ref ? (column === null ? [] : [column]) : [one]));

describe('dated money events', () => {
  it('is said on a payable whose payments are its own, within its floor', () => {
    expect(WORD_FLOORS['payments.events']).toBe('0.4.0-rc.17');
    expect(issues(app())).toBe('');
    expect(issues(app(EVENTS, null, '0.4.0-rc.15'))).toContain('payments.events');
  });

  it('names a table and columns of the app', () => {
    expect(issues(app({ ...EVENTS, table: 'nowhere' }))).toContain('"nowhere" is not a table of this app');
    expect(issues(app({ ...EVENTS, source: 'who' }))).toContain('"money_events" has no column "who"');
  });

  it('links each event to the payments table, keeps each once, holds every kind, dates by a moment', () => {
    expect(issues(app(EVENTS, columnsWith('payment_id', { ref: 'payment_id', type: 'fk', references: 'purchases' })))).toContain('a link to "payments"');
    expect(issues(app(EVENTS, columnsWith('ref', { ref: 'ref', type: 'text', maxLength: 120 })))).toContain('a text column marked unique');
    expect(issues(app(EVENTS, columnsWith('kind', { ref: 'kind', type: 'enum', enum: ['refund'] })))).toContain('holds every kind of money event');
    expect(issues(app(EVENTS, columnsWith('at', { ref: 'at', type: 'date' })))).toContain('a moment (timestamptz)');
  });

  it('is written by no public entry', () => {
    const open = app(EVENTS, null, '0.4.0-rc.17', { frontends: [{ side: 'staff', kind: 'none' }, { side: 'customer', kind: 'spa' }], publicAccess: [{ table: 'money_events', methods: ['POST'], writable: ['amount'], humanCheck: true }] });
    expect(issues(open)).toContain('"money_events" is written only by Adminium');
  });
});
