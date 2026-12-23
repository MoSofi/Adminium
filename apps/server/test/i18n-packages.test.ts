// SPDX-License-Identifier: MIT
/**
 * Every package's words, as Studio › Translations reads and writes them: the
 * matrix, a package's page, its words in one language for one install, and
 * the writes (a person's word, back to what ships, approving a model's
 * drafts, "still right", copying an install's words to every install). On
 * each database engine: the counts and the per-install reads are queries.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connectionsRepo, localesRepo, manifestsRepo, readScopeVersion, rolesRepo, translationsRepo, usersRepo, type MetaDb, type Role, type User } from '@adminium/meta';
import { resetRuntimeLocales } from '@adminium/i18n';
import { KIT_ENGLISH } from '@adminium/legal-kit';

import { buildServer, type AdminiumServer } from '../src/app.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { packageWords } from '../src/i18n/label-for.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { RealtimeHub, type RealtimeEvent } from '../src/realtime/hub.js';
import { i18nRoutes } from '../src/routes/i18n/index.js';
import { PACKAGE_BUDGET_FLOOR_BYTES } from '../src/translations/word-sources.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { makeEnv, TEST_SECRET, type InjectPayload } from './helpers.js';

const json = (value: unknown): Buffer => Buffer.from(JSON.stringify(value), 'utf8');

/** The shop's files, as its pinned copy has them. */
const SHOP_FILES: Record<string, Buffer> = {
  'translations/index.json': json({
    format: 'adminium-translations/1',
    english: 'en-US',
    languages: ['en-US', 'de-DE'],
    partial: [],
    parts: ['customer', 'manifest'],
    plural: 'pipe',
    locked: ['legal.notice'],
    sensitive: [],
    accessibleNames: ['nav.open'],
  }),
  'translations/customer/en-US.json': json({ 'cart.items': '{count} item|{count} items', 'cart.title': 'Your basket', 'nav.open': 'Open menu', 'legal.notice': 'Order with obligation to pay' }),
  'translations/customer/de-DE.json': json({ 'cart.items': '{count} Artikel|{count} Artikel', 'cart.title': 'Ihr Warenkorb', 'nav.open': 'Menü öffnen', 'legal.notice': 'Zahlungspflichtig bestellen' }),
  'translations/manifest/en-US.json': json({ Orders: 'Orders' }),
  'translations/manifest/de-DE.json': json({ Orders: 'Bestellungen' }),
};
const SKIN_FILES: Record<string, Buffer> = { 'skin.json': json({ defaultLanguage: 'en', words: { en: { hello: 'Hello', bye: 'Goodbye' }, de: { hello: 'Hallo' } } }) };

const reader =
  (files: Record<string, Record<string, Buffer>>) =>
  async (key: string, _version: string, path: string): Promise<Buffer> => {
    const found = files[key]?.[path];
    if (found === undefined) throw Object.assign(new Error(`no ${path}`), { code: 'ENOENT' });
    return found;
  };

interface Harness {
  app: AdminiumServer;
  meta: MetaDb;
  events: RealtimeEvent[];
  admin: User;
  viewer: User;
}

const asUser = (user: User): Record<string, string> => ({ 'x-test-user-id': user.id });

