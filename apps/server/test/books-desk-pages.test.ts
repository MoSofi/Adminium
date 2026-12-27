// SPDX-License-Identifier: MIT
/**
 * What the built-in Bookkeeper is given with that one role: the pages of
 * every add-on the books are kept with, and nothing else of the dashboard.
 * Asked over the network, signed in as that person: an owner is refused
 * nothing, so asking as the owner would show nothing.
 */
import { readFileSync } from 'node:fs';

import { rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { packageTarball } from './app-bundle-helpers.js';
import { ADMIN_PASSWORD } from './auth-helpers.js';
import { SELLER } from './books-days.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

const PAGE = 'export default function Page() { return null; }';
const addOn = (key: string, provides?: string): Record<string, unknown> => ({
  kind: 'add-on',
  manifestVersion: 1,
  key,
  name: key,
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: `addon.${key}.line`, fallback: 'Shows screens.' },
  categories: ['data'],
  compatibility: { minAdminiumVersion: '0.4.18', requires: [] },
  capabilities: [],
  addOn: {
    attaches: [{ app: '*' }],
    scope: 'server',
    connect: { kind: 'none' },
    hostApi: 2,
    ...(provides === undefined ? {} : { provides: [{ contract: provides, version: 1, server: 'dist/server.js' }] }),
    navGroups: [{ key, label: { key: `addon.${key}.nav`, fallback: key }, order: 5 }],
    pages: ['start', 'documents'].map((page, order) => ({ ref: `${key}-${page}`, title: { key: `addon.${key}.page.${page}`, fallback: page }, icon: 'files', client: `dist/pages/${page}.js`, nav: { group: key, order } })),
  },
  settings: [],
});

