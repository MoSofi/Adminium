// SPDX-License-Identifier: MIT
/**
 * Wave 0076: the same app or add-on once per database, on every available
 * dialect, over a store that already holds installs.
 *
 * - Every existing install gets its scope (its connection; a table-less
 *   add-on its host's; a payment provider `server`) and owns the bare
 *   addresses (`instance_slug = ''`).
 * - The key is unique per scope and per slug, and a NULL connection cannot
 *   slip past either (NULLs are distinct in a unique key on all three).
 * - `manifests` is NOT rebuilt: the attachments, credentials and outboxes
 *   that hang off it by FK are all still there afterwards.
 * - Settings, outboxes and app roles move to the install id; settings of a
 *   key with no install are dropped; uninstalling one install takes only
 *   its own.
 * - Attachments name their host install; one joining two databases is
 *   flagged.
 * - What an install made carries its id.
 * - A run that stops between any two of its steps is finished by the next:
 *   on MySQL every step before the stop stays, and each step asks first.
 */
import type { KyselyPlugin, RootOperationNode } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { up as up0076 } from '../src/migrations/0076_installs_per_database.js';
import { ALL_MIGRATIONS, addOnSettingsRepo, connectionsRepo, appOutboxesRepo, applyMigrations, manifestsRepo, newId, rolesRepo, type MetaDb } from '../src/index.js';
import { writeBool } from '../src/repos/util.js';
import { shape, TEST_DIALECTS, type PreparedDb, type TestDb } from './helpers/db.js';

const T0 = 1_760_000_000_000;
const PRE = ALL_MIGRATIONS.filter((m) => m.name < '0076_installs_per_database');
const WAVE = ALL_MIGRATIONS.find((m) => m.name === '0076_installs_per_database')!;
const crypto = { encrypt: (v: string) => v, decrypt: (v: string) => v };

// The store as 0075 left it: rows written straight, in the old shapes.
type Raw = { insertInto: (table: string) => { values: (row: Record<string, unknown>) => { execute: () => Promise<unknown> } } };
const raw = (meta: MetaDb) => meta.db as unknown as Raw;

async function seed(meta: MetaDb) {
  const db = raw(meta);
  const connection = async (name: string) =>
    (await connectionsRepo(meta, crypto).create({ name, engine: 'postgres', introspectDsn: `postgres://ro@db.internal:5432/${name}` })).id;
  const fernhill = await connection('fernhill');
  const kiln = await connection('kiln');
  const manifest = async (key: string, kind: 'app' | 'add-on', connectionId: string | null, document: Record<string, unknown>) => {
    const id = newId('mft');
    await db
      .insertInto('adminium_manifests')
      .values({
        id,
        manifestKey: key,
        version: '1.0.0',
        source: 'file',
        manifest: JSON.stringify({ key, ...document }),
        connectionId,
        status: 'installed',
        kind,
        installedAt: T0,
        updatedAt: T0,
      })
      .execute();
    return id;
  };
  const pos = await manifest('pos', 'app', fernhill, {});
  const invoices = await manifest('invoices', 'add-on', null, { addOn: { attaches: [{ app: '*' }] } });
  const stripe = await manifest('payments-stripe', 'add-on', null, { addOn: { provides: [{ contract: 'payment-provider', version: 1 }] } });
  const declared = await manifest('labels', 'add-on', null, { addOn: { scope: 'server' } });
  const design = await manifest('design', 'add-on', kiln, {});
  const attach = async (manifestId: string, attachedTo: string) =>
    db.insertInto('adminium_manifest_attachments').values({ id: newId('mat'), manifestId, attachedTo, disabledAt: null, createdAt: T0 }).execute();
  await attach(invoices, 'pos');
  await attach(design, 'pos');
  await attach(stripe, 'pos');
  await attach(invoices, 'not-installed');
  await db
    .insertInto('adminium_add_on_credentials')
    .values({ id: newId('aoc'), manifestId: stripe, kind: 'api-key', payload: 'enc', expiresAt: null, scopes: null, createdAt: T0, updatedAt: T0 })
    .execute();
  await db.insertInto('adminium_add_on_settings').values({ addOnKey: 'invoices', values: JSON.stringify({ business_name: 'Fernhill Coffee' }), updatedBy: null, updatedAt: T0 }).execute();
  await db.insertInto('adminium_add_on_settings').values({ addOnKey: 'ghost', values: JSON.stringify({ a: 1 }), updatedBy: null, updatedAt: T0 }).execute();
  await db
    .insertInto('adminium_app_outboxes')
    .values({ id: newId('aob'), appKey: 'pos', manifestId: pos, connectionId: fernhill, definition: '{}', scannedAt: null, createdAt: T0, updatedAt: T0 })
    .execute();
  const roleId = newId('role');
  await db
    .insertInto('adminium_roles')
    .values({ id: roleId, slug: 'pos-cashier', name: 'Cashier', description: null, isBuiltin: writeBool(meta, false), createdAt: T0, updatedAt: T0, appKey: 'pos', screensOnly: writeBool(meta, false) })
    .execute();
  await db
    .insertInto('adminium_automations')
    .values({ id: newId('auto'), connectionId: fernhill, name: 'Reminder', description: null, enabled: writeBool(meta, false), trigger: '{"kind":"manual"}', graph: '{"nodes":[]}', createdAt: T0, updatedAt: T0, managedBy: 'pos' })
    .execute();
  return { fernhill, kiln, pos, invoices, stripe, declared, design, roleId };
}

