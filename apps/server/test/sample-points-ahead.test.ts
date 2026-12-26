// SPDX-License-Identifier: MIT
/**
 * TWO SAMPLE ROWS THAT NAME EACH OTHER.
 *
 * A member pays by the mandate they signed, and the mandate is the member's:
 * whichever row comes first in the file, it names one that is not there yet.
 * Such a link was refused ("a referenced row must come first"), so a sample of
 * members had nobody with a mandate.
 *
 * The first row is written with the link empty and takes it as soon as the
 * second is in, in the same go, held to the checks a new row is held to: the
 * link's own conditions, and what follows from it. Removing the sample takes
 * both, though each still names the other.
 *
 * SQLite always runs; Postgres runs with TEST_POSTGRES_URL, MySQL with
 * TEST_MYSQL_URL.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SAMPLE_AHEAD_FLOOR } from '@adminium/manifest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createSampleDataService, findSampleApp, type SampleApp } from '../src/apps/sample-data.js';
import { createAppStore } from '../src/apps/store.js';
import type { FileStore } from '../src/files/store.js';
import { checkAppWithFiles } from '../src/project/apps/check-app.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

const memoryFiles = { write: async () => ({ storageKey: 'x', sizeBytes: 0, sha256: '', destinationId: null, storage: 'memory' }) } as unknown as FileStore;
const id = { ref: 'id', type: 'int', role: 'pk' };
const name = { ref: 'name', type: 'text', maxLength: 80 };

const manifest = () => ({
  ...invoicingManifest([
    {
      ref: 'people',
      columns: [
        id,
        name,
        { ref: 'mandate_id', type: 'fk', references: 'mandates', nullable: true, unique: true, rules: { linkable: { where: [{ column: 'state', eq: 'active' }] } } },
        { ref: 'has_mandate', type: 'int', default: 0, rules: { formula: { if: [{ isNull: 'mandate_id' }, 0, 1] } } },
        { ref: 'house_id', type: 'fk', references: 'houses', nullable: true },
      ],
    },
    { ref: 'houses', columns: [id, name, { ref: 'people_count', type: 'int', default: 0, rules: { rollup: { from: 'people', via: 'house_id', count: true } } }] },
    { ref: 'mandates', columns: [id, { ref: 'person_id', type: 'fk', references: 'people' }, { ref: 'state', type: 'enum', enum: ['active', 'ended'], default: 'active' }] },
    { ref: 'bills', columns: [id, { ref: 'payer_id', type: 'fk', references: 'people' }, { ref: 'mandate_id', type: 'fk', references: 'mandates', nullable: true, rules: { copy: { via: 'payer_id', from: 'mandate_id', mode: 'always', follow: true } } }] },
  ]),
  compatibility: { minAdminiumVersion: '0.3.28' },
  pages: [{ ref: 'studio-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  sampleData: { file: 'seeds/studio.sample.json' },
});

const ref = (label: string) => ({ '@ref': label });
/** `state`: of the mandate Ada's row waits for. */
const bundle = (state: string, more: Record<string, unknown> = {}) => ({
  format: 'adminium.sample/1',
  app: 'studio',
  tables: [
    { ref: 'people', rows: [{ '@label': 'ada', name: 'Ada', mandate_id: ref('m:ada'), house_id: ref('h:mill') }, { '@label': 'ben', name: 'Ben', house_id: ref('h:mill') }] },
    { ref: 'houses', rows: [{ '@label': 'h:mill', name: 'The mill' }] },
    { ref: 'mandates', rows: [{ '@label': 'm:ada', person_id: ref('ada'), state, ...more }] },
    { ref: 'bills', rows: [{ payer_id: ref('ada') }, { payer_id: ref('ben') }] },
  ],
});

