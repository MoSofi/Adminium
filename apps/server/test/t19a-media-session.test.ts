// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a signed media link
 * outlives the gate's per-request checks of its session. `sessionAlive`
 * (`routes/public/index.ts`, used by `GET /public/media/:token`) reads the
 * session row only (expiry, ended, key), never what the gate asks again on
 * every request (`foundSessionStillTheirs`, `linkSessionStillTheirs`,
 * `sharedRowOpen`, the surface's audience). A found session mints a link;
 * its row then changes so the gate refuses that person's sessions; the link
 * plays on. Fails today; passes once fixed.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { filesRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { mp4 } from './media-files.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const fileRule = { file: { accept: ['mp4'], maxBytes: 1024 * 1024 } };

/** `public-media.test.ts`'s course, cut to one gated lesson. */
function manifest(): Record<string, unknown> {
  const m = {
    ...invoicingManifest([
      { ref: 'clients', columns: [id, { ref: 'email', type: 'text', maxLength: 254, unique: true }, { ref: 'name', type: 'text', maxLength: 120 }] },
      { ref: 'deliverables', columns: [id, { ref: 'client_id', type: 'fk', references: 'clients' }] },
      { ref: 'lessons', columns: [id, { ref: 'deliverable_id', type: 'fk', references: 'deliverables' }, { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: fileRule }] },
    ]),
    publicAccess: [
      { table: 'clients', methods: ['GET'], select: ['name'], claim: { match: ['email', 'name'] } },
      { table: 'deliverables', methods: ['GET'], select: ['id'], claimedBy: { table: 'clients', column: 'client_id' } },
      { table: 'lessons', methods: ['GET'], select: ['id', 'film'], media: ['film'], visibleWith: { table: 'deliverables', via: 'deliverable_id' } },
    ],
  };
  ((m as Record<string, unknown>)['compatibility'] as Record<string, unknown>)['minAdminiumVersion'] = '0.4.0-rc.16';
  return m;
}

describe.each(LEGS)('a media link after its session stopped being theirs — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let dataDir: string;
  const FILM = mp4(30);
  const lessons = () => `${h.real('lessons')}_claimed`;
  const play = (path: string) => served.composed.app.inject({ method: 'GET', url: `/api/v1${path}`, headers: { range: 'bytes=0-99' } });
  const claim = async () => {
    const res = await served.post('/claim', { match: { email: 'ada@example.com', name: 'Ada' } });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { session: string } }).data.session;
  };

  beforeAll(async () => {
    if (!available) return;
    dataDir = await mkdtemp(join(tmpdir(), 't19a-media-'));
    h = await installInvoicing(dialect, manifest());
    const keyId = (h.reply['publicAccess'] as { keyId: string }).keyId;
    served = await servePublic(h, keyId, { ADMINIUM_DATA_DIR: dataDir });
    const desk = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } });
    const cookie = sessionCookie(login.headers['set-cookie']);
    const up = await served.composed.app.inject({ method: 'POST', url: `/api/v1/files?filename=one.mp4&connectionId=${h.connectionId}`, headers: { cookie, 'content-type': 'video/mp4' }, payload: FILM });
    expect(up.statusCode, up.body).toBe(201);
    const file = (up.json() as { data: { id: string } }).data.id;
    const t = h.real;
    await h.rows(`insert into ${t('clients')} (email, name) values ('ada@example.com', 'Ada')`);
    await h.rows(`insert into ${t('deliverables')} (client_id) values (1)`);
    await h.rows(`insert into ${t('lessons')} (deliverable_id, film) values (1, '${file}')`);
    const writer = await writerFor(h);
    await filesRepo(h.meta).attach(file, { connectionId: h.connectionId, table: writer.targetOf('lessons').table.id, pk: { id: 1 }, label: '1' });
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
    await rm(dataDir, { recursive: true, force: true });
  });

  it.skipIf(!available)('stops a found session’s media link once its row no longer holds what found it', async () => {
    // Two sessions found by the same details: one mints the link, the other shows what the gate now says.
    const withLink = await claim();
    const control = await claim();
    const asked = await served.post(`/media/${lessons()}/1/film`, {}, withLink);
    expect(asked.statusCode, asked.body).toBe(200);
    const path = (asked.json() as { data: { path: string } }).data.path;
    expect((await play(path)).statusCode).toBe(206);
    expect((await served.get(`/records/${lessons()}`, control)).statusCode).toBe(200);

    // The desk corrects Ada's name, directly (an import, a database tool): her found sessions are no longer hers.
    await h.rows(`update ${h.real('clients')} set name = 'Ada King' where id = 1`);
    const read = await served.get(`/records/${lessons()}`, control);
    expect(read.statusCode, 'control: the gate still let the found session read').not.toBe(200);

    // The film the other session's link names plays on.
    const res = await play(path);
    expect([401, 404], `media link still played (${String(res.statusCode)})`).toContain(res.statusCode);
  });
});