/** What the wave leaves, checked the same after one clean run and after a run that stopped and was run again. */
async function expectUpgraded(meta: MetaDb, s: Awaited<ReturnType<typeof seed>>): Promise<void> {
  const rows = await meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'scopeKey', 'instanceSlug']).execute();
  const scope = Object.fromEntries(rows.map((row) => [row.manifestKey, row.scopeKey]));
  expect(scope).toEqual({ pos: s.fernhill, invoices: s.fernhill, 'payments-stripe': 'server', labels: 'server', design: s.kiln });
  expect(rows.every((row) => row.instanceSlug === '')).toBe(true);

  // Trap 9: the FK children of manifests are all still there.
  expect(await meta.db.selectFrom('adminium_manifest_attachments').selectAll().execute()).toHaveLength(4);
  expect(await meta.db.selectFrom('adminium_add_on_credentials').selectAll().execute()).toHaveLength(1);
  expect(await meta.db.selectFrom('adminium_app_outboxes').selectAll().execute()).toHaveLength(1);

  const links = await meta.db.selectFrom('adminium_manifest_attachments').select(['manifestId', 'attachedTo', 'hostInstall', 'flag']).execute();
  const link = (manifestId: string, to = 'pos') => links.find((one) => one.manifestId === manifestId && one.attachedTo === to);
  expect(link(s.invoices)).toMatchObject({ hostInstall: s.pos, flag: null });
  expect(link(s.stripe)).toMatchObject({ hostInstall: s.pos, flag: null });
  // Design keeps its tables on kiln and is attached to Fernhill's Point of Sale.
  expect(link(s.design)).toMatchObject({ hostInstall: s.pos, flag: 'crosses' });
  expect(link(s.invoices, 'not-installed')).toMatchObject({ hostInstall: '', flag: null });

  expect((await meta.db.selectFrom('adminium_roles').select('manifestId').where('id', '=', s.roleId).executeTakeFirstOrThrow()).manifestId).toBe(s.pos);
  expect((await meta.db.selectFrom('adminium_automations').select('installId').executeTakeFirstOrThrow()).installId).toBe(s.pos);
  expect(await addOnSettingsRepo(meta).valuesForInstall(s.invoices)).toEqual({ business_name: 'Fernhill Coffee' });
  expect(await meta.db.selectFrom('adminium_add_on_settings').select('addOnKey').execute()).toEqual([{ addOnKey: 'invoices' }]);
}

/** A statement that changes the schema or the rows: what a stop can fall between. The wave's own questions are reads. */
function isStep(node: RootOperationNode): boolean {
  if (node.kind === 'RawNode') return !node.sqlFragments.join('').trimStart().toLowerCase().startsWith('select');
  return ['AlterTableNode', 'CreateIndexNode', 'DropIndexNode', 'CreateTableNode', 'DropTableNode'].includes(node.kind);
}

