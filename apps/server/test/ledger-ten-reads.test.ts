// SPDX-License-Identifier: MIT
/**
 * AN ACTION THAT READS TEN TIMES, four of them in a chain, on SQLite,
 * Postgres and MySQL: every read reaches the add-on's code, the last of the
 * chain too; each costs a save two statements (the look before the locks, and
 * the one under them) and no more; and ten reads together may bring 6,000
 * rows, so an add-on that reads without end is stopped.
 */
import type { KyselyPlugin } from 'kysely';
import { LEDGER_COLUMNS_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { loadDecider } from '../src/add-ons/decide.js';
import type { WriteTarget } from '../src/crud/write-context.js';
import { LEDGER_KIT_SERVER, ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, ledgerWorld, type LedgerWorld } from './ledger.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).LEDGER_COLUMNS_FLOOR }));

type Doc = Record<string, unknown>;
const read = (as: string, table: string, column: string, from: string) => ({ as, table, by: [{ column, from }] });
/** The entries of an account, up to 2,000 of them. */
const entries = (as: string, from: string) => ({ ...read(as, 'entries', 'account_id', from), limit: 2000 });
const ACCOUNTS = read('accounts', 'accounts', 'id', 'input.account');
/** The account, its entries, the account they are of, and that account's entries: four, each looking for what the one before it found. */
const CHAIN = [entries('entries', 'accounts.id'), read('again', 'accounts', 'id', 'entries.account_id'), entries('last', 'again.id')];
const MORE = [
  ...['things', 'known'].map((as) => read(as, 'things', 'id', 'input.account')),
  ...['requests', 'others'].map((as) => read(as, 'requests', 'id', 'input.account')),
  ...['entries_too', 'entries_more'].map((as) => entries(as, 'accounts.id')),
];

const LINE = {
  id: 'line',
  into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' },
  via: 'order_id',
  map: { account: 'account_id', quantity: 'qty' },
  post: { on: { column: 'status', in: ['counted'] } },
};
const TABLES = {
  orders: { columns: 'status VARCHAR(20) NULL', postings: [] },
  order_lines: { columns: 'order_id INT NULL, account_id INT NULL, qty DECIMAL(12,3) NULL, FOREIGN KEY (order_id) REFERENCES orders(id)', postings: [LINE] },
};

/** The kit with its `count` reading this much, and code that says what reached it before it answers as it always does. */
function kit(reads: readonly unknown[]): { manifest: Doc; code: Buffer } {
  const manifest = ledgerKitManifest() as Doc & { compatibility: Doc; addOn: { ledgers: [{ actions: Record<string, Doc> }] } };
  manifest.compatibility = { ...manifest.compatibility, minAdminiumVersion: LEDGER_COLUMNS_FLOOR };
  const { actions } = manifest.addOn.ledgers[0];
  actions['count'] = { ...actions['count'], reads };
  const code = Buffer.from(`${LEDGER_KIT_SERVER.toString('utf8')}
;var __was = module.exports.rows; module.exports = { rows: function (input) {
  var got = input.reads, wants = ${JSON.stringify(reads.map((one) => (one as { as: string }).as))};
  if (wants.some(function (as) { return !Array.isArray(got[as]); })) throw new Error('a read did not come');
  if (got.last && got.last.length !== got.entries.length) throw new Error('the end of the chain is not what it looked for');
  return __was(input);
} };`);
  return { manifest, code };
}

describe.each(LEGS)('an action that reads ten times — %s', (dialect, available) => {
  const worlds: LedgerWorld[] = [];
  const open = async (reads: readonly unknown[]) => {
    const { manifest, code } = kit(reads);
    const w = await ledgerWorld(dialect, TABLES, manifest);
    worlds.push(w);
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'A', 100000, 0, 100000, ${w.flag(false)}, 0), (2, 'B', 100000, 0, 100000, ${w.flag(false)}, 0)`);
    const decider = loadDecider({ key: 'ledger-kit', version: '1.0.0', path: 'dist/server.js', bytes: code });
    const writes = w.service({ decider: (key) => (key === 'ledger-kit' ? decider : null) });
    let sent = 0;
    const counting: KyselyPlugin = {
      transformQuery: (args) => {
        sent += 1;
        return args.node;
      },
      transformResult: async (args) => args.result,
    };
    const counted = (name: string): WriteTarget => {
      const target = w.target(name);
      return { ...target, db: target.db.withPlugin(counting) };
    };
    const save = async () => {
      sent = 0;
      const made = await writes.createTree({
        root: {
          name: 'orders',
          target: counted('orders'),
          values: { status: 'counted' },
          at: [],
          children: [1, 2].map((account, index) => ({ name: 'order_lines', target: counted('order_lines'), values: { account_id: account, qty: '1' }, via: { column: 'order_id', parentKey: 'id' }, at: ['order_lines', index], children: [] })),
        },
        context: DESK,
        mode: 'save',
        announce: async () => undefined,
        mapError: (error) => {
          throw error;
        },
      });
      expect(made.postings).toMatchObject([{ posting: 'line', phase: 'post', rows: 2 }]);
      return sent;
    };
    return { w, save };
  };
  let ten: Awaited<ReturnType<typeof open>>;
  let one: Awaited<ReturnType<typeof open>>;

  beforeAll(async () => {
    if (!available) return;
    ten = await open([ACCOUNTS, ...CHAIN, ...MORE]);
    one = await open([ACCOUNTS]);
  }, 240_000);
  afterAll(async () => {
    for (const w of worlds) await w.close();
  });

  it.skipIf(!available)('hands the code every read, the fourth of a chain too, for two statements a read', async () => {
    // The first save reads what is read once a process; the next find entries at the end of the chain.
    for (const of of [ten, one]) for (let n = 0; n < 2; n += 1) await of.save();
    expect(await ten.w.count('ledger_kit_entries')).toBe(4);
    expect((await ten.save()) - (await one.save())).toBe(2 * 9);
  });

  it.skipIf(!available)('stops ten reads at the rows a save may read, with nothing written', async () => {
    const { w, save } = ten;
    const [{ id: receipt }] = (await w.h.rows('SELECT MIN(id) AS id FROM ledger_kit_postings')) as [{ id: unknown }];
    const more = (rows: number) => w.h.rows(`INSERT INTO ledger_kit_entries (account_id, amount, kind, receipt_id) VALUES ${Array.from({ length: rows }, () => `(1, 0, 'count', ${String(receipt)})`).join(', ')}`);
    // Four of the ten read the entries. Some 1,400 rows four times are within the 6,000 of a call; 1,600 are not, and each read alone is within its own 2,000.
    await more(1400);
    await save();
    await more(200);
    const held = await w.count('ledger_kit_entries');
    await expect(save()).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'too-large' } });
    expect(await w.count('ledger_kit_entries')).toBe(held);
  });
});
