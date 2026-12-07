// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Designer's skin preview, framed on the preview's own address (PV-1).
 *
 * A skin session's frame is opened by a one-use ticket spent on the preview's
 * name: it sets a partitioned cookie standing for the person's drafts of one
 * address, and signs nobody in. There, and only there, the shop's pages wear
 * the newest draft (staging again needs no new ticket), every page carries
 * the frame's helper first in its head, and a coming-soon address opens. The
 * shop's own host never reads the cookie.
 */
import { rolesRepo, usersRepo } from '@adminium/meta';
import cookie from '@fastify/cookie';
import { fastify } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { registerPreview } from '../src/designer/preview.js';
import { createSkinDrafts, SKIN_FRAME_COOKIE, SKIN_FRAME_SCRIPT, skinFrameOfCookies } from '../src/skins/drafts.js';
import { forgetSkinVerdicts } from '../src/skins/state.js';
import { withSkinFrameScript } from '../src/surfaces/preview-mark.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const PAGE = { accept: 'text/html', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'iframe' };
const OWN = 'studio.example.test';
const PREVIEW = 'preview.other-example.test';

const CONTRACT = {
  app: 'studio', contract: '1.0', kit: '1.0', container: 'shop', reservedFaces: ['Manrope'], routes: ['home'], hosts: {},
  slots: { announcement: { props: { text: { kind: 'text' } } } }, screens: { rules: [], bare: [] }, rulesSlots: ['announcement'],
  looks: [{ id: 'poster', name: 'Poster', author: 'the Studio authors' }],
};
const COLORS = {
  '--bg': '#ffffff', '--surface': '#ffffff', '--surface-2': '#fafafa', '--surface-3': '#f4f4f4', '--border': '#dddddd', '--border-strong': '#bbbbbb', '--border-control': '#767676',
  '--fg': '#111111', '--fg-muted': '#444444', '--fg-subtle': '#555555', '--accent': '#1f4b36', '--accent-fg': '#ffffff', '--accent-2': '#d8c299', '--accent-2-fg': '#1a2a20',
  '--pos': '#1c6a43', '--warn': '#7a4a00', '--danger': '#b0281e', '--info': '#235a8c', '--shadow-color': 'rgba(0, 0, 0, .2)',
};
const skinJson = (name: string) => JSON.stringify({ kit: '1.0', of: { app: 'studio', contract: '1.0' }, name, tokens: { light: COLORS, dark: COLORS }, slots: { announcement: { t: 'row', c: [{ t: 'text', text: '{text}' }] } } });

