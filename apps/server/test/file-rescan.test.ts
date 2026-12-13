// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Files kept "not scanned" while the owner's scanner was down, sent to it
 * again once it answers, on every engine, against a stand-in clamd:
 *   - while it does not answer, nothing is sent;
 *   - clean is marked clean (a mail's picture may now be shown);
 *   - a finding is removed as one found at intake: bytes, file row, the guest
 *     upload or mail file that held it, and the people who manage storage told;
 *   - each file is sent once: too big for the scanner, it stays a download
 *     and is not sent again; a scanner that stops part way leaves the rest
 *     for the next run;
 *   - a file still young is left to the intake scanning it.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

import { filesRepo, publicUploadsRepo, rolesRepo, settingsRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createMailFiles, type MailFiles } from '../src/email/inbound/index.js';
import { createClamavScanner, type ClamavScanner } from '../src/files/clamav.js';
import { createFileRescan, RESCAN_FOUND_NOTICE, RESCAN_SETTLE_MS } from '../src/files/rescan.js';
import type { ScanInput, ScanVerdict } from '../src/files/scanner.js';
import type { FileStore } from '../src/files/store.js';
import { createPublicUploads, type PublicUploads } from '../src/public-uploads/store.js';
import { PERMISSIONS } from '../src/rbac/permissions.js';
import { FAKE_MALWARE, startFakeClamd, type FakeClamd } from './clamd-fake.js';
import { createTestFileStore } from './helpers/file-store.js';
import { TEST_SECRET } from './helpers.js';
import { mailWith, takeMail } from './mail-files.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { png } from './picture-images.js';

const MB = 1024 * 1024;
const QUOTE = Buffer.from('Quote 2207 for Harbour Lane Dental\nChairs: 4\nTotal: 18 400.00 EUR\n', 'latin1');
const BAD = Buffer.from(`Delivery note 3391, two pallets\n${FAKE_MALWARE}\n`, 'latin1');
const FORM = { kind: 'form', key: 'forms/frm_quote' };

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`files kept unscanned, scanned again — ${engine.name}`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let dataDir: string;
    let storage: FileStore;
    let fake: FakeClamd;
    let scanner: ClamavScanner;
    let uploads: PublicUploads;
    let mailFiles: MailFiles;
    let admin: string;

    /** The sweep's clock: past the settle time of every file made in a test, unless told otherwise. */
    let later: number;
    const rescan = (over: { scan?: (input: ScanInput) => Promise<ScanVerdict> } = {}) =>
      createFileRescan({ meta, storage, scanner: { ...scanner, scan: over.scan ?? scanner.scan }, manageGrant: PERMISSIONS.storageManage, now: () => later });
    const take = (bytes: Buffer, name: string) => uploads.take({ source: Readable.from([bytes]), name, binding: FORM, ip: '203.0.113.7', kinds: ['text'], maxBytes: 10 * MB });
    const marks = async () =>
      Object.fromEntries((await meta.db.selectFrom('adminium_files').select(['filename', 'scan']).orderBy('id').execute()).map((one) => [one.filename, one.scan]));
    const notices = async () => meta.db.selectFrom('adminium_notifications').select(['userId', 'title', 'body']).where('kind', '=', RESCAN_FOUND_NOTICE).execute();

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      dataDir = await mkdtemp(join(tmpdir(), 'file-rescan-'));
      storage = createTestFileStore({ dataDir, meta });
      fake = await startFakeClamd();
      await settingsRepo(meta).set('files.scanner', { via: 'socket', path: fake.path }, { updatedBy: null });
      await settingsRepo(meta).set('files.scannerTimeoutSeconds', 5, { updatedBy: null });
      scanner = createClamavScanner({ meta, manageGrant: PERMISSIONS.storageManage, checkHost: async () => null });
      uploads = createPublicUploads({ meta, storage, secret: TEST_SECRET, scanner });
      mailFiles = createMailFiles({ meta, storage, scanner });
      const user = await usersRepo(meta).create({ email: 'ines.storage@example.com', name: 'Ines Storage' });
      await rolesRepo(meta).assignToUser(user.id, (await rolesRepo(meta).findBySlug('super-admin'))!.id);
      admin = user.id;
      // Files are made while it is down: kept "not scanned".
      fake.mode = 'down';
      later = Date.now() + RESCAN_SETTLE_MS + 60_000;
    });

    afterEach(async () => {
      await fake.close();
      await handle.destroy();
      await rm(dataDir, { recursive: true, force: true });
    });

    it('sends nothing while the scanner does not answer, nor with none set up', async () => {
      await take(QUOTE, 'quote.txt');
      expect(await rescan().sweep()).toMatchObject({ waiting: 'down', clean: 0, found: 0 });
      await settingsRepo(meta).set('files.scanner', null, { updatedBy: null });
      expect(await rescan().sweep()).toMatchObject({ waiting: 'no-scanner' });
      expect(fake.streams).toEqual([]);
      expect(await marks()).toEqual({ 'quote.txt': 'not-scanned' });
    });

    it('marks clean what is clean, and removes a finding as intake would have, telling who manages storage', async () => {
      const kept = await take(QUOTE, 'quote.txt');
      const bad = await take(BAD, 'delivery-note.txt');
      expect(kept.ok && bad.ok).toBe(true);
      const badFile = bad.ok ? bad.upload : null;
      const badRow = (await publicUploadsRepo(meta).findById(badFile!.id))!;
      expect(await marks()).toEqual({ 'quote.txt': 'not-scanned', 'delivery-note.txt': 'not-scanned' });
      await sql`delete from adminium_notifications`.execute(meta.db);

      fake.mode = 'ok';
      expect(await rescan().sweep()).toEqual({ waiting: null, clean: 1, found: 1, passed: 0, stopped: false });
      expect(await marks()).toEqual({ 'quote.txt': 'clean' });
      // Nothing of it is left: the file row, the guest's upload, its bytes.
      expect(await publicUploadsRepo(meta).findById(badRow.id)).toBeNull();
      expect(await filesRepo(meta).findById(badRow.fileId!)).toBeNull();
      expect(await publicUploadsRepo(meta).keptBytes()).toBe(QUOTE.byteLength);
      const told = await notices();
      expect(told).toHaveLength(1);
      expect(told[0]).toMatchObject({ userId: admin, title: 'A file was removed: the malware scanner found something in it' });
      expect(told[0]!.body).toContain('“delivery-note.txt”');
      expect(told[0]!.body).toContain('Pretend.Malware');

      // Each once: a second run sends nothing.
      const sent = fake.streams.length;
      expect(await rescan().sweep()).toEqual({ waiting: null, clean: 0, found: 0, passed: 0, stopped: false });
      expect(fake.streams).toHaveLength(sent);
    });

    it('leaves a file too big for the scanner a download, and does not send it again', async () => {
      await take(QUOTE, 'quote.txt');
      fake.mode = 'ok';
      fake.maxBytes = 16;
      expect(await rescan().sweep()).toMatchObject({ clean: 0, found: 0, passed: 1, stopped: false });
      expect(await marks()).toEqual({ 'quote.txt': 'not-scanned' });
      fake.maxBytes = 25 * MB;
      const sent = fake.streams.length;
      expect(await rescan().sweep()).toMatchObject({ passed: 0 });
      expect(fake.streams).toHaveLength(sent);
    });

    it('stops where the scanner stops answering, and sends the rest next time', async () => {
      await take(QUOTE, 'first.txt');
      await take(QUOTE, 'second.txt');
      fake.mode = 'ok';
      let calls = 0;
      const flaky = async (input: ScanInput): Promise<ScanVerdict> => (++calls === 2 ? { verdict: 'unavailable', reason: 'closed' } : scanner.scan(input));
      expect(await rescan({ scan: flaky }).sweep()).toMatchObject({ clean: 1, stopped: true });
      expect(await marks()).toEqual({ 'first.txt': 'clean', 'second.txt': 'not-scanned' });
      expect(await rescan().sweep()).toMatchObject({ clean: 1, stopped: false });
      expect(await marks()).toEqual({ 'first.txt': 'clean', 'second.txt': 'clean' });
    });

    it('leaves a file still young to the intake that is scanning it', async () => {
      await take(QUOTE, 'quote.txt');
      fake.mode = 'ok';
      later = Date.now();
      expect(await rescan().sweep()).toMatchObject({ clean: 0, found: 0, passed: 0 });
      expect(await marks()).toEqual({ 'quote.txt': 'not-scanned' });
    });

    it('a mail’s files: a clean picture may now be shown, a finding reads as refused', async () => {
      const taken = await takeMail(
        mailFiles,
        mailWith([
          { name: 'site-photo.png', type: 'image/png', bytes: png({ fill: 40 }).bytes },
          { name: 'invoice.txt', type: 'text/plain', bytes: BAD },
        ]),
        'ine_1',
      );
      expect(taken.taken.files.map((one) => [one.name, one.scan, one.preview])).toEqual([
        ['site-photo.png', 'not-scanned', false],
        ['invoice.txt', 'not-scanned', false],
      ]);
      fake.mode = 'ok';
      expect(await rescan().sweep()).toMatchObject({ clean: 1, found: 1 });
      const after = await mailFiles.of('ine_1');
      expect(after.map((one) => [one.name, one.state, one.scan, one.preview, one.fileId === null])).toEqual([
        ['site-photo.png', 'waiting', 'clean', true, false],
        ['invoice.txt', 'refused', 'found', false, true],
      ]);
      expect(after[1]).toMatchObject({ refused: 'found', scanName: 'Pretend.Malware-1' });
    });
  });
}
