// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A hold against everything that would delete a person's records, on the whole
 * server and every engine: their files stay in the bin, their download stays
 * past its date, and erasing them, deleting their account or removing their
 * app is refused in a sentence that does not say why. Lifted, all of it goes.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { filesRepo, holdsRepo, privacyExportsRepo, type Hold } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { FILES_RETENTION_SCHEDULE_NAME } from '../src/compose.js';
import type { FileStore } from '../src/files/store.js';
import { sweepPrivacyExports } from '../src/privacy/export.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { heldExportHashes, refreshHoldKeys } from '../src/retention/holds.js';
import { TEST_SECRET } from './helpers.js';
import { ENGINES, world, type World } from './row-limit-world.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
const DAY = 86_400_000;
const ADDRESS = 'noa@example.test';
const SENTENCE = "This record can't be deleted right now.";
const id = { ref: 'id', type: 'int', role: 'pk' };

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['app.recordClasses'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }, { ref: 'email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true } }] },
      { ref: 'notes', columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: false }, { ref: 'body', type: 'text', maxLength: 80, nullable: true }, { ref: 'on_day', type: 'date', nullable: true }] },
    ],
  },
  people: [{ table: 'people', kind: 'people', email: 'email', name: 'name' }],
  recordClasses: [{ key: 'notes', label: { 'en-US': 'Notes' }, tables: ['notes'], person: { notes: 'person_id' }, keep: { n: 1, unit: 'years', from: ['on_day'] }, then: 'delete' }],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@staff-people:view'] }],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`a held person's files [${dialect}]`, () => {
    let w: World;
    const upload = async (recordId: string): Promise<string> => {
      const query = new URLSearchParams({ connectionId: w.connectionId, filename: `f${recordId}.pdf`, table: w.id('deals'), recordId }).toString();
      const res = await w.app.inject({ method: 'POST', url: `/api/v1/files?${query}`, headers: { cookie: w.owner.cookie, 'content-type': 'application/pdf' }, payload: PDF });
      expect(res.statusCode, res.body).toBeLessThan(300);
      const fileId = (JSON.parse(res.body) as { data: { id: string } }).data.id;
      await w.meta.db.updateTable('adminium_files').set({ deletedAt: Date.now() - 400 * DAY }).where('id', '=', fileId).execute();
      return fileId;
    };

    beforeAll(async () => {
      w = await world(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('stay in the bin until the hold is lifted', async () => {
      const kept = await upload('3');
      const gone = await upload('4');
      const hold = await holdsRepo(w.meta).place({ connectionId: w.connectionId, appKey: 'none', personTable: w.id('deals'), personKey: '3', reason: 'A claim', placedBy: w.owner.id });
      await w.scheduler.trigger(FILES_RETENTION_SCHEDULE_NAME);
      expect(await filesRepo(w.meta).findById(kept)).not.toBeNull();
      expect(await filesRepo(w.meta).findById(gone)).toBeNull();
      await holdsRepo(w.meta).lift(hold.id, w.owner.id);
      await w.scheduler.trigger(FILES_RETENTION_SCHEDULE_NAME);
      expect(await filesRepo(w.meta).findById(kept)).toBeNull();
    });
  });
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a hold against what deletes a person [${dialect}]`, () => {
    let s: WholeServer;
    let person: string;
    let hold: Hold;

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { rita: ['clerk'] } });
      const made = await s.make('owner', 'people', { name: 'Noa Hughes', email: ADDRESS });
      expect(said(made), made.body).toBe('ok');
      person = String((made.json() as { data: { id: unknown } }).data.id);
      for (const body of ['one', 'two']) expect(said(await s.make('owner', 'notes', { person_id: Number(person), body, on_day: '2020-01-01' }))).toBe('ok');
      hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'staffapp', personTable: s.t('people'), personKey: person, userId: s.ids['rita']!, reason: 'A claim', placedBy: s.ids['owner'] ?? 'usr_owner' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('refreshes to every row of theirs in the app\'s classes', async () => {
      expect(await refreshHoldKeys({ meta: s.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: s.manager })).toBe(1);
      const keys = await holdsRepo(s.meta).keysOf(hold.id);
      expect(keys.filter((key) => key.tableRef === s.t('notes'))).toHaveLength(2);
      expect(keys.some((key) => key.tableRef === s.t('people') && key.rowKey === person)).toBe(true);
    });

    it('stops at a table it cannot read', async () => {
      await s.rows(`SELECT 1`);
      const broken = { meta: s.meta, manager: { data: async () => { throw new Error('the database is down'); } } };
      await expect(refreshHoldKeys(broken as never)).rejects.toThrow('the database is down');
      expect((await holdsRepo(s.meta).keysOf(hold.id)).length).toBeGreaterThan(0);
    });

    it('keeps their download past its date', async () => {
      const asked = await s.send('owner', 'POST', '/api/v1/privacy/exports', { address: ADDRESS });
      expect(said(asked), asked.body).toBe('ok');
      const exportId = (asked.json() as { data: { id: string } }).data.id;
      await s.jobs();
      await s.meta.db.updateTable('adminium_privacy_exports').set({ expiresAt: Date.now() - DAY }).where('id', '=', exportId).execute();
      const storage = { remove: async () => undefined } as unknown as FileStore;
      const held = await heldExportHashes({ meta: s.meta, manager: s.manager, secret: TEST_SECRET });
      expect(held.size).toBeGreaterThan(0);
      expect(await sweepPrivacyExports(s.meta, storage, Date.now(), (row) => held.has(row.address.hash))).toBe(0);
      expect((await privacyExportsRepo(s.meta).findById(exportId))?.status).toBe('ready');
    });

    it('refuses to erase them, in the neutral sentence', async () => {
      const res = await s.send('owner', 'POST', '/api/v1/privacy/erase', { address: ADDRESS, confirm: ADDRESS });
      expect(res.statusCode, res.body).toBe(409);
      expect((res.json() as { error: { message: string } }).error.message).toBe(SENTENCE);
      expect(res.body).not.toContain('A claim');
      expect((await s.rows(`SELECT email FROM ${s.t('people').split('.').pop()!} WHERE id = ${person}`))[0]?.['email']).toBe(ADDRESS);
    });

    it('refuses to delete their account for good', async () => {
      const res = await s.send('owner', 'DELETE', `/api/v1/users/${s.ids['rita']!}?permanent=true`);
      expect(res.statusCode, res.body).toBe(409);
      expect((res.json() as { error: { message: string } }).error.message).toBe(SENTENCE);
    });

    it('refuses to remove their app, and lets it go once lifted', async () => {
      const refused = await s.send('owner', 'DELETE', '/api/v1/apps/staffapp', {});
      expect(refused.statusCode, refused.body).toBe(409);
      expect((refused.json() as { error: { message: string } }).error.message).toBe(SENTENCE);
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      const removed = await s.send('owner', 'DELETE', '/api/v1/apps/staffapp', {});
      expect(removed.statusCode, removed.body).toBe(200);
    });
  });
}
