// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the public config tells a connected build about its install (plan 92
 * LA29, LA31), over the wire on every engine this run can reach: the app's
 * modules that are on, following the owner's switch; and, on the owner's
 * preview of a surface not open yet only, that the read is a preview and
 * where Studio keeps the install's legal texts. A customer's read says
 * neither.
 */
import { rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PREVIEW_COOKIE } from '../src/surfaces/coming-soon.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function schoolManifest(): Record<string, unknown> {
  return {
    ...invoicingManifest([{ ref: 'courses', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] }]),
    compatibility: { minAdminiumVersion: '0.3.40' },
    modules: [
      { id: 'creator', label: { 'en-US': 'Creator' }, default: 'always' },
      { id: 'academy', label: { 'en-US': 'Academy' }, default: 'on' },
      { id: 'school', label: { 'en-US': 'School' }, default: 'off' },
    ],
    publicAccess: [{ table: 'courses', methods: ['GET'], select: ['id', 'title'] }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
  };
}

const PAGE = { accept: 'text/html', 'sec-fetch-mode': 'navigate' };

describe.each(LEGS)('the public config: shape and preview — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let desk = '';

  const app = () => served.composed.app;
  const staff = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: Record<string, unknown>) =>
    app().inject({ method, url: `/api/v1${url}`, headers: { cookie: desk }, ...(payload === undefined ? {} : { payload }) });
  const config = async (cookie?: string) => {
    const res = await app().inject({ method: 'GET', url: '/api/v1/public/config', headers: served.headers(undefined, { host: 'shop.example', ...(cookie === undefined ? {} : { cookie: `${PREVIEW_COOKIE}=${cookie}` }) }) });
    return { status: res.statusCode, body: res.body, data: (res.json() as { data?: Record<string, unknown> }).data };
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, schoolManifest(), undefined, {
      'customer/index.html': '<!doctype html><html><head><title>School</title></head><body data-side="customer"><div id="root"></div></body></html>',
    });
    const made = h.reply['publicAccess'] as { keyId: string };
    await settingsRepo(h.meta).set('surfaces.domains', { 'shop.example': { appKey: 'studio', side: 'customer' } });
    served = await servePublic(h, made.keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    const owner = await usersRepo(h.meta).create({ email: 'owner@school.dev', name: 'Owner', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    desk = sessionCookie((await app().inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'owner@school.dev', password: ADMIN_PASSWORD } })).headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
  });

  it.skipIf(!available)('names the modules that are on, as the owner switches them (LA29)', async () => {
    const first = await config();
    expect(first.status, first.body).toBe(200);
    expect(first.data?.['modules']).toEqual(['creator', 'academy']);
    expect(first.data?.['preview']).toBeUndefined();
    expect(first.data?.['console']).toBeUndefined();
    const switched = await staff('PUT', '/apps/studio/parts/school', { on: true });
    expect(switched.statusCode, switched.body).toBe(200);
    expect((await config()).data?.['modules']).toEqual(['creator', 'academy', 'school']);
    expect((await staff('PUT', '/apps/studio/parts/academy', { on: false })).statusCode).toBe(200);
    expect((await config()).data?.['modules']).toEqual(['creator', 'school']);
  });

  it.skipIf(!available)("says a read is the owner's preview, with Studio's legal texts, and never to a customer (LA31)", async () => {
    const soon = await staff('PUT', '/surfaces/studio/customer-surfaces', { surfaces: [{ id: 'main', soon: { message: null, opensOn: null } }] });
    expect(soon.statusCode, soon.body).toBe(200);
    const ticket = await staff('POST', '/surfaces/studio/customer-surfaces/main/preview');
    expect(ticket.statusCode, ticket.body).toBe(200);
    const url = new URL((ticket.json() as { url: string }).url);
    const spent = await app().inject({ method: 'GET', url: url.pathname, headers: { host: url.host, ...PAGE } });
    expect(spent.statusCode, spent.body).toBe(303);
    const cookie = /adminium_preview=([^;]+)/.exec(String(spent.headers['set-cookie']))![1]!;

    const previewed = await config(cookie);
    expect(previewed.status, previewed.body).toBe(200);
    expect(previewed.data?.['preview']).toBe(true);
    expect(previewed.data?.['console']).toEqual({ legal: '/studio/legal?scope=studio' });
    // With the server's public address set, the console's own.
    await settingsRepo(h.meta).set('system.publicOrigin', 'https://admin.school.example');
    expect((await config(cookie)).data?.['console']).toEqual({ legal: 'https://admin.school.example/studio/legal?scope=studio' });
    // A visitor is turned away while the surface is coming soon; once open, a customer's read says no preview.
    expect((await config()).status).toBe(404);
    expect((await staff('PUT', '/surfaces/studio/customer-surfaces', { surfaces: [{ id: 'main', soon: null }] })).statusCode).toBe(200);
    const open = await config();
    expect(open.status, open.body).toBe(200);
    expect(open.data?.['preview']).toBeUndefined();
    expect(open.data?.['console']).toBeUndefined();
  });
});