async function buildHarness(meta: MetaDb): Promise<Harness> {
  const roles = rolesRepo(meta);
  const users = usersRepo(meta);
  async function makeUser(name: string, roleSlug: string): Promise<User> {
    const role: Role | null = await roles.findBySlug(roleSlug);
    if (role === null) throw new Error(`missing built-in role ${roleSlug}`);
    const user = await users.create({ email: `${name.toLowerCase()}@adminium.test`, name, passwordHash: 'test-hash', status: 'active' });
    await roles.assignToUser(user.id, role.id);
    return user;
  }
  const admin = await makeUser('Sam', 'super-admin');
  const viewer = await makeUser('Noor', 'viewer');

  // Online Shop, run for two businesses; an add-on without a translations/ folder; a skin of the shop.
  const connections = connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET));
  const bakery = await connections.create({ name: 'Marrow Lane Bakery', engine: 'sqlite', introspectDsn: 'sqlite::memory:' });
  const coffee = await connections.create({ name: 'Quayside Coffee', engine: 'sqlite', introspectDsn: 'sqlite::memory:' });
  const manifests = manifestsRepo(meta, { encrypt: (v: string) => v, decrypt: (v: string) => v });
  const shop = { manifestKey: 'shop', version: '1.4.2', kind: 'app' as const, source: 'file', document: { name: 'Online Shop', publisher: { id: 'ferncastle', name: 'Ferncastle Apps' } } };
  await manifests.install({ ...shop, connectionId: bakery.id });
  await manifests.install({ ...shop, connectionId: coffee.id, instanceSlug: 'quay' });
  await manifests.install({ manifestKey: 'notes', version: '0.9.3', kind: 'add-on', source: 'file', document: { name: 'Notes' } });
  await manifests.install({ manifestKey: 'birch', version: '1.2.0', kind: 'add-on', source: 'file', document: { name: 'Birch Row', addOn: { skin: { of: { app: 'shop', contract: '1.0' }, data: 'skin.json' } } }, attachTo: ['shop'] });
  // Polski, added here.
  await localesRepo(meta).upsertCustom('pl_PL', { english: 'Polish', native: 'Polski', dir: 'ltr', fontHint: 'latin', intlTag: 'pl', pluralCategories: ['one', 'few', 'many', 'other'], sortOrder: 1 });

  const app = await buildServer({ env: makeEnv(), logger: false });
  app.addHook('onRequest', async (request) => {
    const id = request.headers['x-test-user-id'];
    if (typeof id !== 'string') return;
    const user = await users.findById(id);
    if (user !== null) (request as unknown as { user: { id: string; name: string; email: string } }).user = { id: user.id, name: user.name, email: user.email };
  });
  await app.register(rbacPlugin, { meta });
  const hub = new RealtimeHub();
  const events: RealtimeEvent[] = [];
  hub.subscribe('config-changed', (event) => events.push(event));
  app.decorate('realtime', hub);
  const files = { shop: SHOP_FILES, birch: SKIN_FILES };
  await app.register(
    async (api) => {
      await api.register(i18nRoutes({ meta, packageFiles: { app: reader(files), addOn: reader(files) } }));
    },
    { prefix: '/api/v1' },
  );
  await app.ready();
  return { app, meta, events, admin, viewer };
}

