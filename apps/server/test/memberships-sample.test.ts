// SPDX-License-Identifier: MIT
/**
 * A sample's members recorded as Adminium's own (plan 92 LA28,
 * `sampleData.memberships`), through the real installer and "Add sample
 * data" on every engine: each sample member row becomes a test membership as
 * it reads (customer, plan, status, paid-through day), with the sample's
 * period rows that name it as its periods; a row that does not read is left
 * and told; "Remove sample data" ends them. Without the word, nothing is
 * recorded.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo, type Membership } from '@adminium/meta';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { app, entry, periodPayable, type Doc } from '../../../packages/manifest/test/memberships-fixture.js';
import { createAppStore } from '../src/apps/store.js';
import { createSampleDataService, findSampleApp } from '../src/apps/sample-data.js';
import type { FileStore } from '../src/files/store.js';
import { endRemovedTestMembers, recordSampleMembers, recordWaitingSampleMembers } from '../src/memberships/sample.js';
import { withdrawUntil } from '../src/memberships/terms.js';
import { createPayableSources } from '../src/payments/payables.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';

// The words install here as they will once the release runs them.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const memoryFiles = { write: async () => ({ storageKey: 'x', sizeBytes: 0, sha256: '', destinationId: null, storage: 'memory' }) } as unknown as FileStore;

const BUNDLE = {
  format: 'adminium.sample/1',
  app: 'studio',
  tables: [
    { ref: 'customers', rows: [{ '@label': 'mia', id: 1, name: 'Mia', email: 'mia@sample.invalid' }, { '@label': 'noor', id: 2, name: 'Noor', email: 'noor@sample.invalid' }, { '@label': 'olu', id: 3, name: 'Olu', email: 'olu@sample.invalid' }] },
    { ref: 'membership_plans', rows: [{ '@label': 'monthly', id: 7, name: 'Monthly', price: '30.00', period: 'month', period_count: 1, active: true }] },
    {
      ref: 'memberships',
      rows: [
        { '@label': 'mia-m', id: 11, customer_id: { '@ref': 'mia' }, email: 'mia@sample.invalid', plan_id: { '@ref': 'monthly' }, status: 'active', paid_through: '2026-12-31', way: 'link' },
        // Joined months before the sample was added; and a sign-up still open.
        { '@label': 'noor-m', id: 13, customer_id: { '@ref': 'noor' }, email: 'noor@sample.invalid', plan_id: { '@ref': 'monthly' }, status: 'active', paid_through: { '@day': 10 }, way: 'link', legal_version: '1', terms_accepted_at: { '@day': -200, '@time': '10:00' }, early_start: true },
        { '@label': 'olu-m', id: 14, customer_id: { '@ref': 'olu' }, email: 'olu@sample.invalid', plan_id: { '@ref': 'monthly' }, status: 'pending', way: 'link', legal_version: '1', terms_accepted_at: { '@day': -200, '@time': '10:00' }, early_start: true },
        // A second member row for the same customer: she holds one there already, so it is left, and told.
        { '@label': 'mia-again', id: 12, customer_id: { '@ref': 'mia' }, email: 'mia@sample.invalid', plan_id: { '@ref': 'monthly' }, status: 'active', paid_through: null, way: 'link' },
      ],
    },
    {
      ref: 'membership_periods',
      rows: [{ '@label': 'mia-p1', id: 21, membership_id: { '@ref': 'mia-m' }, kind: 'period', starts_on: '2026-12-01', ends_on: '2026-12-31', amount: '30.00', due: '30.00', state: 'paid' }],
    },
  ],
};

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`sample memberships on ${dialect}`, () => {
    const harnesses: InvoicingHarness[] = [];
    afterAll(async () => {
      for (const h of harnesses) await h.close();
    });

    /** `setting`: the plans are sold in the app's own currency, a column of its settings row that says EUR by itself; `named`: the sample's row names one. */
    const install = async (memberships: boolean, setting = false, named: { currency?: string } = {}) => {
      const currency = { setting: { table: 'settings', column: 'currency' } };
      const doc = app(setting ? [entry({ plans: { ...(entry()['plans'] as Doc), currency } })] : undefined, {
        ...(setting ? { payments: { payables: [periodPayable({ currency })] } } : {}), compatibility: { minAdminiumVersion: WORD_FLOORS['sampleData.memberships'] }, sampleData: { file: 'seeds/studio.sample.json', ...(memberships ? { memberships: true } : {}) } });
      if (setting) (doc['requiredSchema'] as { tables: Doc[] }).tables.push({ ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'currency', type: 'text', maxLength: 3, nullable: true, default: 'EUR' }] });
      const bundle = setting ? { ...BUNDLE, tables: [{ ref: 'settings', rows: [{ '@onlyIfEmpty': true, name: 'Sample Studio', ...named }] }, ...BUNDLE.tables] } : BUNDLE;
      const h = await installInvoicing(dialect, doc, undefined, { 'seeds/studio.sample.json': JSON.stringify(bundle) });
      harnesses.push(h);
      const told: string[] = [];
      const deps = {
        meta: h.meta,
        sources: createPayableSources({ meta: h.meta, manager: h.manager }),
        subscriptionFor: async () => ({ ok: false as const, code: 'NOT_INSTALLED' as const, message: 'no' }),
        enqueue: async () => undefined,
        warn: (_fields: Record<string, unknown>, message: string) => told.push(message),
      };
      const service = createSampleDataService({
        meta: h.meta,
        manager: h.manager,
        store: createAppStore({ dataDir: h.dataDir }),
        files: memoryFiles,
        onRowsAdded: async (connectionId, manifest, rows) => void (await recordSampleMembers(deps as never, connectionId, manifest, rows)),
        onRowsRemoved: async (connectionId, rows) => void (await endRemovedTestMembers(deps as never, connectionId, rows)),
      });
      const setCurrency = async (currency: string | null) => void (await h.meta.db.updateTable('adminium_connections').set({ currency }).where('id', '=', h.connectionId).execute());
      const sampleApp = (await findSampleApp(h.meta, 'studio'))!;
      const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
      const name = { connectionId: h.connectionId, appKey: 'studio', membersTable: tables.find((one) => one.name === 'memberships')!.id };
      return {
        h,
        told,
        setCurrency,
        /** What a currency set on the database, and the hourly job, ask. */
        waiting: () => recordWaitingSampleMembers({ ...deps, manifestOf: async () => sampleApp.manifest } as never, h.connectionId),
        add: () => service.add(sampleApp, { locale: 'en-US', userId: null, userLabel: 'test', now: Date.now() }),
        remove: () => service.remove(sampleApp, { keepChanged: false, userId: null, userLabel: 'test' }),
        held: async (customer: string): Promise<Membership[]> => membershipsRepo(h.meta).forCustomer(name, customer),
      };
    };

    it("records the sample's members as Adminium's own, and ends them with the sample", async () => {
      const s = await install(true);
      await s.setCurrency('EUR');
      await s.add();
      const [mia] = await s.held('1');
      expect(mia).toMatchObject({ mode: 'test', status: 'active', way: 'link', planKey: '7', memberKey: '11', priceAmount: '30.00', currency: 'EUR' });
      // Paid through the last day the row says: to the start of the day after it, on the venue's calendar.
      const near = (at: number, day: string) => Math.abs(at - Date.parse(`${day}T00:00:00Z`)) <= 14 * 3_600_000;
      expect(near(mia!.paidThrough!, '2027-01-01')).toBe(true);
      const periods = await membershipsRepo(s.h.meta).periodsOf(mia!.id);
      expect(periods).toHaveLength(1);
      expect(periods[0]).toMatchObject({ kind: 'period', state: 'paid', amount: '30.00', periodKey: '21' });
      expect(near(periods[0]!.startsAt, '2026-12-01')).toBe(true);
      expect(near(periods[0]!.endsAt, '2027-01-01')).toBe(true);
      // Mia's second row: she holds one there already, so it is left, and told.
      expect(await s.held('1')).toHaveLength(1);
      expect(s.told.some((line) => line.includes('holds a membership there already'))).toBe(true);

      // Made when the row says she joined, so the 14 days to withdraw are long over: never the day the sample was added.
      const day = 86_400_000;
      const [noor] = await s.held('2');
      expect(noor).toMatchObject({ status: 'active' });
      expect(Math.abs(Date.now() - 200 * day - noor!.createdAt)).toBeLessThan(2 * day);
      expect(withdrawUntil(noor!)).toBeLessThan(Date.now());
      // A row that does not say when: the first day of its first period.
      expect(near(mia!.createdAt, '2026-12-01')).toBe(true);
      // A sign-up still open is one made now, or the daily pass would end it as left behind.
      const [olu] = await s.held('3');
      expect(olu).toMatchObject({ status: 'pending' });
      expect(Date.now() - olu!.createdAt).toBeLessThan(day);

      await s.remove();
      expect((await s.held('1'))[0]).toMatchObject({ status: 'ended' });
    }, 240_000);

    it("records them in the app's own currency: the one its settings row names, whatever the database's is; else the database's, or the app's default when it has none", async () => {
      for (const [database, named, sold] of [[null, {}, 'EUR'], ['USD', { currency: 'EUR' }, 'EUR'], ['USD', {}, 'USD']] as const) {
        const s = await install(true, true, named);
        await s.setCurrency(database);
        await s.add();
        const held = await s.held('1');
        expect(held).toHaveLength(1);
        expect(held[0]).toMatchObject({ mode: 'test', status: 'active', priceAmount: '30.00', currency: sold });
        expect((await membershipsRepo(s.h.meta).periodsOf(held[0]!.id)).map((one) => one.currency)).toEqual([sold]);
        expect(s.told.filter((line) => !line.includes('holds a membership there already'))).toEqual([]);
      }
    }, 240_000);

    it("lets them wait, told once, where the app sells in the database's currency and none is set, and records them when it is", async () => {
      const s = await install(true);
      await s.add();
      expect(await s.held('1')).toEqual([]);
      expect(s.told).toEqual(['memberships: the sample members wait to be recorded: no currency is set']);
      // Still none: nothing is recorded, and no currency is made up.
      expect(await s.waiting()).toBe(0);
      // A real member's row is nobody's sample: never recorded.
      const { db } = await s.h.manager.data(s.h.connectionId);
      await db.insertInto('customers' as never).values({ id: 90, name: 'Ruth', email: 'ruth@sample.invalid' } as never).execute();
      await db.insertInto('memberships' as never).values({ id: 90, customer_id: 90, email: 'ruth@sample.invalid', plan_id: 7, status: 'active', way: 'link' } as never).execute();
      await s.setCurrency('CHF');
      expect(await s.waiting()).toBe(3);
      const [mia] = await s.held('1');
      expect(mia).toMatchObject({ mode: 'test', status: 'active', priceAmount: '30.00', currency: 'CHF' });
      expect(await membershipsRepo(s.h.meta).periodsOf(mia!.id)).toHaveLength(1);
      expect(await s.held('90')).toEqual([]);
      // Once is enough, and an ended one is not begun again.
      expect(await s.waiting()).toBe(0);
      await s.remove();
      expect((await s.held('1'))[0]).toMatchObject({ status: 'ended' });
      expect(await s.waiting()).toBe(0);
      expect(await s.held('1')).toHaveLength(1);
    }, 240_000);

    it('records nothing without the word', async () => {
      const s = await install(false);
      await s.add();
      expect(await s.held('1')).toEqual([]);
    }, 240_000);
  });
}
