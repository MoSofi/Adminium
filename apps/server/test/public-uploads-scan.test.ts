// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A stranger's file and the owner's malware scanner, on every engine, against
 * a stand-in clamd: what it finds is refused and nothing of it kept; what it
 * could not answer for is kept "not scanned", and served as bytes to save
 * only; clean is kept as clean; no scanner leaves no mark.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

import { filesRepo, publicUploadsRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createClamavScanner } from '../src/files/clamav.js';
import type { FileStore } from '../src/files/store.js';
import { privateFileHeaders } from '../src/public-api/private-file.js';
import { createPublicUploads, UPLOAD_REFUSAL_STATUS, type PublicUploads, type TakeInput } from '../src/public-uploads/store.js';
import { PERMISSIONS } from '../src/rbac/permissions.js';
import { FAKE_MALWARE, startFakeClamd, type FakeClamd } from './clamd-fake.js';
import { createTestFileStore } from './helpers/file-store.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const MB = 1024 * 1024;
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Title (Floor plan, unit 4B) >> endobj\ntrailer << >>\n%%EOF\n', 'latin1');
const BAD = Buffer.from(`Order 5512: sizes 3.2 m by 4.1 m\n${FAKE_MALWARE}\n`, 'latin1');
const FORM = { kind: 'form', key: 'forms/frm_quote' };

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a stranger's file and the malware scanner — ${engine.name}`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let dataDir: string;
    let storage: FileStore;
    let uploads: PublicUploads;
    let fake: FakeClamd;
    let warned: string[];

    const take = (bytes: Buffer, over: Partial<TakeInput> = {}) =>
      uploads.take({ source: Readable.from([bytes]), name: 'plan.pdf', binding: FORM, ip: '203.0.113.7', kinds: ['pdf', 'text'], maxBytes: 10 * MB, ...over });
    const strangers = async () => meta.db.selectFrom('adminium_files').select(['id', 'scan']).where('kind', '=', 'stranger').execute();

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      dataDir = await mkdtemp(join(tmpdir(), 'public-uploads-scan-'));
      storage = createTestFileStore({ dataDir, meta });
      fake = await startFakeClamd();
      warned = [];
      await settingsRepo(meta).set('files.scanner', { via: 'socket', path: fake.path }, { updatedBy: null });
      const scanner = createClamavScanner({ meta, manageGrant: PERMISSIONS.storageManage, checkHost: async () => null });
      uploads = createPublicUploads({ meta, storage, secret: TEST_SECRET, scanner, log: { warn: (_fields, message) => void warned.push(message) } });
    });

    afterEach(async () => {
      await fake.close();
      await handle.destroy();
      await rm(dataDir, { recursive: true, force: true });
    });

    it('refuses what the scanner finds, and keeps nothing of it', async () => {
      expect(await take(BAD, { name: 'sizes.txt' })).toEqual({ ok: false, code: 'found' });
      expect(UPLOAD_REFUSAL_STATUS.found).toBe(422);
      expect(await strangers()).toEqual([]);
      expect(await publicUploadsRepo(meta).keptBytes()).toBe(0);
      expect(warned).toEqual(['public uploads: the malware scanner found something in a file, which was not kept']);
      // What it was handed is the file as it was kept, read back.
      expect(fake.streams.at(-1)?.toString('latin1')).toBe(BAD.toString('latin1'));
    });

    it('keeps a clean file as clean', async () => {
      const taken = await take(PDF);
      expect(taken).toMatchObject({ ok: true, upload: { kind: 'pdf' } });
      expect((await strangers()).map((one) => one.scan)).toEqual(['clean']);
    });

    it('keeps a file the scanner could not answer for as not scanned, sent as bytes to save only', async () => {
      fake.mode = 'down';
      expect(await take(PDF)).toMatchObject({ ok: true });
      const [kept] = await strangers();
      expect(kept?.scan).toBe('not-scanned');
      const file = (await filesRepo(meta).findById(kept!.id))!;
      expect(privateFileHeaders(file)).toMatchObject({ 'content-type': 'application/octet-stream', 'content-disposition': expect.stringMatching(/^attachment;/) as unknown });
      // The same file, clean, opens as what it is.
      expect(privateFileHeaders({ ...file, scan: 'clean' })).toMatchObject({ 'content-type': 'application/pdf', 'content-disposition': expect.stringMatching(/^inline;/) as unknown });
    });

    it('leaves no mark when no scanner is set up, and asks none', async () => {
      await settingsRepo(meta).set('files.scanner', null, { updatedBy: null });
      expect(await take(PDF)).toMatchObject({ ok: true });
      expect((await strangers()).map((one) => one.scan)).toEqual([null]);
      expect(fake.commands).toEqual([]);
    });
  });
}
