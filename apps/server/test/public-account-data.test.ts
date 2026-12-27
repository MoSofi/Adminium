// SPDX-License-Identifier: MIT
/**
 * A guest downloads their own data (plan 92 LA25), over the public API of an
 * app installed by the real installer, on every engine: only on an identity
 * that says `download`, only with a mailbox proved minutes ago, as a .zip of
 * what the install keeps under their proved address (their own row and the
 * orders that name them) and nobody else's; audited with counts alone, never
 * kept by a cache.
 */
import { auditRepo, filesRepo, newId } from '@adminium/meta';
import { WORD_FLOORS } from '@adminium/manifest';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createTestFileStore } from './helpers/file-store.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady, shopManifest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

// The words install here as they will once the release runs them.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));

function manifest(): Record<string, unknown> {
  const doc = shopManifest({ entries: (entries) => entries.map((entry) => (entry['table'] === 'customers' && entry['forget'] !== undefined ? { ...entry, download: true } : entry)) });
  doc['compatibility'] = { minAdminiumVersion: WORD_FLOORS['publicAccess.download'] };
  // From the mail-class floor on, each kind of mail says its class.
  (doc['outbox'] as Record<string, unknown>)['classes'] = { 'order-placed': 'service' };
  // Where a person's rows are, as the privacy download reads them: the people table, and the orders that copy them.
  doc['people'] = [{ table: 'customers', kind: 'people', email: 'email', name: 'name', copies: [{ table: 'orders', column: 'email', holds: 'email', via: 'customer_id' }, { table: 'orders', column: 'note', holds: 'details', via: 'customer_id' }] }];
  return doc;
}

describe.each(LEGS)("a guest's own data — %s", (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let link: Served;
  let g: ReturnType<typeof guest>;
  let own: ReturnType<typeof guest>;
  let customers: string;
  let orders: string;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    await mailReady(h.meta);
    customers = h.real('customers');
    orders = h.real('orders');
    await h.rows(`insert into ${customers} (email, name, phone) values ('mia@okada.io', 'Mia', '+44 7700 900123'), ('noor@example.com', 'Noor', null)`);
    await h.rows(`insert into ${orders} (customer_id, email, name, note, status) values (1, 'mia@okada.io', 'Mia', 'Two coffees', 'placed'), (2, 'noor@example.com', 'Noor', 'Tea', 'placed')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!, { ADMINIUM_DATA_DIR: h.dataDir });
    link = await servePublic(h, keys['link']!);
    g = guest(shop, h);
    own = guest(link, h, 50_000);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await link.close();
    await h.close();
  });

  const download = (session: string) => g.request('GET', '/account/data', { session });

  it.skipIf(!available)('answers the person their own rows as a .zip, and nobody else\'s', async () => {
    const session = await g.signIn('mia@okada.io');
    const res = await download(session);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(String(res.headers['content-disposition'])).toMatch(/^attachment; filename="my-data-\d{4}-\d{2}-\d{2}\.zip"$/);
    const files = unzipSync(new Uint8Array(res.rawPayload));
    const all = Object.values(files).map((bytes) => strFromU8(bytes)).join('\n');
    expect(all).toContain('mia@okada.io');
    expect(all).toContain('Two coffees');
    expect(all).not.toContain('noor@example.com');
    expect(all).not.toContain('Tea');
    // Audited with counts alone.
    const entry = (await auditRepo(h.meta).list({ action: 'public.account.downloaded' }))[0];
    expect(entry).toBeDefined();
    expect(JSON.stringify(entry)).not.toContain('Two coffees');
  });

  it.skipIf(!available)('hands back the pictures they gave, and not what the business put on their row or somebody else gave', async () => {
    const storage = createTestFileStore({ dataDir: h.dataDir, meta: h.meta });
    const keep = async (filename: string, id: number, uploadedBy: string | null) => {
      const fileId = newId('file');
      const bytes = await storage.write({ id: fileId, kind: 'upload', filename, mime: 'image/png', bytes: `bytes of ${filename}` });
      await filesRepo(h.meta).create({ id: fileId, storageKey: bytes.storageKey, filename, mime: 'image/png', sizeBytes: bytes.sizeBytes, sha256: bytes.sha256, kind: 'upload', uploadedBy, attachedAt: Date.now(), entity: { connectionId: h.connectionId, table: customers, pk: { id }, label: String(id) } } as never);
      return fileId;
    };
    const mine = await keep('me on the pier.png', 1, null);
    const owner = (await h.meta.db.selectFrom('adminium_users').select('id').executeTakeFirstOrThrow()).id;
    const staff = await keep('note-by-staff.png', 1, owner);
    const binned = await keep('old.png', 1, null);
    await filesRepo(h.meta).markDeleted(binned);
    await keep('noor.png', 2, null);
    const res = await download(await g.signIn('mia@okada.io'));
    expect(res.statusCode, res.body).toBe(200);
    const files = unzipSync(new Uint8Array(res.rawPayload));
    expect(Object.keys(files).filter((name) => name.startsWith('files/'))).toEqual([`files/${mine}-me on the pier.png`]);
    expect(strFromU8(files[`files/${mine}-me on the pier.png`]!)).toBe('bytes of me on the pier.png');
    const listed = JSON.parse(strFromU8(files['files.json']!)) as { id: string; file: string | null; whyNot: string | null }[];
    expect(listed.find((one) => one.id === mine)).toMatchObject({ whyNot: null });
    for (const id of [staff, binned]) expect(listed.find((one) => one.id === id)).toMatchObject({ file: null, whyNot: expect.stringContaining('ask for it') });
    expect(listed).toHaveLength(3);
  });

  it.skipIf(!available)('asks for a mailbox proved minutes ago', async () => {
    const session = await g.signIn('noor@example.com');
    await h.meta.db.updateTable('adminium_public_sessions').set({ createdAt: Date.now() - 11 * 60_000 }).execute();
    const res = await download(session);
    expect(res.statusCode).toBe(403);
    expect(shop.codeOf(res)).toBe('PUBLIC_CODE_STEP_UP');
  });

  it.skipIf(!available)("refuses a row's own link, and a stranger", async () => {
    const made = await g.request('POST', `/records/${orders}_verified_2`, { payload: { values: { email: 'lena@example.com', name: 'Lena' } }, proof: 'write' });
    expect(made.statusCode, made.body).toBe(201);
    const byLink = await own.request('GET', '/account/data', { session: (made.json() as { link: { session: string } }).link.session });
    expect(byLink.statusCode).toBe(403);
    expect((await g.request('GET', '/account/data')).statusCode).toBe(404);
  });
});
