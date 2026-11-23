// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `retention.documentsDays`, which until now promised a deletion nothing
 * performed. An issued document past the setting loses its bytes and keeps its
 * row and number. Empty keeps everything. A held person's stay, and go once
 * the hold is lifted. A file that will not go is tried again.
 */
import { documentsRepo, filesRepo, holdsRepo, settingsRepo, NO_HELD_KEYS } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import type { FileStore } from '../src/files/store.js';
import { sweepDocuments } from '../src/retention/documents.js';
import { ENGINES, world, type World } from './row-limit-world.js';

const DAY = 86_400_000;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`the documents sweep [${dialect}]`, () => {
    let w: World;
    const file = async (): Promise<string> => {
      // Real bytes: the scheduled sweep below removes them through the server's own store.
      const query = new URLSearchParams({ connectionId: w.connectionId, filename: 'd.pdf' }).toString();
      const res = await w.app.inject({ method: 'POST', url: `/api/v1/files?${query}`, headers: { cookie: w.owner.cookie, 'content-type': 'application/pdf' }, payload: PDF });
      expect(res.statusCode, res.body).toBeLessThan(300);
      return (JSON.parse(res.body) as { data: { id: string } }).data.id;
    };
    const issue = async (record: number, age: number, reuseKey?: string) => {
      const documents = documentsRepo(w.meta);
      const made = await documents.create({ profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId: w.connectionId, entity: { connectionId: w.connectionId, table: w.id('deals'), pk: { id: record }, label: 'Deal' }, subject: {}, locale: 'en-US', format: 'pdf', ...(reuseKey === undefined ? {} : { reuseKey }) }, Date.now() - age * DAY);
      await documents.markRendered(made.id, { number: `INV-${made.id}`, fileId: await file(), htmlFileId: await file(), format: 'pdf' }, Date.now() - age * DAY);
      return (await documents.findById(made.id))!;
    };
    const removed: string[] = [];
    const storage = { remove: async (one: { id: string }) => void removed.push(one.id) } as unknown as Pick<FileStore, 'remove'>;

    beforeAll(async () => {
      w = await world(dialect);
    }, 120_000);
    beforeEach(async () => {
      removed.length = 0;
      await w.meta.db.deleteFrom('adminium_documents').execute();
    });
    afterAll(async () => {
      await w?.close();
    });

    it('keeps everything while the setting is empty', async () => {
      const old = await issue(1, 4000);
      expect(await sweepDocuments({ meta: w.meta, storage }, Date.now(), null, NO_HELD_KEYS)).toEqual({ cleared: 0, failed: 0 });
      expect((await documentsRepo(w.meta).findById(old.id))?.fileId).toBe(old.fileId);
      expect(removed).toEqual([]);
    });

    it('takes the bytes past the period and keeps the row, its number and the young', async () => {
      const old = await issue(1, 40);
      const young = await issue(2, 5);
      expect(await sweepDocuments({ meta: w.meta, storage }, Date.now(), 30, NO_HELD_KEYS)).toEqual({ cleared: 1, failed: 0 });
      const after = await documentsRepo(w.meta).findById(old.id);
      expect([after?.fileId, after?.htmlFileId, after?.number]).toEqual([null, null, old.number]);
      expect(removed.sort()).toEqual([old.fileId, old.htmlFileId].sort());
      expect(await filesRepo(w.meta).findById(old.fileId!)).toBeNull();
      expect((await documentsRepo(w.meta).findById(young.id))?.fileId).toBe(young.fileId);
      // Run again: nothing more.
      expect(await sweepDocuments({ meta: w.meta, storage }, Date.now(), 30, NO_HELD_KEYS)).toEqual({ cleared: 0, failed: 0 });
    });

    it('never hands out a render whose bytes are gone', async () => {
      const old = await issue(1, 40, 'same-render');
      expect((await documentsRepo(w.meta).findReusable(w.connectionId, 'same-render'))?.id).toBe(old.id);
      await sweepDocuments({ meta: w.meta, storage }, Date.now(), 30, NO_HELD_KEYS);
      expect(await documentsRepo(w.meta).findReusable(w.connectionId, 'same-render')).toBeNull();
    });

    it('passes a held person’s, and takes them once the hold is lifted', async () => {
      const heldDoc = await issue(3, 40);
      const other = await issue(4, 40);
      const hold = await holdsRepo(w.meta).place({ connectionId: w.connectionId, appKey: 'none', personTable: w.id('deals'), personKey: '3', reason: 'A claim', placedBy: w.owner.id });
      await settingsRepo(w.meta).set('retention.documentsDays', 30, { updatedBy: null });
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await documentsRepo(w.meta).findById(heldDoc.id))?.fileId).toBe(heldDoc.fileId);
      expect((await documentsRepo(w.meta).findById(other.id))?.fileId).toBeNull();
      await holdsRepo(w.meta).lift(hold.id, w.owner.id);
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await documentsRepo(w.meta).findById(heldDoc.id))?.fileId).toBeNull();
      await settingsRepo(w.meta).set('retention.documentsDays', null, { updatedBy: null });
    });

    it('leaves a document whose file will not go, and tries it again', async () => {
      const stuck = await issue(5, 40);
      const fine = await issue(6, 40);
      const failing = { remove: async (one: { id: string }) => { if (one.id === stuck.fileId) throw new Error('the disk said no'); } } as unknown as Pick<FileStore, 'remove'>;
      expect(await sweepDocuments({ meta: w.meta, storage: failing }, Date.now(), 30, NO_HELD_KEYS)).toEqual({ cleared: 1, failed: 1 });
      expect((await documentsRepo(w.meta).findById(stuck.id))?.fileId).toBe(stuck.fileId);
      expect((await documentsRepo(w.meta).findById(fine.id))?.fileId).toBeNull();
      expect(await sweepDocuments({ meta: w.meta, storage }, Date.now(), 30, NO_HELD_KEYS)).toEqual({ cleared: 1, failed: 0 });
      expect((await documentsRepo(w.meta).findById(stuck.id))?.fileId).toBeNull();
    });
  });
}
