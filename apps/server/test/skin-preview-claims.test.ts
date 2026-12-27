// SPDX-License-Identifier: MIT
/**
 * A skin tried on a live shop before it goes live ("Preview on my shop"): the
 * preview ticket carries a skin claim, a stored package (`key@version`) or a
 * draft staged in memory; spent on the shop's own host, its cookie makes that
 * one browser's pages wear the claimed skin, `no-store`, with the preview
 * bar, while every shopper keeps the shop's own look. A live surface opens
 * no preview without a skin; a package for another app, a gone draft, a draft
 * staged by someone else, and staging without the Designer, are refused.
 */
import { manifestsRepo, rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createAddOnStore, sha512Integrity } from '../src/add-ons/store.js';
import { forgetSkinVerdicts } from '../src/skins/state.js';
import { packageTarball } from './app-bundle-helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const id = { ref: 'id', type: 'int', role: 'pk' };
const PAGE = { accept: 'text/html', 'sec-fetch-mode': 'navigate' };

const CONTRACT = {
  app: 'studio', contract: '1.0', kit: '1.0', container: 'shop', reservedFaces: ['Manrope'], routes: ['home'], hosts: {},
  slots: { announcement: { props: { text: { kind: 'text' } } } }, screens: { rules: [], bare: [] }, rulesSlots: ['announcement'],
};
const COLORS = {
  '--bg': '#ffffff', '--surface': '#ffffff', '--surface-2': '#fafafa', '--surface-3': '#f4f4f4', '--border': '#dddddd', '--border-strong': '#bbbbbb', '--border-control': '#767676',
  '--fg': '#111111', '--fg-muted': '#444444', '--fg-subtle': '#555555', '--accent': '#1f4b36', '--accent-fg': '#ffffff', '--accent-2': '#d8c299', '--accent-2-fg': '#1a2a20',
  '--pos': '#1c6a43', '--warn': '#7a4a00', '--danger': '#b0281e', '--info': '#235a8c', '--shadow-color': 'rgba(0, 0, 0, .2)',
};
const skinJson = (name: string) => JSON.stringify({ kit: '1.0', of: { app: 'studio', contract: '1.0' }, name, tokens: { light: COLORS, dark: COLORS }, slots: { announcement: { t: 'row', c: [{ t: 'text', text: '{text}' }] } } });
const skinManifest = (key: string, app = 'studio') => ({
  kind: 'add-on', manifestVersion: 1, key, name: key, version: '1.0.0', publisher: { id: 'local', name: 'A studio' }, license: 'MIT',
  description: { key: 'd', fallback: 'A look.' }, categories: ['skin'], compatibility: { minAdminiumVersion: '0.3.0' },
  addOn: { attaches: [{ app }], connect: { kind: 'none' }, skin: { of: { app, contract: '1.0' }, data: 'skin.json', assets: [] } },
});

