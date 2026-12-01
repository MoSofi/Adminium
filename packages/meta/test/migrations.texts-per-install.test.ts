// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0160: customers' texts belong to an install, on every available
 * dialect. A server with two installs of one app (a shop per database, each
 * its own business) upgrades so that the later install's roles, deliveries,
 * conversations and "replies read" switch carry its grant key (`shop~b`), and
 * the bare install's keep the bare key. The three columns hold a grant key of
 * the full permitted width, where PostgreSQL and MySQL refused 64+.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, connectionsRepo, manifestsRepo, permissionsRepo, rolesRepo } from '../src/index.js';
import { TEXT_APP_MAX } from '../src/migrations/0160_texts_per_install.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const PRE_0160 = ALL_MIGRATIONS.filter((m) => m.name < '0160_texts_per_install');
const crypto = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const shop = (scopeKey: string, instanceSlug: string) => ({ manifestKey: 'shop', version: '1.0.0', kind: 'app' as const, source: 'file', document: { kind: 'app', key: 'shop', version: '1.0.0' }, connectionId: scopeKey, scopeKey, instanceSlug });

type Raw = { insertInto: (table: string) => { values: (row: Record<string, unknown>) => { execute: () => Promise<unknown> } }; selectFrom: (table: string) => { selectAll: () => { orderBy: (column: string) => { execute: () => Promise<Record<string, unknown>[]> } } } };

const delivery = (id: string, aboutApp: string | null, reportTarget: unknown) => ({
  id,
  claimHash: `claim-${id}`,
  messageHash: `message-${id}`,
  textClass: 'service',
  state: 'sent',
  estimatedSegments: 1,
  encoding: 'gsm-7',
  version: 1,
  attempts: 1,
  reportTarget: reportTarget === null ? null : JSON.stringify(reportTarget),
  createdAt: T0,
  updatedAt: T0,
  aboutApp,
  aboutTemplate: null,
});