interface Counts {
  tag: string;
  total: number;
  written: number;
  untranslated: number;
  englishChanged: number;
  aiDraft: number;
  locked: number;
  percent: number;
  aiPercent: number;
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`every package's words [${engine.name}]`, () => {
    let handle: MetaHandle | null = null;
    let t: Harness;

    beforeEach(async () => {
      handle = await engine.make();
      t = await buildHarness(handle.meta);
    });
    afterEach(async () => {
      await t.app.close();
      await handle?.destroy();
      handle = null;
      resetRuntimeLocales();
    });

    const get = (url: string, user: User = t.admin) => t.app.inject({ method: 'GET', url, headers: asUser(user) });
    const send = (method: 'PUT' | 'POST' | 'DELETE', url: string, payload?: Record<string, unknown>, user: User = t.admin) =>
      t.app.inject({ method, url, headers: asUser(user), ...(payload === undefined ? {} : { payload: payload as InjectPayload }) });
    const words = async (query: string) => {
      const res = await get(`/api/v1/i18n/packages/app%3Ashop/words?${query}`);
      expect(res.statusCode, res.body).toBe(200);
      return res.json() as { items: { key: string; part: string; state: string; states: string[]; shipped: string | null; edit: { value: string; own: boolean; install: string; origin: string; by: { name: string | null } | null; approvedAt: number | null; sourceText: string | null } | null; plural: string[] | null; keyedByEnglish: boolean; accessibleName: boolean; lock: unknown; deleteAt: number | null }[]; counts: Record<string, number>; total: number; capped: boolean; runs: { runId: string; drafts: number }[] };
    };
    const item = async (query: string, key: string) => (await words(query)).items.find((one) => one.key === key);

    it('lists every package with its installs and how complete it is in each language', async () => {
      const repo = translationsRepo(t.meta);
      await repo.upsertMany([
        // A model's draft, and a person's edit whose English changed since.
        { scope: 'app:shop', locale: 'pl_PL', namespace: 'customer', key: 'cart.title', value: 'Twój koszyk', origin: 'ai', runId: 'trr_1', sourceText: 'Your basket' },
        { scope: 'app:shop', locale: 'pl_PL', namespace: 'manifest', key: 'Orders', value: 'Zamówienia', sourceText: 'Purchases' },
        // Kept after its add-on went.
        { scope: 'addon:gone', locale: 'de_DE', namespace: 'staff', key: 'a', value: 'A' },
      ]);
      await repo.keepScopeUntil('addon:gone', 1_900_000_000_000);

      expect((await get('/api/v1/i18n/packages', t.viewer)).statusCode).toBe(403);
      const res = await get('/api/v1/i18n/packages');
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json() as { languages: { tag: string; locale: string }[]; groups: { kind: string; packages: { scope: string | null; kind: string; name: string; status: string; words: number | null; installs: { install: string; name: string | null }[]; keptUntil: number | null; skinOf: string | null; version: string | null; publisher: string | null; shippedLanguages: string[]; languages: Counts[] }[] }[] };
      expect(body.languages.map((one) => one.tag)).toContain('pl-PL');
      expect(body.languages.find((one) => one.tag === 'pl-PL')?.locale).toBe('pl_PL');
      const group = (kind: string) => body.groups.find((one) => one.kind === kind)!.packages;

      const [core, legal] = group('core');
      expect(core).toMatchObject({ scope: 'workspace', kind: 'core', status: 'ok' });
      expect(core!.languages.find((one) => one.tag === 'en-US')?.percent).toBe(100);
      expect(core!.languages.find((one) => one.tag === 'pl-PL')).toMatchObject({ written: 0, percent: 0 });
      expect(legal).toMatchObject({ scope: 'kit:legal', kind: 'kit', words: Object.keys(KIT_ENGLISH).length });
      const kitTotal = Object.keys(KIT_ENGLISH).length;
      expect(legal!.languages.find((one) => one.tag === 'de-DE')).toMatchObject({ percent: 100, locked: kitTotal, untranslated: 0 });
      expect(legal!.languages.find((one) => one.tag === 'pl-PL')).toMatchObject({ percent: 0, locked: kitTotal, untranslated: 0 });

      const [shop] = group('app');
      expect(shop).toMatchObject({ scope: 'app:shop', name: 'Online Shop', version: '1.4.2', publisher: 'Ferncastle Apps', status: 'ok', words: 5, shippedLanguages: ['en-US', 'de-DE'] });
      expect(shop!.installs).toEqual([
        { install: 'shop', name: 'Marrow Lane Bakery', connectionId: expect.any(String) },
        { install: 'shop~quay', name: 'Quayside Coffee', connectionId: expect.any(String) },
      ]);
      expect(shop!.languages.find((one) => one.tag === 'de-DE')).toEqual({ tag: 'de-DE', total: 5, written: 5, untranslated: 0, englishChanged: 0, aiDraft: 0, locked: 1, percent: 100, aiPercent: 0 });
      expect(shop!.languages.find((one) => one.tag === 'pl-PL')).toEqual({ tag: 'pl-PL', total: 5, written: 2, untranslated: 2, englishChanged: 1, aiDraft: 1, locked: 1, percent: 40, aiPercent: 20 });

      const addons = group('addon');
      expect(addons.find((one) => one.name === 'Notes')).toMatchObject({ scope: 'addon:notes', status: 'no-folder', words: null, languages: [] });
      expect(addons.find((one) => one.scope === 'addon:gone')).toMatchObject({ status: 'uninstalled', keptUntil: 1_900_000_000_000, installs: [] });

      const [skin] = group('skin');
      expect(skin).toMatchObject({ scope: 'skin:birch', name: 'Birch Row', skinOf: 'shop', words: 2, installs: [{ install: 'shop', name: 'Marrow Lane Bakery' }] });
      expect(skin!.languages.find((one) => one.tag === 'de-DE')).toMatchObject({ written: 1, untranslated: 1 });
      expect(skin!.languages.find((one) => one.tag === 'en-US')).toMatchObject({ written: 2, percent: 100 });
      expect(group('site')).toEqual([]);

      // A package's page: its parts, its languages with room for edits, its installs.
      const page = await get('/api/v1/i18n/packages/app%3Ashop');
      expect(page.statusCode, page.body).toBe(200);
      const one = page.json() as { parts: unknown; languages: (Counts & { room: { used: number; budget: number } })[]; installs: unknown; englishChanged: unknown; templates: unknown };
      expect(one.parts).toEqual([
        { part: 'customer', words: 4 },
        { part: 'manifest', words: 1 },
      ]);
      const polish = one.languages.find((language) => language.tag === 'pl-PL')!;
      expect(polish).toMatchObject({ written: 2, aiDraft: 1, room: { used: Buffer.byteLength('Twój koszykZamówienia', 'utf8'), budget: PACKAGE_BUDGET_FLOOR_BYTES } });
      expect(one.installs).toEqual([
        { install: '', name: null, connectionId: null, edits: 2 },
        { install: 'shop', name: 'Marrow Lane Bakery', connectionId: expect.any(String), edits: 0 },
        { install: 'shop~quay', name: 'Quayside Coffee', connectionId: expect.any(String), edits: 0 },
      ]);
      expect(one.englishChanged).toEqual({ words: 1, edits: 1 });
      expect(one.templates).toEqual({ emails: 0, texts: 0, edited: 0 });

      const notes = (await get('/api/v1/i18n/packages/addon%3Anotes')).json() as { package: { status: string }; languages: unknown[] };
      expect(notes.package.status).toBe('no-folder');
      expect(notes.languages).toEqual([]);
      expect((await get('/api/v1/i18n/packages/addon%3Anotes/words?locale=de_DE')).json().error.code).toBe('ERR_I18N_NO_WORDS');
      expect((await get('/api/v1/i18n/packages/app%3Anope')).statusCode).toBe(404);
    });

    it("keeps each install's words apart, and copies one install's to every install", async () => {
      const put = (install: string, key: string, value: string, locale = 'pl_PL') => send('PUT', '/api/v1/i18n/packages/app%3Ashop/words', { install, locale, part: 'customer', key, value });
      expect((await put('', 'cart.title', 'Koszyk')).statusCode).toBe(200);
      const quay = await put('shop~quay', 'cart.title', 'Twój koszyk');
      expect(quay.statusCode, quay.body).toBe(200);
      expect(quay.json().row).toMatchObject({ key: 'cart.title', state: 'edited', edit: { value: 'Twój koszyk', own: true, install: 'shop~quay', origin: 'person', by: { name: 'Sam' }, sourceText: 'Your basket' } });
      expect(quay.json().version).toBe(await readScopeVersion(t.meta.db, 'app:shop'));
      expect(t.events.at(-1)?.data).toMatchObject({ scope: 'app:shop' });
      expect((await put('shop', 'cart.items', '{count} rzecz|{count} rzeczy|{count} rzeczy|{count} rzeczy')).statusCode).toBe(200);
      expect((await put('shop~quay', 'cart.items', '{count} sztuka|{count} sztuki|{count} sztuk|{count} sztuki')).statusCode).toBe(200);
      expect((await put('shop~nope', 'cart.title', 'x')).statusCode).toBe(404);

      // Each install reads its own, then every install's.
      expect((await item('locale=pl_PL&install=shop', 'cart.title'))?.edit).toMatchObject({ value: 'Koszyk', own: false, install: '' });
      expect((await item('locale=pl_PL&install=shop~quay', 'cart.title'))?.edit).toMatchObject({ value: 'Twój koszyk', own: true });
      expect((await item('locale=pl_PL', 'cart.title'))?.edit).toMatchObject({ value: 'Koszyk', own: false });

      // One word alone, in one language.
      const one = await send('POST', '/api/v1/i18n/packages/app%3Ashop/copy-to-every-install?preview=1', { install: 'shop~quay', locale: 'pl-PL', word: { part: 'customer', key: 'cart.title' } });
      expect(one.json()).toMatchObject({ preview: true, copied: 1, replaced: 1, languages: [{ locale: 'pl_PL', words: 1, replaces: 1 }] });
      expect((await send('POST', '/api/v1/i18n/packages/app%3Ashop/copy-to-every-install?preview=1', { install: 'shop~quay', word: { part: 'customer', key: 'cart.title' } })).statusCode).toBe(422);

      // What a copy would do, then the copy.
      const preview = await send('POST', '/api/v1/i18n/packages/app%3Ashop/copy-to-every-install?preview=1', { install: 'shop~quay' });
      expect(preview.statusCode, preview.body).toBe(200);
      expect(preview.json()).toMatchObject({ preview: true, copied: 2, replaced: 1, languages: [{ locale: 'pl_PL', tag: 'pl-PL', words: 2, replaces: 1 }] });
      expect((await item('locale=pl_PL', 'cart.title'))?.edit?.value).toBe('Koszyk');
      const copied = await send('POST', '/api/v1/i18n/packages/app%3Ashop/copy-to-every-install', { install: 'shop~quay' });
      expect(copied.json()).toMatchObject({ preview: false, copied: 2, replaced: 1 });
      expect((await item('locale=pl_PL', 'cart.title'))?.edit?.value).toBe('Twój koszyk');
      // The bakery's own word still wins there; quay keeps its own.
      expect((await item('locale=pl_PL&install=shop', 'cart.items'))?.edit).toMatchObject({ value: '{count} rzecz|{count} rzeczy|{count} rzeczy|{count} rzeczy', own: true });
      expect((await item('locale=pl_PL&install=shop', 'cart.title'))?.edit).toMatchObject({ value: 'Twój koszyk', own: false });
      expect((await item('locale=pl_PL&install=shop~quay', 'cart.title'))?.edit?.own).toBe(true);
      expect((await send('POST', '/api/v1/i18n/packages/app%3Ashop/copy-to-every-install', { install: '' })).statusCode).toBe(422);

      const installs = (await get('/api/v1/i18n/packages/app%3Ashop')).json().installs as { install: string; edits: number }[];
      expect(installs.map((one) => [one.install, one.edits])).toEqual([
        ['', 2],
        ['shop', 1],
        ['shop~quay', 2],
      ]);
      const audit = await t.meta.db.selectFrom('adminium_audit_log').select(['action']).where('action', 'in', ['i18n.word.update', 'i18n.copy-to-every-install']).execute();
      expect(audit.map((row) => row.action).sort()).toEqual(['i18n.copy-to-every-install', ...Array<string>(4).fill('i18n.word.update')]);

      // Back to what ships.
      const reset = await send('DELETE', '/api/v1/i18n/packages/app%3Ashop/words?install=shop&locale=pl_PL&part=customer&key=cart.items');
      expect(reset.statusCode, reset.body).toBe(200);
      expect(reset.json().row).toMatchObject({ edit: { value: '{count} sztuka|{count} sztuki|{count} sztuk|{count} sztuki', own: false } });
      expect((await send('DELETE', '/api/v1/i18n/packages/app%3Ashop/words?install=shop&locale=pl_PL&part=customer&key=cart.items')).statusCode).toBe(404);
    });

    it("approves a model's drafts one by one, by run, and all at once", async () => {
      const repo = translationsRepo(t.meta);
      const draft = (key: string, value: string, runId: string, namespace = 'customer') => ({ scope: 'app:shop', locale: 'pl_PL', namespace, key, value, origin: 'ai' as const, runId, sourceText: null });
      await repo.upsertMany([draft('cart.title', 'Koszyk', 'trr_1'), draft('nav.open', 'Otwórz menu', 'trr_1'), draft('Orders', 'Zamówienia', 'trr_2', 'manifest')]);
      await t.meta.db.insertInto('adminium_translation_runs').values({ id: 'trr_2', scope: 'app:shop', install: '', locale: 'pl_PL', connectionId: null, model: null, capTokens: 0, reservedTokens: 0, spentIn: 0, spentOut: 0, status: 'done', failedKeys: null, startedBy: null, createdAt: 1_800_000_000_000, updatedAt: 1_800_000_000_000, finishedAt: null }).execute();

      const before = await words('locale=pl_PL&state=ai');
      expect(before.counts.ai).toBe(3);
      expect(before.total).toBe(3);
      expect(before.runs).toEqual([
        { runId: 'trr_2', drafts: 1, startedAt: 1_800_000_000_000 },
        { runId: 'trr_1', drafts: 2, startedAt: null },
      ]);

      const approve = (body: Record<string, unknown>) => send('POST', '/api/v1/i18n/approve', { scope: 'app:shop', install: '', locale: 'pl_PL', ...body });
      expect((await approve({ keys: [{ part: 'customer', key: 'cart.title' }] })).json()).toMatchObject({ approved: 1 });
      expect((await item('locale=pl_PL', 'cart.title'))).toMatchObject({ state: 'edited', edit: { origin: 'ai', approvedAt: expect.any(Number) } });
      expect((await approve({ runId: 'trr_2' })).json()).toMatchObject({ approved: 1 });
      expect((await approve({ all: true })).json()).toMatchObject({ approved: 1 });
      expect((await approve({ all: true })).json()).toMatchObject({ approved: 0 });
      expect((await approve({ all: true, runId: 'trr_1' })).statusCode).toBe(422);
      expect((await words('locale=pl_PL')).counts.ai).toBe(0);
      const audit = await t.meta.db.selectFrom('adminium_audit_log').select(['action']).where('action', '=', 'i18n.approve').execute();
      expect(audit).toHaveLength(3);
    });

    it('takes a business\'s own English beside the shipped one, and serves it to people reading in English alone', async () => {
      const put = await send('PUT', '/api/v1/i18n/packages/app%3Ashop/words', { install: '', locale: 'en_US', part: 'customer', key: 'cart.title', value: 'Your bag' });
      expect(put.statusCode, put.body).toBe(200);
      const own = await item('locale=en_US', 'cart.title');
      expect(own).toMatchObject({ english: 'Your basket', state: 'edited', edit: { value: 'Your bag', sourceText: 'Your basket' } });
      expect((await packageWords(t.meta, 'app:shop', 'shop', 'en-US', ['customer'], 'public'))['cart.title']).toBe('Your bag');
      expect(await packageWords(t.meta, 'app:shop', 'shop', 'fr-FR', ['customer'], 'public')).not.toHaveProperty('cart.title');
    });

    it("clears English changed with Still right, keeping the edit", async () => {
      await translationsRepo(t.meta).upsert({ scope: 'app:shop', locale: 'de_DE', namespace: 'customer', key: 'cart.title', value: 'Ihr Korb', sourceText: 'Your cart' });
      const changed = await item('locale=de_DE', 'cart.title');
      expect(changed).toMatchObject({ state: 'changed', shipped: 'Ihr Warenkorb', edit: { value: 'Ihr Korb', sourceText: 'Your cart' } });
      const res = await send('POST', '/api/v1/i18n/packages/app%3Ashop/still-right', { install: '', locale: 'de_DE', part: 'customer', key: 'cart.title' });
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json().row).toMatchObject({ state: 'edited', states: ['edited'], edit: { value: 'Ihr Korb', sourceText: 'Your basket' } });
      expect((await send('POST', '/api/v1/i18n/packages/app%3Ashop/still-right', { install: '', locale: 'de_DE', part: 'customer', key: 'nav.open' })).statusCode).toBe(404);
    });