describe.each(LEGS)('a skin tried on a live shop — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let desk = '';
  let clerk = '';
  const app = () => served.composed.app;
  const staff = (method: 'GET' | 'POST' | 'PUT', url: string, cookie: string, payload?: Record<string, unknown>) => app().inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload === undefined ? {} : { payload }) });
  const config = (cookie?: string) => app().inject({ method: 'GET', url: '/surface-config.json', headers: { host: 'shop.example', ...(cookie === undefined ? {} : { cookie: `adminium_preview=${cookie}` }) } });
  /** Ask for a ticket and spend it on the shop's host: the cookie. */
  const spend = async (skin: Record<string, string>, cookie = desk) => {
    const res = await staff('POST', '/surfaces/studio/customer-surfaces/main/preview', cookie, { skin });
    expect(res.statusCode, res.body).toBe(200);
    const url = new URL((res.json() as { url: string }).url);
    const spent = await app().inject({ method: 'GET', url: url.pathname, headers: { host: 'shop.example', ...PAGE } });
    expect(spent.statusCode, spent.body).toBe(303);
    return /adminium_preview=([^;]+)/.exec(String(spent.headers['set-cookie']))![1]!;
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, {
      ...invoicingManifest([{ ref: 'products', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] }]),
      publicAccess: [{ table: 'products', methods: ['GET'], select: ['id', 'title'] }],
      frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }, { side: 'customer', kind: 'spa', entry: 'index.html', skin: { contract: '1.0' } }],
    }, undefined, {
      'customer/index.html': '<!doctype html><html><head><title>Shop</title></head><body><div id="root"></div></body></html>',
      'customer/skin-contract.json': JSON.stringify(CONTRACT),
    });
    const made = h.reply['publicAccess'] as { keyId: string };
    await settingsRepo(h.meta).set('surfaces.domains', { 'shop.example': { appKey: 'studio', side: 'customer' } });
    // Three packages on the server: Salt and Kiln for this app, Elsewhere for another.
    const store = createAddOnStore({ dataDir: h.dataDir });
    for (const [key, app] of [['local-salt-skin', 'studio'], ['local-kiln-skin', 'studio'], ['local-elsewhere-skin', 'other']] as const) {
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(skinManifest(key, app)), 'skin.json': skinJson(key) });
      await store.stage({ key, version: '1.0.0', tarball, expectedIntegrity: sha512Integrity(tarball) });
      await manifestsRepo(h.meta, IDENTITY).install({ manifestKey: key, version: '1.0.0', kind: 'add-on', source: 'upload', scopeKey: h.connectionId, connectionId: h.connectionId, document: skinManifest(key, app) });
    }
    served = await servePublic(h, made.keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    const deskUser = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(deskUser.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    desk = sessionCookie((await app().inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } })).headers['set-cookie']);
    const role = await rolesRepo(h.meta).create({ slug: 'shop-clerk', name: 'Shop clerk' });
    const { permissionsRepo } = await import('@adminium/meta');
    await permissionsRepo(h.meta).grant(role.id, 'app', 'studio', { staff: true } as never);
    const clerkUser = await usersRepo(h.meta).create({ email: 'clerk@studio.dev', name: 'Clerk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(clerkUser.id, role.id);
    clerk = sessionCookie((await app().inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'clerk@studio.dev', password: ADMIN_PASSWORD } })).headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    forgetSkinVerdicts();
    await served.close();
    await h.close();
  });

  it.skipIf(!available)('opens no preview of a live surface without a skin, nor for a package of another app', async () => {
    const plain = await staff('POST', '/surfaces/studio/customer-surfaces/main/preview', desk);
    expect(plain.statusCode).toBe(409);
    expect(plain.body).toContain('SURFACE_NOT_COMING_SOON');
    expect((await staff('POST', '/surfaces/studio/customer-surfaces/main/preview', desk, { skin: { pkg: 'local-elsewhere-skin@1.0.0' } })).statusCode).toBe(404);
    expect((await staff('POST', '/surfaces/studio/customer-surfaces/main/preview', desk, { skin: { pkg: 'local-nothing@1.0.0' } })).statusCode).toBe(404);
    expect((await staff('POST', '/surfaces/studio/customer-surfaces/main/preview', desk, { skin: { draft: 'x'.repeat(24) } })).statusCode).toBe(404);
  });

  it.skipIf(!available)('wears a stored package in one browser only, never cached, with the bar', async () => {
    expect((await config()).json().skin).toBeUndefined();
    const cookie = await spend({ pkg: 'local-kiln-skin@1.0.0' });
    const worn = await config(cookie);
    const skin = (worn.json() as { skin?: { key: string; base: string } }).skin;
    expect(skin?.key).toBe('local-kiln-skin');
    const data = await app().inject({ method: 'GET', url: `${skin!.base}skin.json`, headers: { host: 'shop.example', cookie: `adminium_preview=${cookie}` } });
    expect(data.statusCode).toBe(200);
    expect(data.headers['cache-control']).toBe('no-store');
    // Without the cookie: the shop's own look, and the file is no file.
    expect((await config()).json().skin).toBeUndefined();
    expect((await app().inject({ method: 'GET', url: `${skin!.base}skin.json`, headers: { host: 'shop.example' } })).statusCode).toBe(404);
    const page = await app().inject({ method: 'GET', url: '/', headers: { host: 'shop.example', ...PAGE, cookie: `adminium_preview=${cookie}` } });
    expect(page.body).toContain('/_preview/end');
    // Ending it takes the cookie away.
    const ended = await app().inject({ method: 'GET', url: '/_preview/end', headers: { host: 'shop.example', ...PAGE } });
    expect(ended.statusCode).toBe(303);
    expect(String(ended.headers['set-cookie'])).toContain('Max-Age=0');
  });

  it.skipIf(!available)('wears a draft staged by the same person, and refuses staging without the Designer', async () => {
    const files = { 'skin.json': Buffer.from(skinJson('Draft one')).toString('base64') };
    expect((await staff('PUT', '/surfaces/studio/customer-surfaces/main/skin-draft', clerk, { files })).statusCode).toBe(403);
    const bad = await staff('PUT', '/surfaces/studio/customer-surfaces/main/skin-draft', desk, { files: { ...files, 'app.js': 'eA==' } });
    expect(bad.statusCode).toBe(422);
    const staged = await staff('PUT', '/surfaces/studio/customer-surfaces/main/skin-draft', desk, { files });
    expect(staged.statusCode, staged.body).toBe(200);
    const { draftId } = staged.json() as { draftId: string };
    const cookie = await spend({ draft: draftId });
    const skin = (await config(cookie)).json().skin as { key: string; base: string };
    expect(skin.key).toBe(`draft-${draftId}`);
    const data = await app().inject({ method: 'GET', url: `${skin.base}skin.json`, headers: { host: 'shop.example', cookie: `adminium_preview=${cookie}` } });
    expect(data.json().name).toBe('Draft one');
    // Staging again replaces it: the old draft is gone.
    const again = await staff('PUT', '/surfaces/studio/customer-surfaces/main/skin-draft', desk, { files: { 'skin.json': Buffer.from(skinJson('Draft two')).toString('base64') } });
    expect((again.json() as { draftId: string }).draftId).not.toBe(draftId);
    expect((await config(cookie)).json().skin).toBeUndefined();
    // Someone else's draft is not theirs to preview.
    expect((await staff('POST', '/surfaces/studio/customer-surfaces/main/preview', clerk, { skin: { draft: (again.json() as { draftId: string }).draftId } })).statusCode).toBe(404);
  });

  it.skipIf(!available)('uses a skin on every install, chooses it for every install, and keeps its last copy while chosen', async () => {
    // An installed skin on no shop yet names the shops of its app it can be put on, and none once it is there.
    const state = async (key: string) => (await staff('GET', `/add-ons/${key}/skin`, desk)).json() as { free: string[]; shops: { app: string }[] };
    expect(await state('local-salt-skin')).toMatchObject({ free: ['studio'], shops: [] });
    expect((await state('local-elsewhere-skin')).free).toEqual([]);
    // A shop that already wears one skin wears the one used on it next: "Use on this shop" is its own choice.
    expect((await staff('POST', '/add-ons/skins/local-salt-skin/use', desk, { version: '1.0.0', installs: ['studio'] })).statusCode).toBe(200);
    expect(((await config()).json().skin as { key: string }).key).toBe('local-salt-skin');
    expect(await state('local-salt-skin')).toMatchObject({ free: [], shops: [{ app: 'studio' }] });
    const use = await staff('POST', '/add-ons/skins/local-kiln-skin/use', desk, { version: '1.0.0', installs: 'all' });
    expect(use.statusCode, use.body).toBe(200);
    expect((use.json() as { app: string; installs: { address: string }[] }).installs.map((i) => i.address)).toEqual(['studio']);
    expect(((await config()).json().skin as { key: string }).key).toBe('local-kiln-skin');
    expect((await staff('GET', '/surfaces/studio/customer-surfaces', desk)).json()).toMatchObject({ installSkin: 'local-kiln-skin' });
    // The skins list names each app's shops, what "Use on…" chooses from.
    const listed = await staff('GET', '/add-ons/skins?app=studio', desk);
    expect(listed.statusCode, listed.body).toBe(200);
    expect((listed.json() as { installs: Record<string, string[]> }).installs).toEqual({ studio: ['studio'] });
    // Another app's skin, an address of another app: refused.
    expect((await staff('POST', '/add-ons/skins/local-elsewhere-skin/use', desk, { version: '1.0.0', installs: ['studio'] })).statusCode).toBe(422);

    // The switch needs both permissions: the clerk has neither.
    expect((await staff('PUT', '/add-ons/skins/every-install/studio', clerk, { skin: { key: 'local-kiln-skin', version: '1.0.0' } })).statusCode).toBe(403);
    expect((await staff('PUT', '/add-ons/skins/every-install/studio', desk, { skin: { key: 'local-elsewhere-skin', version: '1.0.0' } })).statusCode).toBe(404);
    const on = await staff('PUT', '/add-ons/skins/every-install/studio', desk, { skin: { key: 'local-kiln-skin', version: '1.0.0' } });
    expect(on.statusCode, on.body).toBe(200);
    expect(on.json()).toMatchObject({ appKey: 'studio', skin: { key: 'local-kiln-skin', version: '1.0.0' }, installs: [{ address: 'studio', follows: ['main'], keeps: [] }] });
    const worn = (await config()).json().skin as { key: string; set?: string };
    expect([worn.key, worn.set]).toEqual(['local-kiln-skin', 'server']);

    // Its last copy can't be uninstalled while chosen.
    const gone = await app().inject({ method: 'DELETE', url: '/api/v1/add-ons/local-kiln-skin', headers: { cookie: desk }, payload: {} });
    expect(gone.statusCode, gone.body).toBe(409);
    expect(gone.body).toContain('SKIN_FOR_EVERY_INSTALL');

    const off = await staff('PUT', '/add-ons/skins/every-install/studio', desk, { skin: null });
    expect((off.json() as { skin: unknown }).skin).toBeNull();
  });
});
