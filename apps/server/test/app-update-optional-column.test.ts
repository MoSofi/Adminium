// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An update that makes a column of the app's own table optional, on every
 * engine. Version 1 keeps an order's email NOT NULL; version 2 lets it be
 * empty and asks for it only when the order is shipped (`requiredWhen`):
 *
 *  - the update's review lists the step (`drop-not-null`), the update
 *    completes, and the table takes an order with no email while the rule
 *    still asks one of a shipped order;
 *  - a version 2 that keeps the email required leaves the column NOT NULL,
 *    and nothing is listed;
 *  - an update that stopped at its rules before Adminium made such a column
 *    optional (its version recorded, the column still NOT NULL) finishes
 *    when it is run again, and its reply says what it made optional;
 *  - a NOT NULL the owner set on a column the installed version already let
 *    be empty is made optional too, and the review lists it: a condition
 *    cannot be kept on a column that is never empty.
 */
import { appUpdatesRepo, manifestsRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { packageTarball } from './app-bundle-helpers.js';
import { LEGS, installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';
import { dataRoutesOver } from './invoicing-routes.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function version(v: string, email: 'required' | 'optional' | 'plain'): Record<string, unknown> {
  return {
    ...invoicingManifest([
      {
        ref: 'orders',
        columns: [
          id,
          { ref: 'delivery', type: 'enum', enum: ['pickup', 'ship'], default: 'pickup' },
          email === 'required'
            ? { ref: 'email', type: 'text', maxLength: 254 }
            : email === 'plain'
              ? { ref: 'email', type: 'text', maxLength: 254, nullable: true }
              : { ref: 'email', type: 'text', maxLength: 254, nullable: true, rules: { requiredWhen: { column: 'delivery', in: ['ship'] } } },
        ],
      },
    ]),
    pages: [{ ref: 'studio-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
    version: v,
    compatibility: { minAdminiumVersion: '0.3.0', updatesFrom: '>=0.2.0' },
  };
}

describe.each(LEGS)('an update that makes a column optional — %s', (dialect, available) => {
  let h: InvoicingHarness | undefined;
  afterEach(async () => {
    await h?.close();
    h = undefined;
  });
  const stage = async (manifest: Record<string, unknown>) => {
    const tarball = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'staff/index.html': '<!doctype html><html></html>' });
    const staged = await h!.app.inject({
      method: 'POST',
      url: `/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`,
      headers: { 'content-type': 'application/octet-stream' },
      payload: Buffer.from(tarball),
    });
    expect(staged.statusCode, staged.body).toBe(200);
  };
  const plan = async (v: string) =>
    ((await h!.app.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'studio', version: v, connectionId: h!.connectionId } })).json() as {
      plan: { installable: boolean; tables: { ref: string; edits: Record<string, unknown>[]; stillRequired?: string[] }[] };
    }).plan;
  /** Whether the table takes an order with no email, written straight to the database. */
  const takesNoEmail = async (): Promise<boolean> =>
    h!.rows(`INSERT INTO ${h!.real('orders')} (delivery) VALUES ('pickup')`).then(
      () => true,
      () => false,
    );
  const ordersOf = (checked: Awaited<ReturnType<typeof plan>>) => checked.tables.find((t) => t.ref === 'orders')!;

  it.skipIf(!available)('lists the step, completes, and keeps asking a shipped order for its email', async () => {
    h = await installInvoicing(dialect, version('0.2.0', 'required'));
    await h.rows(`INSERT INTO ${h.real('orders')} (delivery, email) VALUES ('ship', 'old@shop.dev')`);
    expect(await takesNoEmail()).toBe(false);

    await stage(version('0.2.1', 'optional'));
    const checked = await plan('0.2.1');
    expect(checked.installable).toBe(true);
    expect(ordersOf(checked).edits).toEqual([{ kind: 'drop-not-null', column: 'email' }]);
    expect(ordersOf(checked).stillRequired ?? []).toEqual([]);
    const res = await h.app.inject({ method: 'POST', url: '/apps/studio/update' });
    expect(res.statusCode, res.body).toBe(200);

    expect(await takesNoEmail()).toBe(true);
    expect((await h.rows(`SELECT email FROM ${h.real('orders')} WHERE delivery = 'ship'`)).map((row) => row['email'])).toEqual(['old@shop.dev']);
    const routes = await dataRoutesOver(h, dialect);
    try {
      expect((await routes.post('orders', { values: { delivery: 'pickup' } })).statusCode).toBe(201);
      const shipped = await routes.post('orders', { values: { delivery: 'ship' } });
      expect(shipped.statusCode, shipped.body).toBe(422);
    } finally {
      await routes.close();
    }
    // The next update finds nothing to do to it.
    await stage(version('0.2.2', 'optional'));
    expect(ordersOf(await plan('0.2.2')).edits).toEqual([]);
  }, 120_000);

  it.skipIf(!available)('leaves the column NOT NULL when the new version keeps it required', async () => {
    h = await installInvoicing(dialect, version('0.2.0', 'required'));
    await stage(version('0.2.1', 'required'));
    expect(ordersOf(await plan('0.2.1')).edits).toEqual([]);
    const res = await h.app.inject({ method: 'POST', url: '/apps/studio/update' });
    expect(res.statusCode, res.body).toBe(200);
    expect(await takesNoEmail()).toBe(false);
  }, 120_000);

  it.skipIf(!available)('finishes an update that stopped at its rules with the column still NOT NULL', async () => {
    h = await installInvoicing(dialect, version('0.2.0', 'required'));
    await stage(version('0.2.1', 'optional'));
    // As an earlier server left it: version 0.2.1 recorded, its tables step done without the loosening, stopped at the rules.
    const row = await h.meta.db.selectFrom('adminium_manifests').select(['id']).where('manifestKey', '=', 'studio').executeTakeFirstOrThrow();
    await appUpdatesRepo(h.meta).begin({ manifestId: row.id, fromVersion: '0.2.0', toVersion: '0.2.1', fromTables: ['orders'] });
    await manifestsRepo(h.meta, {} as never).setVersion(row.id, { version: '0.2.1', document: version('0.2.1', 'optional') });
    await appUpdatesRepo(h.meta).stopped(row.id, 'pages');
    expect(await takesNoEmail()).toBe(false);

    const res = await h.app.inject({ method: 'POST', url: '/apps/studio/update' });
    expect(res.statusCode, res.body).toBe(200);
    // Said, as the update's review lists the step.
    expect((res.json() as { loosened?: string[] }).loosened).toEqual(['orders.email']);
    expect(await appUpdatesRepo(h.meta).find(row.id)).toBeNull();
    expect(await takesNoEmail()).toBe(true);
  }, 120_000);

  it.skipIf(!available)('lists making optional a column the owner tightened, which a condition cannot be kept on', async () => {
    // The table keeps the email NOT NULL; the installed version (0.2.0 as recorded) lets it be empty: the owner tightened it in Studio.
    h = await installInvoicing(dialect, version('0.2.0', 'required'));
    const row = await h.meta.db.selectFrom('adminium_manifests').select(['id']).where('manifestKey', '=', 'studio').executeTakeFirstOrThrow();
    await manifestsRepo(h.meta, {} as never).setVersion(row.id, { version: '0.2.0', document: version('0.2.0', 'plain') });
    await stage(version('0.2.1', 'optional'));
    // Kept NOT NULL, the condition would stop the update at its rules: the review says it is made optional.
    expect(ordersOf(await plan('0.2.1')).edits).toEqual([{ kind: 'drop-not-null', column: 'email' }]);
    const res = await h.app.inject({ method: 'POST', url: '/apps/studio/update' });
    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as { loosened?: string[] }).loosened).toBeUndefined();
    expect(await takesNoEmail()).toBe(true);
  }, 120_000);
});