    it('searches the English and the translated words, filters by state, and shows plurals, labels and unused words', async () => {
      await translationsRepo(t.meta).upsertMany([
        { scope: 'app:shop', locale: 'pl_PL', namespace: 'customer', key: 'cart.title', value: 'Twój koszyk', sourceText: 'Your basket' },
        { scope: 'app:shop', locale: 'pl_PL', namespace: 'customer', key: 'old.word', value: 'Stare', sourceText: 'Old' },
      ]);
      await translationsRepo(t.meta).markUnused('app:shop', new Map([['customer', new Set(['cart.title'])]]), 1_800_000_000_000);

      expect((await words('locale=de_DE&q=WARENKORB')).items.map((one) => one.key)).toEqual(['cart.title']);
      expect((await words('locale=pl_PL&q=koszyk')).items.map((one) => one.key)).toEqual(['cart.title']);
      expect((await words('locale=pl_PL&q=obligation')).items.map((one) => one.key)).toEqual(['legal.notice']);
      const all = await words('locale=pl_PL');
      expect(all.counts).toEqual({ all: 6, untranslated: 3, changed: 0, ai: 0, locked: 1, unused: 1, edited: 1, shipped: 0 });
      expect(all.items.find((one) => one.key === 'cart.items')).toMatchObject({ state: 'untranslated', plural: ['one', 'few', 'many', 'other'] });
      expect(all.items.find((one) => one.key === 'Orders')).toMatchObject({ part: 'manifest', keyedByEnglish: true, plural: null });
      expect(all.items.find((one) => one.key === 'nav.open')).toMatchObject({ accessibleName: true });
      expect(all.items.find((one) => one.key === 'legal.notice')).toMatchObject({ state: 'locked', lock: { kind: 'package', shipped: false } });
      expect(all.items.find((one) => one.key === 'old.word')).toMatchObject({ state: 'unused', deleteAt: 1_800_000_000_000 + 90 * 86_400_000 });
      const unused = await words('locale=pl_PL&state=unused');
      expect(unused.items.map((one) => one.key)).toEqual(['old.word']);
      expect(unused.counts.untranslated).toBe(3);
      expect((await words('locale=pl_PL&part=manifest')).items.map((one) => one.key)).toEqual(['Orders']);
      expect((await words('locale=pl_PL&state=locked&q=basket')).total).toBe(0);
      expect((await words('locale=de_DE&limit=2&offset=1')).items).toHaveLength(2);
      // Delete now: a word the package no longer uses.
      expect((await send('DELETE', '/api/v1/i18n/packages/app%3Ashop/words?locale=pl_PL&part=customer&key=old.word')).statusCode).toBe(200);
      expect((await words('locale=pl_PL&state=unused')).total).toBe(0);
      const audit = await t.meta.db.selectFrom('adminium_audit_log').select(['action']).where('action', '=', 'i18n.word.delete-unused').execute();
      expect(audit).toHaveLength(1);
      // The core reads the same way; its words are written where they always were.
      const core = await get('/api/v1/i18n/packages/workspace/words?locale=de_DE&limit=3');
      expect(core.statusCode, core.body).toBe(200);
      expect(core.json().items).toHaveLength(3);
      expect((await send('PUT', '/api/v1/i18n/packages/workspace/words', { locale: 'de_DE', part: 'common', key: 'account.title', value: 'Konto' })).json().error.code).toBe('ERR_I18N_SCOPE');
      expect((await get('/api/v1/i18n/packages/app%3Ashop/words?locale=sv_SE')).json().error.code).toBe('ERR_I18N_LANGUAGE');
    });