for (const [dialect, reachable] of LEGS) {
  const world = (state: string, more?: Record<string, unknown>) => {
    const w = {} as { h: InvoicingHarness; writer: Awaited<ReturnType<typeof writerFor>>; service: ReturnType<typeof createSampleDataService>; app: SampleApp };
    beforeAll(async () => {
      w.h = await installInvoicing(dialect, manifest(), undefined, { 'seeds/studio.sample.json': JSON.stringify(bundle(state, more)) });
      w.writer = await writerFor(w.h);
      w.service = createSampleDataService({ meta: w.h.meta, manager: w.h.manager, store: createAppStore({ dataDir: w.h.dataDir }), files: memoryFiles });
      w.app = (await findSampleApp(w.h.meta, 'studio'))!;
    }, 240_000);
    afterAll(async () => {
      await w.h?.close();
    });
    return w;
  };
  const user = { locale: 'en-US', userId: null, userLabel: 'test' };
  const who = { keepChanged: true, userId: null, userLabel: 'test' };
  const read = async (h: InvoicingHarness, table: string, columns = 'id') =>
    (await h.rows(`SELECT ${columns} FROM ${h.real(table)} ORDER BY id`)).map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value === null || typeof value === 'string' ? value : Number(value)])));

  describe.skipIf(!reachable)(`sample rows that name each other, on ${dialect}`, () => {
    const w = world('active');
    afterEach(async () => {
      await w.h.rows(`UPDATE ${w.h.real('people')} SET mandate_id = NULL`);
      for (const table of ['bills', 'mandates', 'people', 'houses']) await w.h.rows(`DELETE FROM ${w.h.real(table)}`);
      await w.h.rows(`DELETE FROM ${w.h.real('sample_data')}`);
    });

    it('go in in one go, and what follows from the link is worked out', async () => {
      expect((await w.service.add(w.app, user)).counts).toEqual({ people: 2, houses: 1, mandates: 1, bills: 2 });
      const [ada, ben] = await read(w.h, 'people', 'id, name, mandate_id, has_mandate, house_id');
      const [mandate] = await read(w.h, 'mandates', 'id, person_id');
      const [house] = await read(w.h, 'houses', 'id, people_count');
      expect(mandate).toEqual({ id: ada!['mandate_id'], person_id: ada!['id'] });
      expect(ada).toMatchObject({ name: 'Ada', has_mandate: 1, house_id: house!['id'] });
      expect(ben).toMatchObject({ name: 'Ben', mandate_id: null, has_mandate: 0, house_id: house!['id'] });
      // The total added up through a link that came later, and the copy a later row takes of one.
      expect(house!['people_count']).toBe(2);
      expect(await read(w.h, 'bills', 'mandate_id')).toEqual([{ mandate_id: mandate!['id'] }, { mandate_id: null }]);
      // Nothing reads as changed since.
      expect(await w.service.removePreview(w.app)).toMatchObject({ kept: [], changed: [], total: 6 });
    }, 120_000);

    it('leave together, each still naming the other', async () => {
      await w.service.add(w.app, user);
      expect(await w.service.remove(w.app, who)).toMatchObject({ removed: 6, kept: 0, later: false });
      for (const table of ['people', 'houses', 'mandates', 'bills']) expect(await read(w.h, table), table).toEqual([]);
      // And go in again.
      expect((await w.service.add(w.app, user)).counts).toEqual({ people: 2, houses: 1, mandates: 1, bills: 2 });
    }, 120_000);

    it('stay together where your own record uses one of them, and are taken back as they are', async () => {
      await w.service.add(w.app, user);
      const [ada] = await read(w.h, 'people', 'id, mandate_id');
      const own = await w.writer.create('bills', { payer_id: ada!['id'] });
      // Your bill names Ada: she stays with her house and her mandate. Ben and the sample's bills go.
      expect(await w.service.remove(w.app, who)).toMatchObject({ kept: 3, removed: 3 });
      expect(await read(w.h, 'people', 'id, mandate_id')).toEqual([ada]);
      expect(await read(w.h, 'mandates')).toEqual([{ id: ada!['mandate_id'] }]);

      await w.service.add(w.app, user);
      expect(await read(w.h, 'people', 'name, mandate_id')).toEqual([{ name: 'Ada', mandate_id: ada!['mandate_id'] }, { name: 'Ben', mandate_id: null }]);
      expect(await read(w.h, 'mandates')).toEqual([{ id: ada!['mandate_id'] }]);
      await w.h.rows(`DELETE FROM ${w.h.real('bills')} WHERE id = ${String(own['id'])}`);
      expect(await w.service.remove(w.app, who)).toMatchObject({ kept: 0 });
      expect(await read(w.h, 'people')).toEqual([]);
    }, 120_000);

    it('leave a link you changed yourself with the row you changed', async () => {
      await w.service.add(w.app, user);
      const [ada] = await read(w.h, 'people');
      await w.writer.update('people', ada!['id'], { mandate_id: null });
      const { changed } = await w.service.removePreview(w.app);
      expect(changed.map((row) => [row.ref, row.columns])).toEqual([['people', ['mandate_id']]]);
      await w.service.remove(w.app, who);
      expect(await read(w.h, 'people', 'name, mandate_id')).toEqual([{ name: 'Ada', mandate_id: null }]);
      expect(await read(w.h, 'mandates')).toEqual([]);
    }, 120_000);
  });

  describe.skipIf(!reachable)(`a sample link that waits and is refused, on ${dialect}`, () => {
    const w = world('ended');
    it('refuses the whole add, naming the table and the column, and writes nothing', async () => {
      await expect(w.service.add(w.app, user)).rejects.toMatchObject({ details: { reason: 'SAMPLE_ROW_REFUSED', table: 'people', issues: { mandate_id: { code: 'not-allowed' } } } });
      for (const table of ['people', 'houses', 'mandates', 'bills']) expect(await read(w.h, table), table).toEqual([]);
      expect(await w.service.status(w.app)).toMatchObject({ loaded: false });
    }, 120_000);
  });

  describe.skipIf(!reachable)(`a sample link that waits for a row left out, on ${dialect}`, () => {
    // The mandate is for later today, and "later" leaves it out.
    const w = world('active', { '@byClock': { at: { '@day': 2, '@time': '10:00' }, after: { '@skip': true } } });
    it('stays empty', async () => {
      expect((await w.service.add(w.app, user)).counts).toEqual({ people: 2, houses: 1, bills: 2 });
      expect(await read(w.h, 'people', 'name, mandate_id, has_mandate')).toEqual([{ name: 'Ada', mandate_id: null, has_mandate: 0 }, { name: 'Ben', mandate_id: null, has_mandate: 0 }]);
      expect(await w.service.remove(w.app, who)).toMatchObject({ removed: 5, kept: 0 });
    }, 120_000);
  });
}

