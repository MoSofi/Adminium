// SPDX-License-Identifier: MIT
/**
 * WHAT A NEW SHOP IS PAID IN.
 *
 * An app that takes money names the settings column its currency is read
 * from, and that column has the app maker's own default ("USD"). An owner who
 * set their database to pounds and never opened that setting was paid in
 * dollars. So a settings row that names no currency takes the connection's,
 * whoever writes it: the install, or a person at the desk. A currency
 * somebody named is kept, a row that is there is never changed, and with no
 * currency on the connection the app's default stands.
 */
import { connectionsRepo } from '@adminium/meta';
import type { Manifest } from '@adminium/manifest';
import { afterEach, describe, expect, it } from 'vitest';

import { paidInSettings } from '../src/apps/manifest-rules.js';
import type { WriteContext } from '../src/crud/write-context.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { normalizeWriteValue } from '../src/crud/write-values.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { addOnHarness, appManifest, ENGINES, type Harness } from './app-add-ons.helpers.js';

type Doc = Record<string, unknown>;
const DESK: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: 'usr_ivy', label: 'Ivy' }, request: null };
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });

/** A shop whose orders are paid in the currency of its settings row, "USD" by the column's own default. */
function shop(version: string, currency: Doc = { setting: { table: 'settings', column: 'currency' } }, seeds: Doc[] = [{ table: 'settings', rows: [{ name: 'Shop' }] }], rules: Doc = {}): Doc {
  return appManifest('shop', {
    name: 'Shop',
    version,
    compatibility: { minAdminiumVersion: '0.3.60', engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      prefixed: true,
      tables: [
        // `shown_in` is a currency too, and nothing is paid in it: its default stands.
        { ref: 'settings', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'currency', type: 'text', maxLength: 3, default: 'USD', ...rules }, { ref: 'shown_in', type: 'text', maxLength: 3, default: 'USD' }] },
        { ref: 'orders', columns: [id, { ref: 'number', type: 'text', maxLength: 40 }, money('total'), money('balance')] },
        { ref: 'order_payments', columns: [id, { ref: 'order_id', type: 'fk', references: 'orders' }, money('amount'), { ref: 'paid_on', type: 'date', nullable: true }, { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }] },
      ],
    },
    pages: [{ ref: 'shop-orders', template: 'page-crud', title: { key: 's.orders', fallback: 'Orders' }, nav: { group: 'manifest:shop', icon: 'list', order: 1 }, bindings: { main: 'orders' } }],
    seeds,
    payments: {
      payables: [{ table: 'orders', label: 'number', amount: { column: 'total' }, currency, due: { column: 'balance' }, payments: { kind: 'table', table: 'order_payments', link: 'order_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { card: 'online' } }, reference: 'payment_ref' } }],
    },
  });
}

describe('the settings an app is paid in', () => {
  it('are the columns its payables and its memberships name, once each; none for a fixed currency, a row’s own, or an add-on', () => {
    const setting = { setting: { table: 'settings', column: 'currency' } };
    const of = (doc: Doc) => [...paidInSettings({ kind: 'app', ...doc } as unknown as Manifest)];
    expect(of({ payments: { payables: [{ currency: setting }, { currency: setting }] }, memberships: [{ plans: { currency: setting } }] })).toEqual(['settings.currency']);
    expect(of({ memberships: [{ plans: { currency: { setting: { table: 'club', column: 'money' } } } }] })).toEqual(['club.money']);
    expect(of({ payments: { payables: [{ currency: { fixed: 'EUR' } }, { currency: { column: 'paid_in' } }] } })).toEqual([]);
    expect(of({})).toEqual([]);
    expect(of({ kind: 'add-on', payments: { payables: [{ currency: setting }] } })).toEqual([]);
  });
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`the currency a new settings row is paid in [${dialect}]`, () => {
    let h: Harness | null = null;
    afterEach(async () => {
      await h?.close();
      h = null;
    });
    const connection = (currency: string | null) => connectionsRepo(h!.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v } as never).update(h!.connectionId, { currency } as never);
    const open = async (currency: string | null, doc: Doc) => {
      h = await addOnHarness(dialect, { unbuiltWords: {} });
      await connection(currency);
      await h.stageApp(doc);
      const installed = await h.install('shop', '1.0.0');
      expect(installed.statusCode, installed.body).toBe(200);
    };
    const rows = async () => (await h!.rows('SELECT name, currency, shown_in FROM shop_settings ORDER BY id')).map((row) => [row['name'], row['currency'], row['shown_in']]);
    const add = async (values: Doc) => {
      const view = await loadSnapshotView(h!.meta, h!.connectionId, { lists: true });
      const { db, dialect: engine } = await h!.manager.data(h!.connectionId);
      const table = view.table(view.model.tables.find((one) => one.name === 'shop_settings')!.id);
      await createWriteService({ ...writeStores(h!.meta) }).create({
        target: { connectionId: h!.connectionId, view, table, db, dialect: engine, timezone: 'UTC' },
        values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, normalizeWriteValue(table.columns.get(name)!, value)])),
        context: DESK,
        announce: async () => {},
      });
    };

    it('the install’s own row and one a person makes take the connection’s; a currency they named is kept, and so is another column’s default', async () => {
      await open('GBP', shop('1.0.0'));
      await add({ name: 'By hand' });
      await add({ name: 'Named', currency: 'EUR' });
      expect(await rows()).toEqual([['Shop', 'GBP', 'USD'], ['By hand', 'GBP', 'USD'], ['Named', 'EUR', 'USD']]);
    }, 240_000);

    it('a currency the app’s own first row names is kept', async () => {
      await open('GBP', shop('1.0.0', undefined, [{ table: 'settings', rows: [{ name: 'Shop', currency: 'JPY' }] }]));
      expect(await rows()).toEqual([['Shop', 'JPY', 'USD']]);
    }, 240_000);

    it('a connection with none leaves the app’s default, and an app paid in a fixed currency keeps its column’s', async () => {
      await open(null, shop('1.0.0'));
      expect(await rows()).toEqual([['Shop', 'USD', 'USD']]);
      await h!.close();
      await open('GBP', shop('1.0.0', { fixed: 'USD' }));
      expect(await rows()).toEqual([['Shop', 'USD', 'USD']]);
    }, 240_000);

    it('a column that takes some currencies only keeps its own default: the connection’s may be none of them', async () => {
      await open('GBP', shop('1.0.0', undefined, undefined, { rules: { options: { values: [{ value: 'USD' }, { value: 'EUR' }] } } }));
      expect(await rows()).toEqual([['Shop', 'USD', 'USD']]);
    }, 240_000);

    it('an update changes no row that is there: only the next one takes the connection’s', async () => {
      // The version before is paid in a fixed currency, so its install stored no such rule, as one made before it existed.
      await open('GBP', shop('1.0.0', { fixed: 'USD' }));
      await h!.stageApp(shop('1.1.0'));
      const updated = await h!.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
      expect(updated.statusCode, updated.body).toBe(200);
      expect(await rows()).toEqual([['Shop', 'USD', 'USD']]);
      await add({ name: 'Second' });
      expect(await rows()).toEqual([['Shop', 'USD', 'USD'], ['Second', 'GBP', 'USD']]);
    }, 240_000);
  });
}