    it('refuses a locked word, a broken message, a blank accessible name and a word past the room for edits', async () => {
      const put = (key: string, value: string, locale = 'pl_PL') => send('PUT', '/api/v1/i18n/packages/app%3Ashop/words', { locale, part: 'customer', key, value });
      expect((await put('legal.notice', 'Zamawiam z obowiązkiem zapłaty')).json().error.code).toBe('ERR_I18N_LOCKED');
      expect((await put('legal.notice', 'Bestellen', 'de_DE')).json().error.code).toBe('ERR_I18N_LOCKED');
      expect((await send('PUT', '/api/v1/i18n/packages/kit%3Alegal/words', { locale: 'pl_PL', part: 'shared', key: Object.keys(KIT_ENGLISH)[0], value: 'x' })).json().error.code).toBe('ERR_I18N_LOCKED');
      expect((await put('cart.items', '{count} rzecz|{count} rzeczy')).json().error.code).toBe('ERR_I18N_INVALID_MESSAGE');
      expect((await put('cart.title', '{name} koszyk')).json().error.code).toBe('ERR_I18N_INVALID_MESSAGE');
      expect((await put('nav.open', '')).json().error.code).toBe('ERR_I18N_INVALID_MESSAGE');
      expect((await put('no.such', 'x')).json().error.code).toBe('ERR_I18N_UNKNOWN_KEY');
      // The shop ships little, so its room is the floor: one word of 9,000 bytes does not fit.
      expect((await put('cart.title', '€'.repeat(3000))).json().error.code).toBe('ERR_I18N_BUDGET_EXCEEDED');
      expect((await put('cart.title', '€'.repeat(2000))).statusCode).toBe(200);
      // Replacing a word counts only the difference.
      expect((await put('cart.title', '€'.repeat(2500))).statusCode).toBe(200);
      expect((await put('nav.open', '€'.repeat(2500))).json().error.code).toBe('ERR_I18N_BUDGET_EXCEEDED');
      // A skin's word is plain text, kept per install of the app it skins.
      const skin = await send('PUT', '/api/v1/i18n/packages/skin%3Abirch/words', { install: 'shop', locale: 'de_DE', part: 'customer', key: 'bye', value: 'Tschüss' });
      expect(skin.statusCode, skin.body).toBe(200);
      expect(skin.json().row).toMatchObject({ state: 'edited', edit: { own: true } });
      expect((await send('PUT', '/api/v1/i18n/packages/skin%3Abirch/words', { install: 'shop~quay', locale: 'de_DE', part: 'customer', key: 'bye', value: 'x' })).statusCode).toBe(404);
      expect((await send('PUT', '/api/v1/i18n/packages/app%3Ashop/words', { locale: 'de_DE', part: 'customer', key: 'cart.title', value: 'x' }, t.viewer)).statusCode).toBe(403);
    });
  });
}