describe('the frame’s pieces', () => {
  it('a frame stands for the newest draft of its session and address, until it is old', () => {
    let now = 1_000;
    const drafts = createSkinDrafts(() => now);
    const files = (name: string) => new Map([['skin.json', Buffer.from(skinJson(name))]]);
    expect(drafts.latestOf('s1', 'studio')).toBeNull();
    const first = drafts.stage({ appKey: 'studio', sessionId: 's1', address: 'studio', files: files('One') });
    drafts.stage({ appKey: 'studio', sessionId: 's2', address: 'studio', files: files('Theirs') });
    expect(drafts.latestOf('s1', 'studio')).toBe(first.id);
    const second = drafts.stage({ appKey: 'studio', sessionId: 's1', address: 'studio', files: files('Two') });
    expect(drafts.latestOf('s1', 'studio')).toBe(second.id);
    const token = drafts.openFrame({ appKey: 'studio', sessionId: 's1', address: 'studio', parentOrigin: `https://${OWN}` });
    expect(drafts.frameOf(token)?.address).toBe('studio');
    expect(skinFrameOfCookies(drafts, `a=b; ${SKIN_FRAME_COOKIE}=${token}`)?.sessionId).toBe('s1');
    expect(skinFrameOfCookies(drafts, `${SKIN_FRAME_COOKIE}=nope`)).toBeNull();
    expect(skinFrameOfCookies(drafts, undefined)).toBeNull();
    now += 5 * 60 * 60_000;
    expect(drafts.frameOf(token)).toBeNull();
  });

  it('a frame copying a built-in look wears it until the look is copied, and only that session’s frames stop', () => {
    const drafts = createSkinDrafts();
    const copying = drafts.openFrame({ appKey: 'studio', sessionId: 's1', address: 'studio', parentOrigin: `https://${OWN}`, look: 'poster' });
    const theirs = drafts.openFrame({ appKey: 'studio', sessionId: 's2', address: 'studio', parentOrigin: `https://${OWN}`, look: 'poster' });
    expect(drafts.frameOf(copying)?.look).toBe('poster');
    drafts.wearDrafts('s1', 'studio');
    expect(drafts.frameOf(copying)?.look).toBeUndefined();
    expect(drafts.frameOf(theirs)?.look).toBe('poster');
  });

  it('puts the helper first in the head, told the one origin it reports to', () => {
    const page = '<!doctype html><html><head lang="x"><title>Shop</title><script type="module" src="/a.js"></script></head><body></body></html>';
    const framed = withSkinFrameScript(page, 'https://own.example.test"><script>x</script>');
    expect(framed).toContain(`<head lang="x"><script src="${SKIN_FRAME_SCRIPT}" data-parent="https://own.example.test&quot;&gt;&lt;script&gt;x&lt;/script&gt;"></script><title>`);
    expect(withSkinFrameScript('<p>no head</p>', 'https://own.example.test')).toBeNull();
  });

  it('spends a skin ticket on the preview’s name into the frame’s cookie, and signs nobody in', async () => {
    const app = fastify();
    await app.register(cookie, { secret: 'a-test-secret-a-test-secret-a-test' });
    const drafts = createSkinDrafts();
    app.decorate('skinDrafts', drafts);
    const tickets = registerPreview(app, { meta: null as never, onPreview: (request) => request.host === PREVIEW });
    await app.ready();
    const ticket = tickets.issueSkin({ appKey: 'studio', sessionId: 's1', address: 'studio', parentOrigin: `https://${OWN}` });
    const to = encodeURIComponent('/apps/studio/customer/');
    // Not on the preview's name: nothing.
    expect((await app.inject({ method: 'GET', url: `/designer-preview/enter?ticket=${ticket}&to=${to}`, headers: { host: OWN } })).statusCode).toBe(404);
    const spent = await app.inject({ method: 'GET', url: `/designer-preview/enter?ticket=${ticket}&to=${to}`, headers: { host: PREVIEW } });
    expect(spent.statusCode).toBe(303);
    expect(spent.headers.location).toBe('/apps/studio/customer/');
    const set = String(spent.headers['set-cookie']);
    expect(set).toMatch(new RegExp(`^${SKIN_FRAME_COOKIE}=`));
    expect(set).toContain('SameSite=None');
    expect(set).toContain('Partitioned');
    expect(set).toContain('HttpOnly');
    expect(set).not.toContain('adminium_session');
    const token = /=([^;]+)/.exec(set)![1]!;
    expect(drafts.frameOf(token)).toMatchObject({ appKey: 'studio', sessionId: 's1', address: 'studio', parentOrigin: `https://${OWN}` });
    // One use.
    expect((await app.inject({ method: 'GET', url: `/designer-preview/enter?ticket=${ticket}&to=${to}`, headers: { host: PREVIEW } })).statusCode).toBe(401);
    // The helper: the kit's DOM checks and the driver, on the preview's name only.
    const script = await app.inject({ method: 'GET', url: SKIN_FRAME_SCRIPT, headers: { host: PREVIEW } });
    expect(script.statusCode).toBe(200);
    expect(script.headers['content-type']).toContain('javascript');
    expect(script.body).toContain('AdminiumSkinKitDom');
    expect(script.body).toContain('adminium:skin-frame');
    // It reads a built-in look off the page when the Designer asks, with the kit's reader.
    expect(script.body).toContain('adminium:skin-copy');
    expect(script.body).toContain('adminium:skin-copied');
    expect(script.body).toContain('readBuiltInSkin');
    // A look ticket opens a frame wearing the look.
    const looking = tickets.issueSkin({ appKey: 'studio', sessionId: 's1', address: 'studio', parentOrigin: `https://${OWN}`, look: 'poster' });
    const lookSet = String((await app.inject({ method: 'GET', url: `/designer-preview/enter?ticket=${looking}&to=${to}`, headers: { host: PREVIEW } })).headers['set-cookie']);
    expect(drafts.frameOf(/=([^;]+)/.exec(lookSet)![1]!)?.look).toBe('poster');
    expect((await app.inject({ method: 'GET', url: SKIN_FRAME_SCRIPT, headers: { host: OWN } })).statusCode).toBe(404);
    await app.close();
  });
});