const thread = (id: string, phoneHash: string, appKey: string, recordConnection: string | null) => ({
  id,
  phoneHash,
  keyVersion: 1,
  appKey,
  recordConnection,
  recordTable: recordConnection === null ? null : 'shop_customers',
  recordKey: recordConnection === null ? null : '1',
  lastAt: T0,
  lastDirection: 'in',
  lastKind: 'text',
  unread: 1,
  createdAt: T0,
  updatedAt: T0,
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0160_texts_per_install [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
    });
    afterEach(async () => {
      await t.destroy();
    });

    it("moves a later install's grants, deliveries, conversations and switch to its grant key; the bare install's stay", async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: PRE_0160 });
      const connections = connectionsRepo(t.meta, crypto);
      const a = await connections.create({ name: 'A', engine: 'sqlite', introspectDsn: 'sqlite::memory:', dataDsn: 'sqlite::memory:' });
      const b = await connections.create({ name: 'B', engine: 'sqlite', introspectDsn: 'sqlite::memory:', dataDsn: 'sqlite::memory:' });
      const manifests = manifestsRepo(t.meta, crypto);
      const bare = await manifests.install(shop(a.id, ''), T0);
      const later = await manifests.install(shop(b.id, 'b'), T0);
      const roles = rolesRepo(t.meta);
      const ownerA = await roles.create({ slug: 'shop-owner', name: 'Owner', appKey: 'shop', manifestId: bare.row.id });
      const ownerB = await roles.create({ slug: 'shop-b-owner', name: 'Owner · b', appKey: 'shop', manifestId: later.row.id });
      const clerk = await roles.create({ slug: 'clerk', name: 'Clerk' });
      const permissions = permissionsRepo(t.meta);
      for (const role of [ownerA, ownerB, clerk]) {
        await permissions.grant(role.id, 'app', 'texts-reply/shop', { staff: true });
        await permissions.grant(role.id, 'app', 'shop', { staff: true });
      }
      await permissions.grant(ownerB.id, 'app', 'payments-refund/shop', { staff: true });

      const raw = t.meta.db as unknown as Raw;
      await raw.insertInto('adminium_text_deliveries').values(delivery('d-a', 'shop', { app: 'shop', connectionId: a.id, table: 'shop_outbox', pk: { id: 1 }, sentAt: T0 })).execute();
      await raw.insertInto('adminium_text_deliveries').values(delivery('d-b', 'shop', { app: 'shop', connectionId: b.id, table: 'shop_outbox', pk: { id: 1 }, sentAt: T0 })).execute();
      await raw.insertInto('adminium_text_deliveries').values(delivery('d-b2', 'shop', { app: 'shop', connectionId: b.id, table: 'shop_outbox', pk: { id: 2 }, sentAt: T0 })).execute();
      await raw.insertInto('adminium_text_deliveries').values(delivery('d-rule', 'shop', null)).execute();
      await raw.insertInto('adminium_text_deliveries').values(delivery('d-none', null, null)).execute();
      await raw.insertInto('adminium_text_threads').values(thread('t-a', 'h1', 'shop', a.id)).execute();
      await raw.insertInto('adminium_text_threads').values(thread('t-b', 'h2', 'shop', b.id)).execute();
      await raw.insertInto('adminium_text_threads').values(thread('t-in-b', 'h3', 'shop', null)).execute();
      await raw.insertInto('adminium_text_threads').values(thread('t-in-mixed', 'h4', 'shop', null)).execute();
      for (const [id, threadId, deliveryId] of [['m1', 't-in-b', 'd-b2'], ['m2', 't-in-mixed', 'd-b'], ['m3', 't-in-mixed', 'd-a']] as const) {
        await raw.insertInto('adminium_text_thread_messages').values({ id, threadId, direction: 'out', kind: 'app', deliveryId, at: T0, createdAt: T0 }).execute();
      }
      await raw.insertInto('adminium_text_reply_switches').values({ appKey: 'shop', replies: 'off', changedById: null, changedByLabel: 'Olga', changedAt: T0 }).execute();

      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });

      const refs = async (roleId: string) => (await permissions.listForRole(roleId)).map((row) => row.resourceRef).sort();
      expect(await refs(ownerA.id)).toEqual(['shop', 'texts-reply/shop']);
      expect(await refs(ownerB.id)).toEqual(['payments-refund/shop', 'shop', 'texts-reply/shop~b']);
      // A role made on the Team page names the bare install, as its grant always read.
      expect(await refs(clerk.id)).toEqual(['shop', 'texts-reply/shop']);

      const deliveries = await raw.selectFrom('adminium_text_deliveries').selectAll().orderBy('id').execute();
      expect(deliveries.map((row) => [row['id'], row['aboutApp']])).toEqual([
        ['d-a', 'shop'],
        ['d-b', 'shop~b'],
        ['d-b2', 'shop~b'],
        ['d-none', null],
        ['d-rule', 'shop'],
      ]);
      const threads = await raw.selectFrom('adminium_text_threads').selectAll().orderBy('id').execute();
      expect(threads.map((row) => [row['id'], row['appKey']])).toEqual([
        ['t-a', 'shop'],
        ['t-b', 'shop~b'],
        ['t-in-b', 'shop~b'],
        // Its messages name both installs: it stays with the bare one.
        ['t-in-mixed', 'shop'],
      ]);
      const switches = await raw.selectFrom('adminium_text_reply_switches').selectAll().orderBy('appKey').execute();
      expect(switches.map((row) => [row['appKey'], row['replies']])).toEqual([
        ['shop', 'off'],
        ['shop~b', 'off'],
      ]);
    });

    it('changes nothing on a server with one install of each app', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: PRE_0160 });
      const a = await connectionsRepo(t.meta, crypto).create({ name: 'A', engine: 'sqlite', introspectDsn: 'sqlite::memory:', dataDsn: 'sqlite::memory:' });
      const bare = await manifestsRepo(t.meta, crypto).install(shop(a.id, ''), T0);
      const owner = await rolesRepo(t.meta).create({ slug: 'shop-owner', name: 'Owner', appKey: 'shop', manifestId: bare.row.id });
      await permissionsRepo(t.meta).grant(owner.id, 'app', 'texts-read/shop', { staff: true });
      const raw = t.meta.db as unknown as Raw;
      await raw.insertInto('adminium_text_threads').values(thread('t-a', 'h1', 'shop', a.id)).execute();
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
      expect((await permissionsRepo(t.meta).listForRole(owner.id)).map((row) => row.resourceRef)).toEqual(['texts-read/shop']);
      expect((await raw.selectFrom('adminium_text_threads').selectAll().orderBy('id').execute()).map((row) => row['appKey'])).toEqual(['shop']);
    });

    it('holds a grant key of the full permitted width in each of the three columns', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
      // An 80-character key, `~` and a 32-character slug: 113, inside the bound.
      const wide = `${'k'.repeat(80)}~${'s'.repeat(32)}`;
      expect(wide.length).toBeLessThanOrEqual(TEXT_APP_MAX);
      const full = 'w'.repeat(TEXT_APP_MAX);
      const raw = t.meta.db as unknown as Raw;
      await raw.insertInto('adminium_text_deliveries').values(delivery('d-wide', full, null)).execute();
      await raw.insertInto('adminium_text_threads').values(thread('t-wide', 'h-wide', full, null)).execute();
      await raw.insertInto('adminium_text_reply_switches').values({ appKey: full, replies: 'on', changedById: null, changedByLabel: null, changedAt: T0 }).execute();
      expect((await raw.selectFrom('adminium_text_deliveries').selectAll().orderBy('id').execute())[0]!['aboutApp']).toBe(full);
      expect((await raw.selectFrom('adminium_text_threads').selectAll().orderBy('id').execute())[0]!['appKey']).toBe(full);
      expect((await raw.selectFrom('adminium_text_reply_switches').selectAll().orderBy('appKey').execute())[0]!['appKey']).toBe(full);
    });
  });
}
