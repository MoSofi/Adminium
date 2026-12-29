// SPDX-License-Identifier: MIT
/**
 * `retention.documentsDays`, which until now promised a deletion nothing
 * performed. An issued document past the setting loses its bytes and keeps its
 * row and number, and nothing it printed of anybody. Empty keeps everything. A held person's stay, and go once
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

    it('takes what it printed of a person with the file, and keeps number, day, currency and amounts', async () => {
      const documents = documentsRepo(w.meta);
      const printed = { now: { iso: '2026-08-01T09:00:00.000Z', timezone: 'Europe/Berlin' }, locale: 'de-DE', currency: 'EUR', business: { name: 'Meridian', lines: ['Hall 4'] }, entity: { label: 'Marta Kovac' }, number: 'INV-77', fields: { customerName: 'Marta Kovac', customerEmail: 'marta@home.example', issuedOn: '2026-08-01', total: 11900, taxTotal: 1900 }, collections: { lines: [{ description: 'Portrait of Marta', total: 11900 }] }, requestValues: ['customerName'] };
      const entity = { connectionId: w.connectionId, table: w.id('deals'), pk: { id: 7 }, label: 'Marta Kovac' };
      const made = await documents.create({ profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId: w.connectionId, entity, subject: printed, locale: 'de-DE', format: 'pdf', claim: { column: 'email', value: 'marta@home.example' } }, Date.now() - 40 * DAY);
      await documents.markRendered(made.id, { number: 'INV-77', fileId: await file(), htmlFileId: null, format: 'pdf' }, Date.now() - 40 * DAY);
      await documents.markVoided(made.id, 'Marta asked for it', Date.now() - 39 * DAY);
      // One that never had a file, and one whose file an earlier sweep took and whose words it left.
      const failed = await documents.create({ profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId: w.connectionId, entity, subject: printed, locale: 'de-DE', format: 'pdf', claim: { column: '$withheld-for', value: 'people\u0001marta@home.example', withheldFor: 'people\u0001marta@home.example' } }, Date.now() - 40 * DAY);
      await documents.markFailed(failed.id, 'Marta Kovac has no address');
      const bare = await documents.create({ profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId: w.connectionId, entity, subject: printed, locale: 'de-DE', format: 'pdf' }, Date.now() - 40 * DAY);
      const young = await documents.create({ profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId: w.connectionId, entity, subject: printed, locale: 'de-DE', format: 'pdf' }, Date.now() - 5 * DAY);

      const at = Date.now();
      expect(await sweepDocuments({ meta: w.meta, storage }, at, 30, NO_HELD_KEYS)).toEqual({ cleared: 3, failed: 0 });
      const after = await w.meta.db.selectFrom('adminium_documents').selectAll().where('id', 'in', [made.id, failed.id, bare.id]).execute();
      expect(JSON.stringify(after)).not.toMatch(/marta|Meridian|Portrait|Hall 4/i);
      expect(await documents.findById(made.id)).toMatchObject({ kind: 'invoice', number: 'INV-77', status: 'voided', entity: { pk: { id: 7 } }, entityId: 'id=7', clearedAt: at, claim: null, subject: { now: printed.now, currency: 'EUR', number: 'INV-77', fields: { total: 11900, taxTotal: 1900 }, collections: {} } });
      // Drawn for one reader: nobody else's now that nothing says whose.
      expect((await documents.findById(failed.id))?.claim).toMatchObject({ column: '$withheld-for', withheldFor: '$cleared' });
      expect(await documents.findById(young.id)).toMatchObject({ clearedAt: null, subject: { fields: { customerName: 'Marta Kovac' } } });
      expect(await sweepDocuments({ meta: w.meta, storage }, at, 30, NO_HELD_KEYS)).toEqual({ cleared: 0, failed: 0 });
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