// The whole server: one dialect is enough, the frame touches no app data.
describe.each(LEGS.slice(0, 1))('a shop in the Designer’s frame — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let desk = '';
  const app = () => served.composed.app;
  const onPreview = (url: string, cookieValue?: string) =>
    app().inject({ method: 'GET', url, headers: { host: PREVIEW, ...PAGE, ...(cookieValue === undefined ? {} : { cookie: `${SKIN_FRAME_COOKIE}=${cookieValue}` }) } });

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
    served = await servePublic(h, made.keyId, { ADMINIUM_DATA_DIR: h.dataDir, ADMINIUM_PUBLIC_ORIGIN: `https://${OWN}`, ADMINIUM_PREVIEW_ORIGIN: `https://${PREVIEW}` });
    const deskUser = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(deskUser.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    desk = sessionCookie((await app().inject({ method: 'POST', url: '/api/v1/auth/login', headers: { host: OWN }, payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } })).headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    forgetSkinVerdicts();
    await served.close();
    await h.close();
  });

  it.skipIf(!available)('wears a built-in look for the frame copying it alone: `look` in its config, no skin, no skin files, in production too', async () => {
    const res = await app().inject({ method: 'PUT', url: '/api/v1/surfaces/studio/customer-surfaces/main/skin-draft', headers: { host: OWN, cookie: desk }, payload: { files: { 'skin.json': Buffer.from(skinJson('Blank start')).toString('base64') } } });
    expect(res.statusCode, res.body).toBe(200);
    const draft = (res.json() as { draftId: string }).draftId;
    const owner = app().skinDrafts.ownerOf(draft)!;
    const frame = (look?: string) => app().skinDrafts.openFrame({ appKey: 'studio', sessionId: owner.sessionId, address: 'studio', parentOrigin: `https://${OWN}`, ...(look === undefined ? {} : { look }) });
    const config = async (cookieValue?: string, host = PREVIEW) =>
      (await app().inject({ method: 'GET', url: '/apps/studio/customer/surface-config.json', headers: { host, ...(cookieValue === undefined ? {} : { cookie: `${SKIN_FRAME_COOKIE}=${cookieValue}` }) } })).json() as { skin?: { key: string; base: string }; look?: string };
    const copying = frame('poster');
    const plain = frame();
    // A frame copying a look made by an operator's server: production refuses only the CLI's process-wide look.
    vi.stubEnv('NODE_ENV', 'production');
    try {
      const seen = await config(copying);
      expect(seen.look).toBe('poster');
      expect(seen.skin).toBeUndefined();
      // Its skin's files are not served to it either.
      const drafted = await config(plain);
      expect(drafted.look).toBeUndefined();
      expect(drafted.skin?.key).toBe(`draft-${draft}`);
      const file = `${drafted.skin!.base}skin.json`;
      expect((await app().inject({ method: 'GET', url: file, headers: { host: PREVIEW, cookie: `${SKIN_FRAME_COOKIE}=${plain}` } })).statusCode).toBe(200);
      expect((await app().inject({ method: 'GET', url: file, headers: { host: PREVIEW, cookie: `${SKIN_FRAME_COOKIE}=${copying}` } })).statusCode).toBe(404);
      // No other visitor or page: no cookie, or the shop's own host with the cookie.
      expect((await config()).look).toBeUndefined();
      expect((await config(copying, OWN)).look).toBeUndefined();
      // Only a look the served contract lists.
      expect((await config(frame('gallery'))).look).toBeUndefined();
      // Copied: the same frame wears the draft again.
      app().skinDrafts.wearDrafts(owner.sessionId, 'studio');
      const after = await config(copying);
      expect(after.look).toBeUndefined();
      expect(after.skin?.key).toBe(`draft-${draft}`);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.skipIf(!available)('wears the newest draft on the preview’s name only, the helper first, and opens a coming-soon address', async () => {
    const stage = async (name: string) => {
      const res = await app().inject({ method: 'PUT', url: '/api/v1/surfaces/studio/customer-surfaces/main/skin-draft', headers: { host: OWN, cookie: desk }, payload: { files: { 'skin.json': Buffer.from(skinJson(name)).toString('base64') } } });
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { draftId: string }).draftId;
    };
    const first = await stage('Frame one');
    const owner = app().skinDrafts.ownerOf(first)!;
    const token = app().skinDrafts.openFrame({ appKey: 'studio', sessionId: owner.sessionId, address: 'studio', parentOrigin: `https://${OWN}` });

    const config = async (cookieValue?: string, host = PREVIEW) =>
      (await app().inject({ method: 'GET', url: '/apps/studio/customer/surface-config.json', headers: { host, ...(cookieValue === undefined ? {} : { cookie: `${SKIN_FRAME_COOKIE}=${cookieValue}` }) } })).json() as { skin?: { key: string; base: string } };
    expect((await config()).skin).toBeUndefined();
    expect((await config(token)).skin?.key).toBe(`draft-${first}`);
    const read = async () => {
      const worn = (await config(token)).skin!;
      return (await app().inject({ method: 'GET', url: `${worn.base}skin.json`, headers: { host: PREVIEW, cookie: `${SKIN_FRAME_COOKIE}=${token}` } })).json() as { name: string };
    };
    expect((await read()).name).toBe('Frame one');
    // Staging again: the same frame wears the new one, with no new ticket.
    await stage('Frame two');
    expect((await read()).name).toBe('Frame two');
    // The shop's own host never reads the frame's cookie.
    expect((await config(token, OWN)).skin).toBeUndefined();

    const page = await onPreview('/apps/studio/customer/', token);
    expect(page.statusCode).toBe(200);
    expect(page.body).toMatch(new RegExp(`<head><script src="${SKIN_FRAME_SCRIPT}" data-parent="https://${OWN}"></script>`));
    expect(page.headers['cache-control']).toBe('no-store');
    expect((await onPreview('/apps/studio/customer/')).body).not.toContain(SKIN_FRAME_SCRIPT);

    // Coming soon: the frame opens the address; without it, the holding page.
    const soon = await app().inject({ method: 'PUT', url: '/api/v1/surfaces/studio/customer-surfaces', headers: { host: OWN, cookie: desk }, payload: { surfaces: [{ id: 'main', soon: { message: 'Soon.', opensOn: null } }] } });
    expect(soon.statusCode, soon.body).toBe(200);
    expect((await onPreview('/apps/studio/customer/')).body).not.toContain('<div id="root">');
    const opened = await onPreview('/apps/studio/customer/', token);
    expect(opened.body).toContain('<div id="root">');
    expect(opened.body).toContain(SKIN_FRAME_SCRIPT);
  });
});
