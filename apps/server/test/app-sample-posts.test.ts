// SPDX-License-Identifier: MIT
/**
 * AN APP'S SAMPLE ROWS POST INTO AN ADD-ON'S LEDGER, WHERE THE ADD-ON LETS THEM.
 *
 * A sample row is written as history, so it hands nothing to a ledger: a
 * sample sale stands in the add-on's books with none of the rows a real one
 * makes, and a check comparing the two finds a difference that is not there.
 * An add-on whose action says `sample` lets the app's own sample rows post
 * into it once the app's rows for that add-on are in: the rule's `post`
 * phase, run by the write service, so the add-on's own code writes what it
 * writes and its checks hold. What it wrote is the app's sample: it leaves
 * with it, and adding again posts nothing twice.
 *
 * Here, with the test ledger: a shop's sample sales of beans count units off
 * an account its rows for the kit bring.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { loadDecider } from '../src/add-ons/decide.js';
import { createSampleDataService, findSampleApp, type SampleApp } from '../src/apps/sample-data.js';
import { keepAddOnInstalls } from '../src/apps/table-ref.js';
import { fetchByPk } from '../src/crud/records.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { createLedgerRuntime } from '../src/ledgers/registry.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { LEDGER_KIT_SERVER, ledgerKitFiles, ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, unknown>;
const KIT = 'ledger-kit';

let h: Harness | null = null;
afterEach(async () => {
  await h?.close();
  h = null;
});

/** The kit, whose `count` action lets an app's sample rows post into it — or not. */
function kit(sample: boolean) {
  const manifest = ledgerKitManifest() as Doc & { addOn: Doc & { ledgers: [Doc & { actions: Record<string, Doc> }] } };
  const units = manifest.addOn.ledgers[0];
  if (sample) {
    units.actions = { ...units.actions, count: { ...units.actions['count'], sample: true } };
    manifest['compatibility'] = { minAdminiumVersion: '0.4.2' };
  }
  return { manifest, files: ledgerKitFiles(manifest) };
}

const pk = { ref: 'id', type: 'int', role: 'pk' };

