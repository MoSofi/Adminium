// SPDX-License-Identifier: MIT
/**
 * A LEDGER'S NEW ROW IS HEARD BY WHOEVER WAITS FOR IT ALONE.
 *
 * The rows an add-on's ledger writes are announced only where something waits
 * for them. A mail about each new row, or a rule on each new row, is such a
 * something, also when nothing on the server waits for a change of the table.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { LEGS } from './invoicing-install.helpers.js';
import { ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });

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
      {
        ref: 'parts',
        columns: [pk, { ref: 'account', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'ledger-kit', table: 'accounts' } } }, { ref: 'qty', type: 'int' }],
        postings: [{ id: 'part', into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' }, post: { on: { create: true } }, map: { account: 'account', quantity: 'qty' } }],
      },
    ],
  },
  pages: [{ ref: 'parts', template: 'page-crud', title: { key: 't', fallback: 'Parts' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'parts' } }],
  frontends: [{ side: 'staff', kind: 'none' }],
});

/** The kit, mailing about each new entry of its ledger. */
function mailing(): Doc {
  const doc = ledgerKitManifest() as Doc & { requiredSchema: { tables: Doc[] } };
  doc.requiredSchema.tables.push({
    ref: 'messages',
    columns: [
      pk,
      { ref: 'kind', type: 'enum', enum: ['entry-made'] },
      { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
      { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
      { ref: 'entry_id', type: 'fk', references: 'entries', nullable: true },
      { ref: 'error', type: 'text', maxLength: 200, nullable: true },
      { ref: 'sent_at', type: 'timestamptz', nullable: true },
    ],
  });
  doc['outbox'] = {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at' },
    links: { entry: 'entry_id' },
    recipient: { via: 'entry_id', table: 'entries', email: 'note', name: 'made_by' },
    kinds: { 'entry-made': 'ledger-kit-entry-made' },
    producers: [{ kind: 'entry-made', link: 'entry_id', onCreate: { table: 'entries' } }],
  };
  doc['emailTemplates'] = [{ key: 'ledger-kit-entry-made', name: 'An entry was made', locales: { 'en-US': { subject: 'Counted', blocks: [{ block: 'email.text', data: { text: 'Counted: {{entry.amount}}' } }] } } }];
  return doc;
}

/** The kit, with a rule on each new entry of its ledger. */
function ruled(): Doc {
  const doc = ledgerKitManifest();
  doc['automations'] = [
    {
      key: 'entry-made',
      name: en('Entry made'),
      enabled: true,
      trigger: { kind: 'record', event: 'created', table: 'entries' },
      graph: { version: 1, nodes: [{ id: 'when', kind: 'trigger', title: 'when' }, { id: 'do', kind: 'action', title: 'do', action: { kind: 'record.create', table: 'things', values: { name: 'Counted {{record.amount}}' } } }] },
    },
  ];
  return doc;
}

describe.each(LEGS)('a new row of a ledger — %s', (dialect, available) => {
  let w: LedgerApp | undefined;
  const count = async (kit: Doc): Promise<LedgerApp> => {
    w = await ledgerApp(dialect, app(), { kit });
    const account = await w.made(w.make('boss', 'ledger_kit_accounts', { name: 'Flour', opening: '5', reorder_at: '1' }));
    await w.made(w.make('boss', 'mending_parts', { account, qty: 2 }));
    return w;
  };
  afterEach(async () => {
    await w?.close();
    w = undefined;
  });

  it.skipIf(!available)('queues the mail that waits for it, with nothing else on the table', async () => {
    const world = await count(mailing());
    const entries = await world.rows('select id from {ledger_kit_entries}');
    expect(entries).toHaveLength(1);
    expect((await world.rows('select kind, entry_id from {ledger_kit_messages}')).map((row) => [row['kind'], Number(row['entry_id'])])).toEqual([['entry-made', Number(entries[0]!['id'])]]);
  }, 240_000);

  it.skipIf(!available)('sets off the rule that waits for it, with nothing else on the table', async () => {
    const world = await count(ruled());
    await world.jobs();
    expect(await world.rows('select name from {ledger_kit_things}')).toHaveLength(1);
  }, 240_000);
});
