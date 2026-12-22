// SPDX-License-Identifier: MIT
/**
 * WHAT A POSTING DID IS TOLD, WHOEVER MADE THE ROW.
 *
 * A part is asked for by a row the app's `issues` make, or by a row a rule
 * makes: neither passes a person's door. What the add-on's ledger did with it
 * is told all the same: the audit row of the call, and the figure it moved
 * (an account turning low), which the add-on's own rule hears to order more.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS } from './invoicing-install.helpers.js';
import { ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const rule = (key: string, trigger: Doc, action: Doc, condition?: Doc) => ({
  key,
  name: en(key),
  enabled: true,
  trigger: { kind: 'record', ...trigger },
  graph: { version: 1, nodes: [{ id: 'when', kind: 'trigger', title: key }, ...(condition === undefined ? [] : [{ id: 'if', kind: 'condition', title: key, condition }]), { id: 'do', kind: 'action', title: key, action }] },
});

const app = (): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'mending',
  name: 'Mending',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'd' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.1' },
  addOns: { requires: [{ key: 'ledger-kit', range: '>=1.0.0', reason: en('Keeps the parts.') }] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'answers', columns: [pk, { ref: 'account', type: 'int' }, { ref: 'qty', type: 'int' }, { ref: 'said', type: 'enum', enum: ['no', 'issue', 'rule'], default: 'no' }] },
      {
        ref: 'parts',
        columns: [pk, { ref: 'account', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'ledger-kit', table: 'accounts' } } }, { ref: 'qty', type: 'int' }, { ref: 'answer_id', type: 'fk', references: 'answers', nullable: true }],
        postings: [{ id: 'part', into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' }, post: { on: { create: true } }, map: { account: 'account', quantity: 'qty' } }],
      },
    ],
  },
  issues: [{ key: 'part', when: { table: 'answers', column: 'said', to: ['issue'] }, make: 'parts', link: 'answer_id', values: { account: { from: 'account' }, qty: { from: 'qty' } } }],
  automations: [rule('yes-by-rule', { event: 'created', table: 'answers' }, { kind: 'record.create', table: 'parts', values: { account: '{{record.account}}', qty: '{{record.qty}}' } }, { left: { field: 'said' }, op: 'is', right: 'rule' })],
  pages: [{ ref: 'answers', template: 'page-crud', title: { key: 't', fallback: 'Answers' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'answers' } }],
  frontends: [{ side: 'staff', kind: 'none' }],
});

/** The kit with a rule of its own: an account that turns low is written on the list of things to buy. */
function kit(): Doc {
  const doc = ledgerKitManifest() as Doc & { automations?: unknown };
  doc.automations = [rule('running-low', { event: 'updated', table: 'accounts', changedColumn: 'low' }, { kind: 'record.create', table: 'things', values: { name: 'Buy {{record.name}}' } }, { left: { field: 'low' }, op: 'is', right: 1 })];
  return doc;
}

describe.each(LEGS)('what a posting did, told of a row no person made — %s', (dialect, available) => {
  let w: LedgerApp;
  const account = (name: string) => w.made(w.make('boss', 'ledger_kit_accounts', { name, opening: '5', reorder_at: '2' }));
  const answer = async (of: number, qty: number, said: string) => {
    await w.made(w.make('boss', 'mending_answers', { account: of, qty, said }));
    await w.jobs();
  };
  const told = async () => (await w.h.meta.db.selectFrom('adminium_audit_log').select(['actorKind']).where('action', '=', 'ledger.posted').execute()).map((row) => row.actorKind);
  const toBuy = async () => (await w.rows('select name from {ledger_kit_things} order by id')).map((row) => row['name']);

  beforeAll(async () => {
    if (available) w = await ledgerApp(dialect, app(), { kit: kit() });
  }, 240_000);
  afterAll(async () => {
    await w?.close();
  });

  it.skipIf(!available)('a row the app issues: its call is on the audit log, and the add-on hears its account turn low', async () => {
    await answer(await account('Motor'), 4, 'issue');
    expect(await told()).toEqual(['system']);
    expect(await toBuy()).toEqual(['Buy Motor']);
  }, 120_000);

  it.skipIf(!available)('a row a rule makes: the same, once', async () => {
    const screen = await account('Screen');
    await answer(screen, 1, 'rule');
    expect(await told()).toEqual(['system', 'automation']);
    // Plenty left: nothing turned low.
    expect(await toBuy()).toEqual(['Buy Motor']);
    await answer(screen, 3, 'rule');
    expect(await toBuy()).toEqual(['Buy Motor', 'Buy Screen']);
  }, 120_000);
});