/** A shop whose sales count units off one of the kit's accounts, and whose sample brings an account and two sales of it. */
function shop(quantities: readonly string[], opts: { reserve?: boolean | undefined } = {}) {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.3.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'd' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.18' },
    pages: [{ ref: 'sales', template: 'page-crud', title: { key: 't', fallback: 'Sales' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'sales' } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    addOns: { suggests: [{ key: KIT, range: '>=1.0.0', reason: { 'en-US': 'Keeps units.' } }] },
    requiredSchema: {
      tables: [
        {
          ref: 'sales',
          postings: [
            {
              id: 'sale',
              into: { addOn: KIT, ledger: 'units', action: 'count' },
              // A rule that posts on a move, not on the create, is never run for a sample row.
              post: opts.reserve === true ? { on: { column: 'note', in: ['counted'] } } : { on: { create: true } },
              only: { column: 'account_id', set: true },
              map: { account: 'account_id', quantity: 'qty' },
            },
          ],
          columns: [
            pk,
            { ref: 'note', type: 'text', maxLength: 80, nullable: true },
            { ref: 'account_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: KIT, table: 'accounts' } } },
            { ref: 'qty', type: 'decimal', scale: 3, default: 1 },
          ],
        },
      ],
    },
    sampleData: { file: 'seeds/shop.sample.json', addOns: { [KIT]: { file: 'seeds/shop.kit.sample.json' } } },
  };
  const section = {
    tables: [
      { ref: 'accounts', rows: [{ '@label': 'beans', name: 'Beans', opening: '10.000' }] },
      { ref: 'sales', own: true, rows: quantities.map((qty, i) => ({ '@label': `sale-${String(i)}`, note: `Beans ${String(i)}`, account_id: { '@ref': 'beans' }, qty })) },
    ],
  };
  const files = {
    // The app's own file: a sale of nothing of the kit's, which no rule hands over.
    'seeds/shop.sample.json': JSON.stringify({ format: 'adminium.sample/1', app: 'shop', tables: [{ ref: 'sales', rows: [{ note: 'A gift card' }] }] }),
    'seeds/shop.kit.sample.json': JSON.stringify({ format: 'adminium.sample/1', app: 'shop', addOn: KIT, ...section }),
  };
  return { manifest, files };
}

const OPTS = { locale: 'en-US', userId: null, userLabel: 'test' };
const KEEP = { keepChanged: true, userId: null, userLabel: 'test' };

describe.each(LEGS)("an app's sample rows post into an add-on's ledger where it lets them — %s", (dialect, available) => {
  async function world(input: { sample?: boolean; quantities?: readonly string[]; reserve?: boolean; noWrites?: boolean } = {}) {
    const harness = await addOnHarness(dialect, { unbuiltWords: {} });
    const made = shop(input.quantities ?? ['3.000', '2.000'], { reserve: input.reserve });
    const theKit = kit(input.sample ?? true);
    await harness.stageAddOn(theKit.manifest, { files: theKit.files, bundled: true });
    await harness.stageApp(made.manifest, made.files);
    const installed = await harness.install('shop', '0.3.0', { addOns: [{ key: KIT, version: '1.0.0' }] });
    expect(installed.statusCode, installed.body).toBe(200);
    // The write service as the server wires it: the kept installs, the kit's real deciding file.
    const installs = keepAddOnInstalls(harness.meta, async () => parseDatabaseModel((await snapshotsRepo(harness.meta).latest(harness.connectionId))!.schema));
    const decider = loadDecider({ key: KIT, version: '1.0.0', path: 'dist/server.js', bytes: LEDGER_KIT_SERVER });
    const ledgers = createLedgerRuntime({
      installs: () => installs.current(),
      refresh: () => installs.fresh(),
      decider: (key) => (key === KIT ? decider : null),
      versionNow: async (key) => {
        const row = await harness.meta.db.selectFrom('adminium_manifests').select(['version', 'status']).where('manifestKey', '=', key).executeTakeFirst();
        return row === undefined ? null : { version: row.version, status: row.status };
      },
    });
    await installs.fresh();
    const writes = createWriteService({ ...writeStores(harness.meta), ledgers });
    const warned: string[] = [];
    const service = createSampleDataService({ ...harness.sampleData, storedRefs: async (connectionId) => (tableId) => installs.current()!.refOf(connectionId, tableId), ...(input.noWrites === true ? {} : { writes: () => writes }), warn: (_fields, message) => warned.push(message) });
    /** A sale moved to `counted`, which posts it: by the clock, or by a person. */
    const counts = async (note: string, who: 'clock' | 'person') => {
      const view = await loadSnapshotView(harness.meta, harness.connectionId);
      const handle = await harness.manager.data(harness.connectionId);
      const table = view.table([...view.model.tables].find((one) => one.name === 'sales')!.id);
      const [sale] = await harness.rows(`SELECT id FROM sales WHERE note = '${note}'`);
      const outcome = await writes.update({
        target: { connectionId: harness.connectionId, view, table, db: handle.db, dialect: handle.dialect },
        pk: { id: sale!['id'] },
        values: { note: 'counted' },
        load: async () => (await fetchByPk(handle.db, table, { id: sale!['id'] })) ?? null,
        context: { origin: who === 'clock' ? 'automation' : 'dashboard', hops: 0, actor: { kind: who === 'clock' ? 'system' : 'user', id: null, label: who }, request: null },
        announce: async () => {},
      });
      expect(outcome.postings).toHaveLength(1);
      return Number(sale!['id']);
    };
    return { harness, service, warned, counts, app: (await findSampleApp(harness.meta, 'shop'))! as SampleApp };
  }
  const count = async (harness: Harness, table: string, where = '1 = 1') => Number((await harness.rows(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`))[0]!['n']);
  const there = async (harness: Harness) => ({
    sales: await count(harness, 'sales'),
    accounts: await count(harness, 'ledger_kit_accounts'),
    entries: await count(harness, 'ledger_kit_entries'),
    receipts: await count(harness, 'ledger_kit_postings'),
  });
  const beans = async (harness: Harness) => {
    const rows = await harness.rows('SELECT opening, taken, balance FROM ledger_kit_accounts');
    return rows.length === 0 ? null : [Number(rows[0]!['opening']), Number(rows[0]!['taken']), Number(rows[0]!['balance'])];
  };

  it.runIf(available)("each sample sale posts as a real one would: the add-on's own code writes its entry and receipt, and the total is its own", async () => {
    const w = await world();
    h = w.harness;
    const added = await w.service.add(w.app, OPTS);
    expect(added.counts).toEqual({ sales: 3, [`${KIT}:accounts`]: 1, [`${KIT}:postings`]: 2, [`${KIT}:entries`]: 2 });
    expect(await there(h)).toEqual({ sales: 3, accounts: 1, entries: 2, receipts: 2 });
    // Written by the add-on's code from the sale, each on its own receipt: nothing typed by the sample.
    expect(await count(h, 'ledger_kit_entries', 'receipt_id IS NOT NULL')).toBe(2);
    expect((await h.rows('SELECT amount FROM ledger_kit_entries ORDER BY amount')).map((row) => Number(row['amount']))).toEqual([2, 3]);
    // Ten opened, five counted off: the total the ledger keeps, worked out as a real sale's would be.
    expect(await beans(h)).toEqual([10, 5, 5]);
    // The sale of nothing of the kit's is handed to nobody (its rule's `only`): two receipts for three sales.
    const listed = (await w.service.status(w.app)).tables.map((table) => table.ref).sort();
    expect(listed).toEqual([`${KIT}:accounts`, `${KIT}:entries`, `${KIT}:postings`, 'sales']);
  });

  it.runIf(available)('adding again posts nothing twice', async () => {
    const w = await world();
    h = w.harness;
    await w.service.add(w.app, OPTS);
    const before = await there(h);
    await w.service.add(w.app, OPTS).catch(() => undefined);
    expect(await there(h)).toEqual(before);
    expect(await beans(h)).toEqual([10, 5, 5]);
  });

  it.runIf(available)('what the ledger wrote leaves with the sample; added again, it is posted once more, and once', async () => {
    const w = await world();
    h = w.harness;
    await w.service.add(w.app, OPTS);
    const removed = await w.service.remove(w.app, KEEP);
    expect(removed.kept).toBe(0);
    expect(await there(h)).toEqual({ sales: 0, accounts: 0, entries: 0, receipts: 0 });
    const again = await w.service.add(w.app, OPTS);
    expect(again.counts[`${KIT}:entries`]).toBe(2);
    expect(await there(h)).toEqual({ sales: 3, accounts: 1, entries: 2, receipts: 2 });
    expect(await beans(h)).toEqual([10, 5, 5]);
    await w.service.remove(w.app, KEEP);
    expect(await there(h)).toEqual({ sales: 0, accounts: 0, entries: 0, receipts: 0 });
  });

  it.runIf(available)('an add-on that does not let sample rows post gets none: its rows come, its books stay empty', async () => {
    const w = await world({ sample: false });
    h = w.harness;
    const added = await w.service.add(w.app, OPTS);
    expect(added.counts).toEqual({ sales: 3, [`${KIT}:accounts`]: 1 });
    expect(await there(h)).toEqual({ sales: 3, accounts: 1, entries: 0, receipts: 0 });
    expect(await beans(h)).toEqual([10, 0, 10]);
  });

  it.runIf(available)('a rule that posts on a move rather than the create is not run for a sample row', async () => {
    const w = await world({ reserve: true });
    h = w.harness;
    await w.service.add(w.app, OPTS);
    expect(await there(h)).toEqual({ sales: 3, accounts: 1, entries: 0, receipts: 0 });
  });

  it.runIf(available)('what a sale posts as time passes is the sample\'s too, and leaves with it', async () => {
    const w = await world({ reserve: true });
    h = w.harness;
    await w.service.add(w.app, OPTS);
    await w.counts('Beans 0', 'clock');
    await w.counts('Beans 1', 'clock');
    expect(await there(h)).toEqual({ sales: 3, accounts: 1, entries: 2, receipts: 2 });
    expect(await beans(h)).toEqual([10, 5, 5]);
    const plan = await w.service.removePreview(w.app);
    expect([plan.kept, plan.changed, plan.total]).toEqual([[], [], 8]);
    expect(await w.service.remove(w.app, KEEP)).toMatchObject({ removed: 8, kept: 0 });
    expect(await there(h)).toEqual({ sales: 0, accounts: 0, entries: 0, receipts: 0 });
  });

  it.runIf(available)('a sale a person moved stays with what was posted for it when they keep their changes, and goes with it when they do not', async () => {
    const w = await world({ reserve: true });
    h = w.harness;
    await w.service.add(w.app, OPTS);
    const mine = await w.counts('Beans 0', 'person');
    await w.counts('Beans 1', 'clock');
    expect((await w.service.removePreview(w.app)).changed).toMatchObject([{ ref: 'sales', columns: ['note'] }]);
    // The sale, its receipt, its entry and the account it counts off — which counts the other one no more.
    expect(await w.service.remove(w.app, KEEP)).toMatchObject({ kept: 4 });
    expect(await there(h)).toEqual({ sales: 1, accounts: 1, entries: 1, receipts: 1 });
    expect(Number((await h.rows('SELECT id FROM sales'))[0]!['id'])).toBe(mine);
    expect(await beans(h)).toEqual([10, 3, 7]);
    await h.close();

    const again = await world({ reserve: true });
    h = again.harness;
    await again.service.add(again.app, OPTS);
    await again.counts('Beans 0', 'person');
    expect(await again.service.remove(again.app, { ...KEEP, keepChanged: false })).toMatchObject({ kept: 0 });
    expect(await there(h)).toEqual({ sales: 0, accounts: 0, entries: 0, receipts: 0 });
  });

  it.runIf(available)("a posting the add-on refuses leaves nothing of the add-on's file, and says why", async () => {
    // Eleven off an account that opened with ten: the kit's total refuses the second sale.
    const w = await world({ quantities: ['3.000', '8.000'] });
    h = w.harness;
    const failed = await w.service.add(w.app, OPTS).then(
      () => null,
      (error: unknown) => error as Error & { details?: { reason?: string } },
    );
    expect(failed).not.toBeNull();
    expect(failed!.details?.reason).toBe('SAMPLE_POST_REFUSED');
    expect(failed!.message).toMatch(/a posting of the sample's rows was refused/);
    // The app's own file stays; nothing of the kit's, nor what the first sale posted, does.
    expect(await there(h)).toEqual({ sales: 1, accounts: 0, entries: 0, receipts: 0 });
    expect((await w.service.status(w.app)).tables.map((table) => table.ref)).toEqual(['sales']);
  });

  it.runIf(available)('a server that makes no postings adds the rows and posts nothing, and says so in its log', async () => {
    const w = await world({ noWrites: true });
    h = w.harness;
    await w.service.add(w.app, OPTS);
    expect(await there(h)).toEqual({ sales: 3, accounts: 1, entries: 0, receipts: 0 });
    expect(w.warned.some((message) => /makes no postings/.test(message))).toBe(true);
  });
});