describe('the app check', () => {
  const root = mkdtempSync(join(tmpdir(), 'sample-ahead-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const said = async (floor: string) => {
    const app = {
      ...manifest(),
      key: 'club',
      compatibility: { minAdminiumVersion: floor },
      frontends: [{ side: 'staff', kind: 'none' }],
      pages: [{ ref: 'club-people', template: 'page-crud', title: { key: 'club.people', fallback: 'People' }, nav: { group: 'manifest:club', icon: 'list', order: 1 }, bindings: { main: 'people' } }],
      sampleData: { file: 'seeds/sample.json' },
    };
    mkdirSync(join(root, 'apps/club/seeds'), { recursive: true });
    writeFileSync(join(root, 'apps/club/manifest.json'), JSON.stringify(app));
    writeFileSync(join(root, 'apps/club/seeds/sample.json'), JSON.stringify({ ...bundle('active'), app: 'club' }));
    return (await checkAppWithFiles(root, 'club', { version: SAMPLE_AHEAD_FLOOR })).findings.filter((finding) => finding.level === 'error').map((finding) => finding.message);
  };

  it('holds the floor at the release that fills such a link', async () => {
    expect(await said(SAMPLE_AHEAD_FLOOR)).toEqual([]);
    expect(await said('0.4.16')).toEqual([
      `points a sample row at one further down the file ("sampleData.pointsAhead"), which Adminium ${SAMPLE_AHEAD_FLOOR} and later add, and compatibility.minAdminiumVersion is 0.4.16: set it to ${SAMPLE_AHEAD_FLOOR} or later.`,
    ]);
  });
});
