// SPDX-License-Identifier: MIT
/**
 * What a public demo's visitor picks to look at (`demo/looks.ts`): a skin for
 * the app's customer pages, theirs alone and without a copy made for it, ended
 * by the owner's own choice; and the demo's sites, listed. Everything is
 * installed as an operator installs it, then served from the template.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { endsPick, LOOK_COOKIE, pickOf } from '../src/demo/looks.js';
import { packageTarball } from './app-bundle-helpers.js';
import { Browser, DEMO_TEST_URL, DemoServer, HOST, ORIGIN, OWNER } from './demo-server.js';
import { invoicingManifest } from './invoicing-install.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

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

const DOC = {
  v: 2,
  rev: 1,
  name: 'n',
  defaultLanguage: 'en',
  languages: ['en'],
  home: 'home',
  pages: [{ id: 'home', address: 'home', title: 't', description: 'd', sections: [{ id: 's', kind: 'section', children: [{ id: 'h', kind: 'text', as: 'heading', level: 1, text: 'n' }] }] }],
  theme: {
    colors: { light: { bg: '#ffffff', surface: '#f7f5f2', 'surface-2': '#efebe6', fg: '#1d1b18', 'fg-muted': '#5c5750', border: '#d9d3cb', accent: '#b3261e', 'accent-fg': '#ffffff', 'accent-2': '#1f4e3d', 'accent-2-fg': '#ffffff' } },
    fonts: { faces: [], heading: 'system-sans', body: 'system-sans' },
    radius: 'm',
    shadow: 'soft',
    density: 'm',
    scale: 'm',
  },
  words: { en: { n: 'Corner Cafe', t: 'Title', d: 'Coffee on the corner.' } },
};


const products = { ref: 'products', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }, { ref: 'skin', type: 'text', maxLength: 40, nullable: true }] };
const SHOP = {
  ...invoicingManifest([products]),
  pages: [{ ref: 'studio-products', template: 'page-crud', title: { key: 't', fallback: 'Products' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'products' } }],
  publicAccess: [{ table: 'products', methods: ['GET'], select: ['id', 'title'] }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }, { side: 'customer', kind: 'spa', entry: 'index.html', skin: { contract: '1.0' } }],
};
const SITE = { ...invoicingManifest([{ ref: 'notes', columns: [id, { ref: 'body', type: 'text', maxLength: 120 }] }]), key: 'corner-cafe', name: 'Corner Cafe app', publisher: { id: 'local', name: 'Local' }, pages: [{ ref: 'corner-cafe-notes', template: 'page-crud', title: { key: 't', fallback: 'Notes' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }], frontends: [{ side: 'staff', kind: 'none' }] };
const LOOKS = [
  { id: 'plain', name: 'Plain', author: 'Us' },
  { id: 'poster', name: 'Poster', author: 'Us' },
];
const PAGE = '<!doctype html><html><head><title>Shop</title></head><body></body></html>';

describe('the pick', () => {
  it('is an app, a kind and a name, and nothing else is one', () => {
    expect(pickOf(`a=b; ${LOOK_COOKIE}=studio.look.poster; c=d`)).toEqual({ appKey: 'studio', kind: 'look', id: 'poster' });
    expect(pickOf(`${LOOK_COOKIE}=studio.skin.local-salt-skin`)).toEqual({ appKey: 'studio', kind: 'skin', id: 'local-salt-skin' });
    for (const no of ['', `${LOOK_COOKIE}=`, `${LOOK_COOKIE}=studio.look.`, `${LOOK_COOKIE}=studio.file.x`, `${LOOK_COOKIE}=studio.skin.../../x`, `x${LOOK_COOKIE}=studio.look.poster`]) expect(pickOf(no), no).toBeNull();
    expect(pickOf(undefined)).toBeNull();
  });

  it('ends when staff save a look of their own, and by no other save', () => {
    const save = (method: string, url: string, body: unknown) => endsPick({ method, url, body } as never);
    expect(save('PATCH', '/api/v1/data/c/settings/1', { values: { skin: 'soft' } })).toBe(true);
    expect(save('PATCH', '/api/v1/data/c/settings/1', { values: { look: null, name: 'x' } })).toBe(true);
    expect(save('PATCH', '/api/v1/data/c/settings/1', { values: { accent: '#fff' } })).toBe(false);
    expect(save('GET', '/api/v1/data/c/settings/1', { values: { skin: 'soft' } })).toBe(false);
    expect(save('PATCH', '/api/v1/me/prefs', { values: { skin: 'soft' } })).toBe(false);
    for (const body of [undefined, null, {}, { values: null }, { values: 'skin' }]) expect(save('PATCH', '/api/v1/data/c/settings/1', body)).toBe(false);
  });
});

/** A shop with two skins to try and a site, installed as an operator does; the products' table. `domains`: an address of its own for each. */
async function setUpBoth(server: DemoServer, more: Record<string, string> = {}, domains: Record<string, string> = {}): Promise<string> {
  let table = '';
  await server.setUp(more, async (maker) => {
    const ok = async (method: 'GET' | 'POST' | 'PUT', url: string, body?: object) => {
      const answer = await maker.send(method, `/api/v1${url}`, body);
      expect(answer.status, `${url} ${JSON.stringify(answer.body)}`).toBeLessThan(300);
      const jobId = answer.body['jobId'];
      for (let tries = 0; typeof jobId === 'string'; tries += 1) {
        const job = (await maker.send('GET', `/api/v1/jobs/${jobId}`)).body['data'] as { status: string; lastError: string | null };
        expect(job.status, String(job.lastError)).not.toBe('failed');
        if (job.status === 'succeeded') break;
        expect(tries).toBeLessThan(200);
        await new Promise((done) => setTimeout(done, 100));
      }
      return answer.body;
    };
    const upload = async (kind: 'apps' | 'add-ons', files: Record<string, string>) => {
      const tarball = packageTarball(files);
      const sent = await maker.raw('POST', `/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, Buffer.from(tarball) as never, { 'content-type': 'application/octet-stream' });
      expect(sent.statusCode, sent.body).toBe(200);
    };
    const install = async (manifest: Record<string, unknown>, files: Record<string, string>) => {
      await upload('apps', { 'manifest.json': JSON.stringify(manifest), ...files });
      const wanted = { key: manifest['key'], version: manifest['version'], connectionId: server.connection };
      const { plan } = (await ok('POST', '/apps/plan', wanted)) as { plan: { checksum: string } };
      await ok('POST', '/apps/install', { ...wanted, planChecksum: plan.checksum });
    };
    await install(SHOP, { 'staff/index.html': PAGE, 'customer/index.html': PAGE, 'customer/skin-contract.json': JSON.stringify({ ...CONTRACT, looks: LOOKS }) });
    await install(SITE, { 'site/.published/site.json': JSON.stringify(DOC) });
    // Installed on no shop: offered, worn by nobody who did not pick it. One is for another app.
    for (const [key, app] of [['local-salt-skin', 'studio'], ['local-kiln-skin', 'studio']] as const) {
      await upload('add-ons', { 'manifest.json': JSON.stringify(skinManifest(key, app)), 'skin.json': skinJson(key) });
      await ok('POST', '/add-ons', { key, version: '1.0.0', attachTo: [], connectionId: server.connection });
    }
    await ok('PUT', '/public-api', { enabled: true });
    await ok('PUT', '/settings/email', { publicOrigin: ORIGIN });
    await ok('PUT', '/surfaces/domains', { domains: Object.fromEntries(Object.entries(domains).map(([host, appKey]) => [host, { appKey, side: 'customer', primary: true }])) });
    const data = JSON.stringify((await maker.send('GET', '/api/v1/bootstrap')).body);
    table = /"(studio_[a-z_]*products)"/.exec(data)?.[1] ?? 'studio_products';
    await ok('POST', `/data/${server.connection}/${table}`, { values: { title: 'Bowl' } });
  });
  return table;
}

describe.skipIf(DEMO_TEST_URL === undefined)('a demo of a shop with skins, and of a site', () => {
  const server = new DemoServer();
  let ips = 0;
  const visitor = () => new Browser(server, `192.0.2.${String((ips += 1))}`);
  const config = async (who: Browser) => (await who.send('GET', '/apps/studio/customer/surface-config.json')).body as { look?: string; skin?: { key: string; base: string; data: { path: string } } };
  const choices = async (who: Browser, at: string) => (await who.send('GET', `/x/demo/choices?at=${encodeURIComponent(at)}`)).body;
  const pick = (who: Browser, value: string) => who.jar.set(LOOK_COOKIE, value);
  let table = '';

  beforeAll(async () => {
    table = await setUpBoth(server);
  }, 180_000);
  afterAll(() => server.tearDown());

  it('offers the app’s looks and the packages it can wear, and says which is picked', async () => {
    const ada = visitor();
    expect(await choices(ada, '/apps/studio/customer/products/1')).toEqual({
      appKey: 'studio',
      staff: '/apps/studio/staff/',
      picked: null,
      looks: [
        { value: 'look.plain', name: 'Plain' },
        { value: 'look.poster', name: 'Poster' },
        { value: 'skin.local-kiln-skin', name: 'local-kiln-skin' },
        { value: 'skin.local-salt-skin', name: 'local-salt-skin' },
      ],
      sites: [{ name: 'Corner Cafe', href: '/apps/corner-cafe/customer/' }],
    });
    pick(ada, 'studio.skin.local-salt-skin');
    expect(await choices(ada, '/apps/studio/customer')).toMatchObject({ picked: 'skin.local-salt-skin' });
    // Nothing to pick on the dashboard, nor on an address that only starts like the app's.
    for (const at of ['/', '/p/overview', '/apps/studio/customers', '/apps/studio/staff/']) expect(await choices(ada, at), at).toMatchObject({ appKey: null, looks: [], sites: [], picked: null, staff: null });
  });

  it('is worn by the browser that picked it, by no other, and makes no copy', async () => {
    const [ada, ben, eve] = [visitor(), visitor(), visitor()];
    const before = await server.databases();
    pick(ada, 'studio.look.poster');
    pick(ben, 'studio.skin.local-kiln-skin');
    expect(await config(ada)).toMatchObject({ look: 'poster' });
    expect((await config(ada)).skin).toBeUndefined();
    const worn = await config(ben);
    expect(worn.look).toBeUndefined();
    expect(worn.skin?.key).toBe('local-kiln-skin');
    const own = await config(eve);
    expect([own.look, own.skin]).toEqual([undefined, undefined]);
    // The package's files: for the browser that wears it, and kept there.
    const file = await ben.raw('GET', `${worn.skin!.base}skin.json`);
    expect([file.statusCode, file.headers['cache-control']]).toEqual([200, 'public, max-age=31536000, immutable']);
    expect((await eve.raw('GET', `${worn.skin!.base}skin.json`)).statusCode).toBe(404);
    expect((await ada.raw('GET', `${worn.skin!.base}skin.json`)).statusCode).toBe(404);
    expect(await server.databases()).toEqual(before);
  });

  it('takes nothing this server does not offer', async () => {
    const ada = visitor();
    for (const no of ['studio.look.nothing', 'studio.skin.nothing', 'other.look.poster', 'corner-cafe.look.poster']) {
      pick(ada, no);
      const got = await config(ada);
      expect([got.look, got.skin], no).toEqual([undefined, undefined]);
    }
  });

  it('ends when its visitor chooses a look as staff, and stays through any other save', async () => {
    const [ada, ben] = [visitor(), visitor()];
    for (const who of [ada, ben]) {
      pick(who, 'studio.look.poster');
      await who.signIn();
    }
    const url = `/api/v1/data/${server.connection}/${table}/1`;
    const other = await ada.send('PATCH', url, { values: { title: 'Cup' } });
    expect(other.status, JSON.stringify(other.body)).toBe(200);
    expect(other.setCookie).not.toContain(LOOK_COOKIE);
    const saved = await ada.send('PATCH', url, { values: { skin: 'plain' } });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(saved.setCookie).toContain(`${LOOK_COOKIE}=; Path=/; Max-Age=0`);
    expect((await config(ada)).look).toBeUndefined();
    expect((await config(ben)).look).toBe('poster');
  });

  it('opens its sites to strangers, though it calls nobody', async () => {
    const site = await visitor().send('GET', '/x/sites/api/corner-cafe/site');
    expect(site.status, JSON.stringify(site.body)).toBe(200);
    expect(site.body['state']).toBe('live');
  });

  it('lists the sites and apps on a page of its own', async () => {
    const page = await visitor().raw('GET', '/x/demo', undefined, { 'accept-language': 'de' });
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-security-policy']).toContain("default-src 'none'");
    // The Demo tab runs there too.
    expect(page.headers['content-security-policy']).toContain("script-src 'self'; connect-src 'self'");
    expect(page.body).toContain('/x/demo/mark.js');
    expect(page.body).toContain('Corner Cafe');
    expect(page.body).toContain('Coffee on the corner.');
    expect(page.body).toContain('href="/apps/corner-cafe/customer/"');
    expect(page.body).toContain('Probieren Sie die Websites aus');
    // On a site: the others, and no skins.
    expect(await choices(visitor(), '/apps/corner-cafe/customer/menu')).toMatchObject({ appKey: 'corner-cafe', staff: '/login', looks: [], sites: [{ href: '/apps/studio/customer/' }] });
  });
});

describe.skipIf(DEMO_TEST_URL === undefined)('a demo whose apps have addresses of their own', () => {
  const server = new DemoServer();
  const SHOP_HOST = 'studio.demo.example.com';
  const SITE_HOST = 'cafe.demo.example.com';
  const on = (host: string) => ({ host, origin: `https://${host}` });
  let table = '';
  beforeAll(async () => {
    table = await setUpBoth(server, { ADMINIUM_PUBLIC_API_ORIGINS: 'self', ADMINIUM_DEMO_COOKIE_DOMAIN: 'demo.example.com', ADMINIUM_OPERATOR_DOMAINS: `${HOST},${SHOP_HOST},${SITE_HOST}` }, { [SHOP_HOST]: 'studio', [SITE_HOST]: 'corner-cafe' });
  }, 180_000);
  afterAll(() => server.tearDown());

  it('keeps a visitor one visitor on all of them, by a cookie no other demo there reads', async () => {
    const ada = new Browser(server, '192.0.2.71');
    const sent = await ada.raw('POST', '/api/v1/auth/login', { email: OWNER.email, password: OWNER.password });
    expect(sent.statusCode, sent.body).toBe(200);
    const cookie = ([sent.headers['set-cookie']].flat() as string[]).find((line) => line.startsWith('adminium_demo'));
    expect(cookie).toMatch(/^adminium_demo_[0-9a-f]{8}=[\w-]{43}; Domain=demo\.example\.com; Path=\/; Max-Age=86400; HttpOnly; SameSite=Lax; Secure$/);
    // Who is signed in stays the staff side's alone.
    expect(([sent.headers['set-cookie']].flat() as string[]).filter((line) => line.includes('Domain='))).toHaveLength(1);
    const before = await server.databases();
    // Renamed on the staff side, seen on the shop's address by this visitor and by nobody else; no second copy.
    ada.csrf = String((((await ada.send('GET', '/api/v1/bootstrap')).body['data'] ?? {}) as Record<string, unknown>)['csrfToken']);
    expect((await ada.send('PATCH', `/api/v1/data/${server.connection}/${table}/1`, { values: { title: 'Ada’s bowl' } })).status).toBe(200);
    const products = async (who: Browser) => {
      const { publishableKey } = (await who.raw('GET', '/surface-config.json', undefined, on(SHOP_HOST))).json() as { publishableKey?: string };
      const list = await who.raw('GET', `/api/v1/public/records/${table}`, undefined, { ...on(SHOP_HOST), authorization: `Bearer ${String(publishableKey)}` });
      expect(list.statusCode, list.body).toBe(200);
      return list.body;
    };
    expect(await products(ada)).toContain('Ada’s bowl');
    expect(await products(new Browser(server, '192.0.2.74'))).not.toContain('Ada’s bowl');
    expect(await server.databases()).toHaveLength(1);
  });

  it('names each at its address, and the staff side at the demo’s', async () => {
    const ada = new Browser(server, '192.0.2.72');
    const shop = (await ada.raw('GET', '/x/demo/choices?at=%2Fproducts%2F1', undefined, on(SHOP_HOST))).json();
    expect(shop).toMatchObject({ appKey: 'studio', staff: `${ORIGIN}/apps/studio/staff/`, sites: [{ name: 'Corner Cafe', href: `https://${SITE_HOST}/` }] });
    expect(shop.looks).toHaveLength(4);
    const site = (await ada.raw('GET', '/x/demo/choices?at=%2F', undefined, on(SITE_HOST))).json();
    expect(site).toMatchObject({ appKey: 'corner-cafe', staff: `${ORIGIN}/login`, sites: [{ href: `https://${SHOP_HOST}/` }] });
    // The long address still opens, and is still known.
    expect((await ada.raw('GET', '/x/demo/choices?at=%2Fapps%2Fstudio%2Fcustomer%2F')).json()).toMatchObject({ appKey: 'studio' });
    expect((await ada.raw('GET', '/x/demo/choices?at=%2F')).json()).toMatchObject({ appKey: null });
    expect((await ada.raw('GET', '/x/demo')).body).toContain(`href="https://${SITE_HOST}/"`);
  });

  it('serves the shop at the root of its address in the look picked, and ends the pick for the whole domain', async () => {
    const ada = new Browser(server, '192.0.2.73');
    const page = await ada.raw('GET', '/', undefined, { ...on(SHOP_HOST), accept: 'text/html' });
    expect([page.statusCode, page.body.includes('/x/demo/mark.js'), page.body.includes('; Domain=demo.example.com')]).toEqual([200, true, true]);
    ada.jar.set(LOOK_COOKIE, 'studio.look.poster');
    expect((await ada.raw('GET', '/surface-config.json', undefined, on(SHOP_HOST))).json()).toMatchObject({ look: 'poster' });
    await ada.signIn();
    const saved = await ada.send('PATCH', `/api/v1/data/${server.connection}/${table}/1`, { values: { skin: 'plain' } });
    expect(saved.setCookie).toContain(`${LOOK_COOKIE}=; Domain=demo.example.com; Path=/; Max-Age=0`);
  });
});
