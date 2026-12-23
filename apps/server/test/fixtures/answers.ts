// SPDX-License-Identifier: MIT
/** The app and the add-on the answers are tested with. */
import { ANSWERS_FLOOR } from '@adminium/manifest';

import { ledgerKitManifest } from './ledger-kit/index.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- manifests and replies are read loosely here
type Doc = Record<string, any>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const STATES = ['held', 'taken', 'released'];

/** A workshop: parts on jobs, and orders with lines, each held in the test ledger and hearing what became of it. */
export const fixit = (): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'fixit',
  name: 'Fixit',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'd' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: ANSWERS_FLOOR },
  addOns: { suggests: [{ key: 'ledger-kit', range: '>=1.0.0', reason: en('Keeps the parts.') }] },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'jobs',
        columns: [pk, { ref: 'state', type: 'enum', enum: ['open', 'closed'], default: 'open' }],
        states: { column: 'state', initial: 'open', moves: { open: ['closed'] }, lock: { when: ['closed'] }, children: { parts: { via: 'job_id', lock: true } } },
      },
      {
        ref: 'parts',
        columns: [
          pk,
          { ref: 'job_id', type: 'fk', references: 'jobs', nullable: true },
          { ref: 'account', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'ledger-kit', table: 'accounts' } } },
          { ref: 'qty', type: 'decimal', scale: 3 },
          { ref: 'name', type: 'text', maxLength: 60, nullable: true },
          { ref: 'stage', type: 'enum', enum: ['wanted', 'asked', 'used', 'dropped'], default: 'wanted' },
          { ref: 'hold_until', type: 'timestamptz', nullable: true },
          { ref: 'part_state', type: 'enum', enum: STATES, nullable: true },
          { ref: 'part_got', type: 'decimal', scale: 3, nullable: true, rules: { validation: { max: 500 } } },
          { ref: 'part_due', type: 'date', nullable: true },
          { ref: 'part_receipt', type: 'int', nullable: true },
          { ref: 'missing', type: 'int', nullable: true, rules: { formula: { if: [{ eq: ['part_state', 'held'] }, 1, 0] } } },
        ],
        states: { column: 'stage', initial: 'wanted', starts: ['asked'], moves: { wanted: ['asked', 'dropped'], asked: ['used', 'dropped'], dropped: ['asked'] } },
        postings: [
          {
            id: 'part',
            into: { addOn: 'ledger-kit', ledger: 'units', action: 'use' },
            reserve: { on: { to: ['asked'] } },
            post: { on: { to: ['used'] } },
            reverse: { on: { to: ['dropped'], from: ['asked'] } },
            map: { account: 'account', quantity: 'qty' },
            heldUntil: 'hold_until',
            hears: { part_state: 'state', part_got: 'amount', part_due: 'due' },
            receipt: 'part_receipt',
          },
        ],
      },
      {
        ref: 'orders',
        columns: [pk, { ref: 'state', type: 'enum', enum: ['new', 'ready', 'gone'], default: 'new' }],
        states: { column: 'state', initial: 'new', moves: { new: ['ready'], ready: ['gone'] } },
      },
      {
        ref: 'lines',
        columns: [
          pk,
          { ref: 'order_id', type: 'fk', references: 'orders' },
          { ref: 'account', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'ledger-kit', table: 'accounts' } } },
          { ref: 'qty', type: 'decimal', scale: 3 },
          { ref: 'got_state', type: 'text', maxLength: 20, nullable: true },
          { ref: 'got_receipt', type: 'int', nullable: true },
        ],
        postings: [{ id: 'line', into: { addOn: 'ledger-kit', ledger: 'units', action: 'use' }, via: 'order_id', reserve: { on: { to: ['ready'] } }, post: { on: { to: ['gone'] } }, map: { account: 'account', quantity: 'qty' }, hears: { got_state: 'state' }, receipt: 'got_receipt' }],
      },
      { ref: 'news', columns: [pk, { ref: 'text', type: 'text', maxLength: 80 }] },
    ],
  },
  automations: [
    {
      key: 'arrived',
      name: en('Arrived'),
      enabled: true,
      trigger: { kind: 'record', event: 'updated', table: 'parts', changedColumn: 'part_state' },
      graph: { version: 1, nodes: [{ id: 'when', kind: 'trigger', title: 'arrived' }, { id: 'do', kind: 'action', title: 'arrived', action: { kind: 'record.create', table: 'news', values: { text: '{{record.id}} is {{record.part_state}}' } } }] },
    },
  ],
  pages: [{ ref: 'parts', template: 'page-crud', title: { key: 't', fallback: 'Parts' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'parts' } }],
  frontends: [{ side: 'staff', kind: 'none' }],
  roles: [
    { key: 'bench', name: 'Bench', permissions: ['table:@parts:read', 'table:@parts:create', 'table:@parts:update'], limits: { parts: { readable: ['id', 'qty', 'stage', 'name'], writable: ['stage', 'name'] } } },
    { key: 'desk', name: 'Desk', permissions: ['table:@parts:read', 'table:@parts:create', 'table:@parts:update'] },
  ],
});

/** The kit, telling of its holds; a hold has a day it is expected and an end that nobody hears. */
export function kit(tells: Doc | null = { table: 'holds', columns: ['state', 'amount', 'due'] }, version = '1.0.0'): Doc {
  const doc = ledgerKitManifest() as Doc;
  doc['version'] = version;
  if (tells !== null) {
    doc['compatibility'] = { ...doc['compatibility'], minAdminiumVersion: ANSWERS_FLOOR };
    doc['addOn'].ledgers[0].actions.use = { ...doc['addOn'].ledgers[0].actions.use, tells };
  }
  doc['requiredSchema'].tables = doc['requiredSchema'].tables.map((table: Doc) => (table['ref'] === 'holds' ? { ...table, columns: [...table['columns'], { ref: 'due', type: 'date', nullable: true }, { ref: 'remark', type: 'text', maxLength: 40, nullable: true }] } : table));
  return doc;
}