/** The wave, stopped before its step `at + 1` (the database went away), counting the steps it got to. */
function stoppedAt(at: number) {
  let steps = 0;
  const plugin: KyselyPlugin = {
    transformQuery({ node }) {
      if (isStep(node)) {
        steps += 1;
        if (steps > at) throw new Error(`stopped before step ${String(steps)}`);
      }
      return node;
    },
    transformResult: async ({ result }) => result,
  };
  return {
    migration: { name: '0076_installs_per_database', up: (db: Parameters<typeof up0076>[0], c: Parameters<typeof up0076>[1]) => up0076(db.withPlugin(plugin), c) },
    steps: () => steps,
  };
}

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0076_installs_per_database [${dialect.name}]`, () => {
    let t: TestDb;
    /** The store as 0075 left it, climbed to once: each test, and each stop, starts from a copy. */
    let before: PreparedDb;
    beforeAll(async () => {
      before = await dialect.prepare((meta) => applyMigrations(meta.db, { dialect: meta.dialect, migrations: PRE }));
    });
    afterAll(async () => {
      await before?.destroy();
    });
    beforeEach(async () => {
      t = await before.copy();
    });
    afterEach(async () => {
      await t.destroy();
    });
    const upgrade = () => applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });

    it('gives every existing install its scope and the bare addresses, and never rebuilds manifests', async () => {
      const s = await seed(t.meta);
      await upgrade();
      await expectUpgraded(t.meta, s);
    });

    it('is finished by the next run after a stop between any two of its steps', async () => {
      // How many steps a whole run takes on this engine, counted on this store.
      const counted = stoppedAt(Number.POSITIVE_INFINITY);
      const s = await seed(t.meta);
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: [...PRE, counted.migration] });
      await expectUpgraded(t.meta, s);
      const total = counted.steps();
      const whole = await shape(t.meta);
      expect(total).toBeGreaterThan(20);

      for (let at = 1; at < total; at += 1) {
        const fresh = await before.copy();
        try {
          const ids = await seed(fresh.meta);
          const stop = stoppedAt(at);
          await expect(applyMigrations(fresh.meta.db, { dialect: fresh.meta.dialect, migrations: [...PRE, stop.migration] }), `stop at ${String(at)}`).rejects.toThrow(`stopped before step ${String(at + 1)}`);
          // Run again, as the next start of the server does: the wave finishes. The waves after it start from what it left,
          // the same after any stop, so they follow one stop in the middle and not every one.
          const followed = at === Math.floor(total / 2);
          const resumed = await applyMigrations(fresh.meta.db, { dialect: fresh.meta.dialect, migrations: followed ? ALL_MIGRATIONS : [...PRE, WAVE] });
          expect(resumed.applied[0], `stop at ${String(at)}`).toBe(WAVE.name);
          expect(await shape(fresh.meta), `stop at ${String(at)}`).toEqual(followed ? expect.anything() : whole);
          await expectUpgraded(fresh.meta, ids);
        } finally {
          await fresh.destroy();
        }
      }
    }, 300_000);

    it('keys a key once per database and once per address, and a NULL connection cannot slip past', async () => {
      const s = await seed(t.meta);
      await upgrade();
      const repo = manifestsRepo(t.meta, crypto);
      const base = { manifestKey: 'pos', version: '1.0.0', kind: 'app' as const, source: 'file', document: {} };
      await expect(repo.install({ ...base, connectionId: s.fernhill, scopeKey: s.fernhill, instanceSlug: 'again' })).rejects.toThrow();
      await expect(repo.install({ ...base, connectionId: s.kiln, scopeKey: s.kiln })).rejects.toThrow();
      const kiln = await repo.install({ ...base, connectionId: s.kiln, scopeKey: s.kiln, instanceSlug: 'kiln' });
      expect((await repo.listByKey('pos')).map((m) => m.row.id)).toEqual([s.pos, kiln.row.id]);
      // A second server-wide row of a payment provider.
      await expect(repo.install({ ...base, manifestKey: 'payments-stripe', kind: 'add-on', scopeKey: 'server', instanceSlug: 'two' })).rejects.toThrow();
    });

    it('moves settings, outboxes and roles to the install, and one uninstall takes only its own', async () => {
      const s = await seed(t.meta);
      await upgrade();
      const settings = addOnSettingsRepo(t.meta);
      expect(await settings.valuesForInstall(s.invoices)).toEqual({ business_name: 'Fernhill Coffee' });
      // A key with no install had settings nobody could reach: dropped.
      expect(await t.meta.db.selectFrom('adminium_add_on_settings').select('addOnKey').execute()).toEqual([{ addOnKey: 'invoices' }]);

      const repo = manifestsRepo(t.meta, crypto);
      const kilnInvoices = await repo.install({ manifestKey: 'invoices', version: '1.0.0', kind: 'add-on', source: 'file', document: {}, scopeKey: s.kiln, instanceSlug: 'kiln' });
      await settings.patch({ manifestId: kilnInvoices.row.id, addOnKey: 'invoices' }, { business_name: 'Kiln Street Pottery' }, [{ key: 'business_name' }]);

      const kilnPos = await repo.install({ manifestKey: 'pos', version: '1.0.0', kind: 'app', source: 'file', document: {}, connectionId: s.kiln, scopeKey: s.kiln, instanceSlug: 'kiln' });
      const outboxes = appOutboxesRepo(t.meta);
      await outboxes.put({ appKey: 'pos', manifestId: kilnPos.row.id, connectionId: s.kiln, definition: '{"kiln":1}' });
      expect((await outboxes.list()).map((row) => row.manifestId).sort()).toEqual([s.pos, kilnPos.row.id].sort());
      const roles = rolesRepo(t.meta);
      await roles.create({ slug: 'pos-kiln-cashier', name: 'Cashier · kiln', appKey: 'pos', manifestId: kilnPos.row.id });

      await repo.uninstall(kilnInvoices.row.id);
      await repo.uninstall(kilnPos.row.id);
      expect(await settings.valuesForInstall(s.invoices)).toEqual({ business_name: 'Fernhill Coffee' });
      expect(await settings.valuesForInstall(kilnInvoices.row.id)).toEqual({});
      expect((await outboxes.list()).map((row) => row.manifestId)).toEqual([s.pos]);
      expect((await roles.listForInstall(s.pos)).map((role) => role.slug)).toEqual(['pos-cashier']);
      // The other install's role loses only its link.
      expect((await roles.findBySlug('pos-kiln-cashier'))?.manifestId).toBeNull();
    });
  });
}