const SERVICE = 'ledger-service';
const FILE = 'ledger-file';
const OTHER = 'other-screens';

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the Bookkeeper's pages, meta store on ${engine.name}`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    let base: string;
    const cookies = new Map<string, string>();
    const ask = (who: string, path: string, init: RequestInit = {}) => fetch(`${base}/api/v1${path}`, { ...init, headers: { origin: base, cookie: cookies.get(who) ?? '', ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) } });
    const json = async (who: string, path: string) => (await (await ask(who, path)).json()) as never;
    const code = async (who: string, key: string, page: string) => (await ask(who, `/add-ons/${key}/pages/${key}-${page}/bundle`)).status;

    beforeAll(async () => {
      // Read as the server starts: a test's own add-ons, uploaded as they are.
      vi.stubEnv('ADMINIUM_ADD_ON_DEV_TRUST', [SERVICE, FILE, OTHER].join(','));
      handle = await engine.make();
      s = await wholeServer('sqlite', JSON.parse(JSON.stringify(SELLER())) as Record<string, unknown>, { meta: handle.meta, people: { ben: [], lee: [], nora: [] } });
      const roles = rolesRepo(s.meta);
      await roles.assignToUser(s.ids['ben']!, (await roles.findBySlug('books-desk'))!.id);
      const looker = await roles.create({ slug: 'looker', name: 'Looker' } as never);
      expect((await s.send('owner', 'PUT', `/api/v1/roles/${looker.id}/permissions`, { grants: ['system:books:read'] })).statusCode).toBeLessThan(300);
      await roles.assignToUser(s.ids['lee']!, looker.id);
      for (const manifest of [addOn(SERVICE, 'accounting-provider'), addOn(FILE, 'accounting-file'), addOn(OTHER)]) {
        const bundle = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'package.json': JSON.stringify({ name: String(manifest['key']), version: '1.0.0' }), 'dist/server.js': 'export default () => ({});', 'dist/pages/start.js': PAGE, 'dist/pages/documents.js': PAGE });
        const up = await s.app.inject({ method: 'POST', url: `/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(sha512Integrity(bundle))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(bundle) });
        expect(up.statusCode, up.body).toBe(200);
        const made = await s.send('owner', 'POST', '/api/v1/add-ons', { key: manifest['key'], version: '1.0.0', attachTo: [], publicAccess: true });
        expect(made.statusCode, made.body).toBe(200);
      }
      base = await s.app.listen({ host: '127.0.0.1', port: 0 });
      for (const who of ['ben', 'lee', 'nora']) {
        const signed = await ask(who, '/auth/login', { method: 'POST', body: JSON.stringify({ email: `${who}@seller.test`, password: ADMIN_PASSWORD }) });
        expect(signed.status).toBe(200);
        cookies.set(who, signed.headers.getSetCookie().map((one) => one.split(';')[0]).join('; '));
      }
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
      vi.unstubAllEnvs();
    });

    it.each(['ben', 'lee'])('%s, with that right alone, is shown the pages of the books and given their code', async (who) => {
      const { data } = await json(who, '/bootstrap') as { data: { nav: { groups?: { items: unknown[] }[] }; addOnNav: { pages: { ref: string }[] }; systemActions: string[]; hostedApps: unknown[]; appSections: { key: string }[] } };
      expect(data.addOnNav.pages.map((one) => one.ref).sort()).toEqual([`${FILE}-documents`, `${FILE}-start`, `${SERVICE}-documents`, `${SERVICE}-start`]);
      // What tells a page whether its reader may decide.
      expect(data.systemActions).toEqual(who === 'ben' ? ['books.read', 'books.manage'] : ['books.read']);
      expect(JSON.stringify([data.nav, data.hostedApps])).not.toContain('tickets');
      expect(data.hostedApps).toEqual([]);
      for (const key of [SERVICE, FILE]) for (const page of ['start', 'documents']) expect(await code(who, key, page)).toBe(200);
      const { addOns } = await json(who, '/add-ons') as { addOns: { key: string; bundles: { ref?: string }[]; settingValues: object }[] };
      const listed = (key: string) => addOns.find((one) => one.key === key)?.bundles.map((one) => one.ref).sort();
      expect(listed(SERVICE)).toEqual([`${SERVICE}-documents`, `${SERVICE}-start`]);
      expect(listed(FILE)).toEqual([`${FILE}-documents`, `${FILE}-start`]);
      expect((await ask(who, '/books')).status).toBe(200);
    });

    it('is given the page of no other add-on, nor one that is not there', async () => {
      for (const who of ['ben', 'lee']) {
        expect(await code(who, OTHER, 'start')).toBe(403);
        expect(await code(who, SERVICE, 'files')).toBe(404);
        expect(JSON.stringify(await json(who, '/add-ons'))).not.toContain(`${OTHER}-start`);
      }
    });

    it('somebody without the right is shown none of them, and given none', async () => {
      const { data } = await json('nora', '/bootstrap') as { data: { addOnNav: { pages: unknown[] } } };
      expect(data.addOnNav.pages).toEqual([]);
      for (const key of [SERVICE, FILE]) expect(await code('nora', key, 'start')).toBe(403);
      expect((await ask('nora', '/books')).status).toBe(404);
    });

    it('opens nothing else: every other question is answered as to somebody with no role', async () => {
      const { paths } = JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url), 'utf8')) as { paths: Record<string, Record<string, unknown>> };
      const questions = Object.entries(paths).filter(([path, does]) => does['get'] !== undefined && !path.includes('{') && path.startsWith('/api/v1/')).map(([path]) => path.slice('/api/v1'.length));
      expect(questions.length).toBeGreaterThan(80);
      const more: string[] = [];
      for (const path of questions) {
        // A stream never ends, and a request that signs out ends the test.
        if (/stream|events|logout|\/auth\//.test(path)) continue;
        const [mine, theirs] = [await s.get('ben', `/api/v1${path}`), await s.get('nora', `/api/v1${path}`)];
        if (mine.statusCode < 400 && theirs.statusCode >= 400) more.push(path);
      }
      expect(more).toEqual(['/books']);
    }, 60_000);

    it('takes the pages back with the role', async () => {
      const bare = await rolesRepo(s.meta).create({ slug: 'nothing', name: 'Nothing' } as never);
      const without = await s.send('owner', 'PUT', `/api/v1/users/${s.ids['lee']!}/roles`, { roleIds: [bare.id] });
      expect(without.statusCode, without.body).toBe(200);
      expect(await code('lee', SERVICE, 'start')).toBe(403);
      expect((await ask('lee', '/books')).status).toBe(404);
    });
  });
}
