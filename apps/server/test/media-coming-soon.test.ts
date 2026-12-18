// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A signed media link while its address is coming soon. The public gate
 * refuses every door of a coming-soon address asked from another host, but
 * for the owner's preview; a film link made before the address went back to
 * coming soon is a door too, and is refused as the gate refuses it: 404
 * `SURFACE_COMING_SOON` from another host, playing for the owner's preview on
 * the address's own host.
 */
import { filesRepo, rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PREVIEW_COOKIE } from '../src/surfaces/coming-soon.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { mp4 } from './media-files.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const fileRule = { file: { accept: ['mp4'], maxBytes: 1024 * 1024 } };
const PAGE = { accept: 'text/html', 'sec-fetch-mode': 'navigate' };

/** A shop with an open trailer, its customer side served at shop.example. */
function shopManifest(): Record<string, unknown> {
  const m: Record<string, unknown> = {
    ...invoicingManifest([{ ref: 'trailers', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }, { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: fileRule }] }]),
    publicAccess: [{ table: 'trailers', methods: ['GET'], select: ['id', 'title', 'film'], media: ['film'] }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
  };
  (m['compatibility'] as Record<string, unknown>)['minAdminiumVersion'] = '0.4.0-rc.16';
  return m;
}

describe.each(LEGS)('a media link while its address is coming soon — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let desk = '';

  const app = () => served.composed.app;
  const staff = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: Record<string, unknown>) =>
    app().inject({ method, url: `/api/v1${url}`, headers: { cookie: desk }, ...(payload === undefined ? {} : { payload }) });
  const play = (path: string, headers: Record<string, string> = {}) => app().inject({ method: 'GET', url: `/api/v1${path}`, headers: { range: 'bytes=0-99', ...headers } });

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shopManifest(), undefined, {
      'customer/index.html': '<!doctype html><html><head><title>Shop</title></head><body data-side="customer"><div id="root"></div></body></html>',
    });
    await settingsRepo(h.meta).set('surfaces.domains', { 'shop.example': { appKey: 'studio', side: 'customer' } });
    served = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    const user = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    desk = sessionCookie((await app().inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } })).headers['set-cookie']);
    const up = await app().inject({ method: 'POST', url: `/api/v1/files?filename=trailer.mp4&connectionId=${h.connectionId}`, headers: { cookie: desk, 'content-type': 'video/mp4' }, payload: mp4(20, 5) });
    expect(up.statusCode, up.body).toBe(201);
    const file = (up.json() as { data: { id: string } }).data.id;
    await h.rows(`insert into ${h.real('trailers')} (title, film) values ('Open day', '${file}')`);
    const writer = await writerFor(h);
    await filesRepo(h.meta).attach(file, { connectionId: h.connectionId, table: writer.targetOf('trailers').table.id, pk: { id: 1 }, label: '1' });
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
  });

  it.skipIf(!available)('refuses a film link from another host while coming soon, and plays it to the owner’s preview', async () => {
    // Made while the shop is live, and playing.
    const asked = await served.post(`/media/${h.real('trailers')}/1/film`, {});
    expect(asked.statusCode, asked.body).toBe(200);
    const path = (asked.json() as { data: { path: string } }).data.path;
    expect((await play(path)).statusCode).toBe(206);

    // The owner puts the shop back to coming soon.
    const saved = await staff('PUT', '/surfaces/studio/customer-surfaces', { surfaces: [{ id: 'main', soon: { message: 'Soon.', opensOn: '2027-03-01' } }] });
    expect(saved.statusCode, saved.body).toBe(200);
    // Control: the gate refuses the entry itself from another host.
    expect(served.codeOf(await served.get(`/records/${h.real('trailers')}`))).toBe('SURFACE_COMING_SOON');

    const res = await play(path);
    expect(res.statusCode, `the film played while coming soon (${String(res.statusCode)})`).toBe(404);
    expect((res.json() as { error: { code: string } }).error.code).toBe('SURFACE_COMING_SOON');

    // The owner's preview, on the address's own host, plays it as the gate lets the preview through.
    const ticket = await staff('POST', '/surfaces/studio/customer-surfaces/main/preview');
    expect(ticket.statusCode, ticket.body).toBe(200);
    const url = new URL((ticket.json() as { url: string }).url);
    const spent = await app().inject({ method: 'GET', url: url.pathname, headers: { host: url.host, ...PAGE } });
    expect(spent.statusCode, spent.body).toBe(303);
    const cookie = /adminium_preview=([^;]+)/.exec(String(spent.headers['set-cookie']))![1]!;
    const previewed = await play(path, { host: 'shop.example', cookie: `${PREVIEW_COOKIE}=${cookie}` });
    expect(previewed.statusCode, previewed.body).toBe(206);
  });
});
