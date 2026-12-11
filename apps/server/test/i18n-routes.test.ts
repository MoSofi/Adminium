// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Runtime-translations routes.
 *
 * The assertions concentrate on the things that are load-bearing rather than
 * on CRUD happy paths: the validator's rejections (which are the ONLY thing
 * standing between an admin's typing and every user's screen once the build
 * gates can no longer see the text), the built-in field lock, and the
 * cross-store cleanup a locale delete has to perform.
 */
import BetterSqlite3 from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createSqliteMetaDb,
  emailTemplatesRepo,
  firstRun,
  localesRepo,
  manifestsRepo,
  textTemplatesRepo,
  rolesRepo,
  settingsRepo,
  translationsRepo,
  userPrefsRepo,
  usersRepo,
  type MetaDb,
  type Role,
  type User,
} from '@adminium/meta';
import { resetRuntimeLocales } from '@adminium/i18n';

import { buildServer, type AdminiumServer } from '../src/app.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { RealtimeHub, type RealtimeEvent } from '../src/realtime/hub.js';
import { i18nRoutes, I18N_CHANGED } from '../src/routes/i18n/index.js';
import { contentHashOf } from '../src/apps/manifest-outbox.js';
import type { TranslationsFolder } from '../src/translations/folder.js';
import { KIT_ENGLISH, kitWords } from '@adminium/legal-kit';
import { makeEnv, type InjectPayload } from './helpers.js';

interface Harness {
  app: AdminiumServer;
  meta: MetaDb;
  events: RealtimeEvent[];
  superAdmin: User;
  viewer: User;
  /** The built-in Admin: holds the words, not the settings. */
  admin: User;
}

/** The packages' own folders, as an installed copy has them: where their locked keys are named. */
const folders = new Map<string, TranslationsFolder>();

function asUser(user: User): Record<string, string> {
  return { 'x-test-user-id': user.id };
}

async function buildHarness(): Promise<Harness> {
  const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);

  const roles = rolesRepo(meta);
  const users = usersRepo(meta);
  async function makeUser(name: string, roleSlug: string): Promise<User> {
    const role: Role | null = await roles.findBySlug(roleSlug);
    if (role === null) throw new Error(`missing built-in role ${roleSlug}`);
    const user = await users.create({
      email: `${name.toLowerCase()}@adminium.test`,
      name,
      passwordHash: 'test-hash',
      status: 'active',
    });
    await roles.assignToUser(user.id, role.id);
    return user;
  }
  const superAdmin = await makeUser('Ava', 'super-admin');
  const viewer = await makeUser('Liam', 'viewer');
  const admin = await makeUser('Noor', 'admin');

  const app = await buildServer({ env: makeEnv(), logger: false });
  app.addHook('onRequest', async (request) => {
    const id = request.headers['x-test-user-id'];
    if (typeof id === 'string') {
      const user = await users.findById(id);
      if (user !== null) {
        (request as unknown as { user: { id: string; name: string; email: string } }).user = {
          id: user.id,
          name: user.name,
          email: user.email,
        };
      }
    }
  });
  await app.register(rbacPlugin, { meta });

  const hub = new RealtimeHub();
  const events: RealtimeEvent[] = [];
  hub.subscribe('config-changed', (event) => events.push(event));
  app.decorate('realtime', hub);

  await app.register(
    async (api) => {
      await api.register(i18nRoutes({ meta, packageFolder: async (scope) => folders.get(scope) ?? null }));
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  return { app, meta, events, superAdmin, viewer, admin };
}

/** A key that certainly exists in the compiled en-US bundles. */
const KEY = { locale: 'de_DE', namespace: 'common', key: 'account.title' } as const;

describe('i18n routes', () => {
  let t: Harness;

  beforeEach(async () => {
    t = await buildHarness();
  });

  afterEach(async () => {
    await t.app.close();
    await t.meta.db.destroy();
    resetRuntimeLocales();
  });

  const put = async (body: InjectPayload, user = t.superAdmin) =>
    t.app.inject({ method: 'PUT', url: '/api/v1/i18n/keys', headers: asUser(user), payload: body });

  it('manifest lists the compiled eight, all enabled, with a zero version', async () => {
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/v1/i18n/manifest',
      headers: asUser(t.viewer),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.version).toBe(0);
    expect(body.locales).toHaveLength(8);
    expect(body.locales.every((l: { builtin: boolean; enabled: boolean }) => l.builtin && l.enabled)).toBe(true);
    expect(body.locales.find((l: { locale: string }) => l.locale === 'ar_EG').dir).toBe('rtl');
  });

  it('refuses writes without translations.manage', async () => {
    const res = await put({ ...KEY, value: 'Mein Konto' }, t.viewer);
    expect(res.statusCode).toBe(403);
    expect(res.body).toContain('system:translations:manage');
  });

  it('lets a role with the words and not the settings edit words, but not the languages', async () => {
    expect((await put({ ...KEY, value: 'Mein Konto' }, t.admin)).statusCode).toBe(200);
    const keys = await t.app.inject({ method: 'GET', url: '/api/v1/i18n/keys?locale=de_DE&namespace=common', headers: asUser(t.admin) });
    expect(keys.statusCode).toBe(200);
    const list = await t.app.inject({ method: 'GET', url: '/api/v1/i18n/locales', headers: asUser(t.admin) });
    expect(list.statusCode).toBe(200);
    const add = await t.app.inject({
      method: 'POST',
      url: '/api/v1/i18n/locales',
      headers: asUser(t.admin),
      payload: { locale: 'pl_PL', english: 'Polish', native: 'Polski', dir: 'ltr', fontHint: 'latin', intlTag: 'pl-PL' },
    });
    expect(add.statusCode).toBe(403);
    expect(add.body).toContain('system:settings:manage');
    const off = await t.app.inject({ method: 'PATCH', url: '/api/v1/i18n/locales/de_DE', headers: asUser(t.admin), payload: { enabled: false } });
    expect(off.statusCode).toBe(403);
    const gone = await t.app.inject({ method: 'DELETE', url: '/api/v1/i18n/locales/de_DE?reassignTo=en_US', headers: asUser(t.admin) });
    expect(gone.statusCode).toBe(403);
  });

  it('refuses the language list to a role with neither key', async () => {
    const list = await t.app.inject({ method: 'GET', url: '/api/v1/i18n/locales', headers: asUser(t.viewer) });
    expect(list.statusCode).toBe(403);
  });

  it('stores an override, bumps the version and broadcasts', async () => {
    const res = await put({ ...KEY, value: 'Mein Konto' });
    expect(res.statusCode).toBe(200);
    expect(res.json().version).toBe(1);
    expect(t.events.some((e) => e.type === I18N_CHANGED)).toBe(true);

    const bundle = await t.app.inject({
      method: 'GET',
      url: '/api/v1/i18n/bundle/de_DE/common',
      headers: asUser(t.viewer),
    });
    // OVERRIDES only — never the compiled bundle.
    expect(bundle.json().overrides).toEqual({ 'account.title': 'Mein Konto' });
  });

  it("serves a package's changed words for one part, the install's own over every install's", async () => {
    const repo = translationsRepo(t.meta);
    await repo.upsertMany([
      { scope: 'addon:forms', locale: 'de_DE', namespace: 'staff', key: 'list.title', value: 'Formulare' },
      { scope: 'addon:forms', locale: 'de_DE', namespace: 'staff', key: 'list.empty', value: 'Noch keine' },
      { scope: 'addon:forms', install: 'forms~b', locale: 'de_DE', namespace: 'staff', key: 'list.title', value: 'Umfragen' },
      { scope: 'addon:forms', locale: 'de_DE', namespace: 'customer', key: 'submit', value: 'Senden' },
    ]);
    const get = (url: string) => t.app.inject({ method: 'GET', url, headers: asUser(t.viewer) });
    const every = await get('/api/v1/i18n/bundle/de_DE/staff?scope=addon%3Aforms');
    expect(every.statusCode, every.body).toBe(200);
    expect(every.json().overrides).toEqual({ 'list.title': 'Formulare', 'list.empty': 'Noch keine' });
    expect(every.json().version).toBeGreaterThan(0);
    const one = await get('/api/v1/i18n/bundle/de_DE/staff?scope=addon%3Aforms&install=forms~b');
    expect(one.json().overrides).toEqual({ 'list.title': 'Umfragen', 'list.empty': 'Noch keine' });
    // The core's words are untouched by a package's.
    expect((await get('/api/v1/i18n/bundle/de_DE/common')).json().overrides).toEqual({});
    // A part without a package, a package without a part, and a scope naming nothing are refused.
    expect((await get('/api/v1/i18n/bundle/de_DE/staff')).statusCode).toBe(422);
    expect((await get('/api/v1/i18n/bundle/de_DE/common?scope=addon%3Aforms')).statusCode).toBe(422);
    expect((await get('/api/v1/i18n/bundle/de_DE/staff?scope=nothing')).statusCode).toBe(422);
  });

  it("writes a legal word only in a language the kit does not ship, once the person types that they answer for it", async () => {
    await localesRepo(t.meta).upsertCustom('pl_PL', { english: 'Polish', native: 'Polski', dir: 'ltr', fontHint: 'latin', intlTag: 'pl', pluralCategories: ['one', 'few', 'many', 'other'] });
    const get = (url: string, user: User = t.admin) => t.app.inject({ method: 'GET', url, headers: asUser(user) });
    const put = (body: Record<string, unknown>) => t.app.inject({ method: 'PUT', url: '/api/v1/i18n/locked', headers: asUser(t.admin), payload: body as InjectPayload });
    const id = 'email.receipt.subject';
    const SENTENCE = 'I answer for this legal wording in Polski';

    const polish = await get('/api/v1/i18n/locked?scope=kit%3Alegal&locale=pl_PL');
    expect(polish.statusCode).toBe(200);
    expect(polish.json().language).toEqual({ tag: 'pl-PL', name: 'Polski' });
    expect(polish.json().sentence).toBe(SENTENCE);
    expect(polish.json().words).toHaveLength(Object.keys(KIT_ENGLISH).length);
    expect(polish.json().words.find((word: { key: string }) => word.key === id)).toEqual({ key: id, part: 'shared', english: KIT_ENGLISH[id], shipped: false, value: null, checked: { tag: 'de-DE', name: 'Deutsch', value: kitWords('de-DE')[id] } });
    // In a language the kit ships, every word is locked outright, and nobody is asked to answer for one.
    const german = await get('/api/v1/i18n/locked?scope=kit%3Alegal&locale=de_DE');
    expect(german.json().sentence).toBeNull();
    expect(german.json().words.every((word: { shipped: boolean }) => word.shipped)).toBe(true);
    expect(german.json().words.find((word: { key: string }) => word.key === id).value).toBe(kitWords('de-DE')[id]);
    // Beside a German word, another checked language: French.
    expect(german.json().words.find((word: { key: string }) => word.key === id).checked.tag).toBe('fr-FR');
    expect((await get('/api/v1/i18n/locked?scope=kit%3Alegal&locale=pl_PL', t.viewer)).statusCode).toBe(403);
    expect((await get('/api/v1/i18n/locked?scope=kit%3Alegal&locale=sv_SE')).json().error.code).toBe('ERR_I18N_LANGUAGE');

    const word = { scope: 'kit:legal', locale: 'pl_PL', key: id, value: 'Otrzymaliśmy odstąpienie {{withdrawal.number}}', sentence: SENTENCE };
    expect((await put({ ...word, locale: 'de_DE', sentence: 'I answer for this legal wording in Deutsch' })).json().error.code).toBe('ERR_I18N_LOCKED');
    expect((await put({ ...word, sentence: 'I answer for it' })).json().error.code).toBe('ERR_I18N_SENTENCE');
    expect((await put({ ...word, value: 'Otrzymaliśmy {{withdrawal.secret}}' })).json().error.code).toBe('ERR_I18N_INVALID_MESSAGE');
    expect((await put({ ...word, key: 'no.such.word' })).json().error.code).toBe('ERR_I18N_NOT_LOCKED');
    // Typed as people type: case, spaces and a last full stop aside.
    const wrote = await put({ ...word, sentence: `  ${SENTENCE.toLowerCase()}.` });
    expect(wrote.statusCode).toBe(200);
    expect(wrote.json().version).toBeGreaterThan(0);
    expect((await get('/api/v1/i18n/locked?scope=kit%3Alegal&locale=pl_PL')).json().words.find((one: { key: string }) => one.key === id).value).toBe(word.value);
    // Who answered for which word, in which language, with the sentence they typed.
    const audit = await t.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'i18n.locked.write').execute();
    expect(audit).toHaveLength(1);
    expect(audit[0]!.actorId).toBe(t.admin.id);
    expect(JSON.stringify(audit[0])).toContain(SENTENCE);
  });

  it("writes a package's locked key only in a language its own files lack", async () => {
    await localesRepo(t.meta).upsertCustom('pl_PL', { english: 'Polish', native: 'Polski', dir: 'ltr', fontHint: 'latin', intlTag: 'pl', pluralCategories: ['one', 'few', 'many', 'other'] });
    folders.set('app:shop', {
      index: { format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE'], partial: [], parts: ['customer'], plural: 'pipe', locked: ['notice'], sensitive: [], accessibleNames: [] },
      words: new Map([['customer', new Map([['en-US', new Map([['notice', 'Our notice'], ['hello', 'Hello']])], ['de-DE', new Map([['notice', 'Unser Hinweis'], ['hello', 'Hallo']])]])]]),
    } as unknown as TranslationsFolder);
    try {
      const listed = await t.app.inject({ method: 'GET', url: '/api/v1/i18n/locked?scope=app%3Ashop&locale=pl_PL', headers: asUser(t.admin) });
      expect(listed.json()).toEqual({ language: { tag: 'pl-PL', name: 'Polski' }, sentence: 'I answer for this locked wording in Polski', words: [{ key: 'notice', part: 'customer', english: 'Our notice', shipped: false, value: null, checked: { tag: 'de-DE', name: 'Deutsch', value: 'Unser Hinweis' } }] });
      const put = (body: Record<string, unknown>) => t.app.inject({ method: 'PUT', url: '/api/v1/i18n/locked', headers: asUser(t.admin), payload: { scope: 'app:shop', locale: 'pl_PL', sentence: 'I answer for this locked wording in Polski', ...body } as InjectPayload });
      expect((await put({ key: 'hello', value: 'Cześć' })).json().error.code).toBe('ERR_I18N_NOT_LOCKED');
      const german = await t.app.inject({ method: 'GET', url: '/api/v1/i18n/locked?scope=app%3Ashop&locale=de_DE', headers: asUser(t.admin) });
      expect(german.json().words).toEqual([{ key: 'notice', part: 'customer', english: 'Our notice', shipped: true, value: 'Unser Hinweis', checked: null }]);
      expect((await put({ key: 'notice', value: 'Nasza informacja' })).statusCode).toBe(200);
      const stored = await translationsRepo(t.meta).listBundle('pl_PL', 'customer', { scope: 'app:shop', install: '' });
      expect(stored.map((row) => [row.key, row.value, row.origin])).toEqual([['notice', 'Nasza informacja', 'person']]);
      expect((await t.app.inject({ method: 'GET', url: '/api/v1/i18n/locked?scope=app%3Agone&locale=pl_PL', headers: asUser(t.admin) })).statusCode).toBe(404);
      expect((await t.app.inject({ method: 'GET', url: '/api/v1/i18n/locked?scope=skin%3Afern&locale=pl_PL', headers: asUser(t.admin) })).statusCode).toBe(422);
    } finally {
      folders.clear();
    }
  });

  it("lists an app's e-mails and texts under it, which were changed, and where each is changed", async () => {
    const manifests = manifestsRepo(t.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v });
    const bare = await manifests.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', document: { name: 'Shop' } });
    const kiln = await manifests.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', scopeKey: 'kiln', instanceSlug: 'kiln', document: { name: 'Shop' } });
    const mails = emailTemplatesRepo(t.meta);
    const mail = { name: 'Order received', subject: 'Thanks', blocks: [], enabled: true, managedBy: 'shop', installId: bare.row.id };
    const wrote = await mails.upsert('shop.order', 'de_DE', mail);
    await mails.upsert('shop.order', 'de_DE', { ...mail, contentHash: contentHashOf(wrote) });
    await mails.upsert('shop.order~kiln', 'de_DE', { ...mail, installId: kiln.row.id, contentHash: 'what-the-app-wrote-before-somebody-changed-it' });
    const texts = textTemplatesRepo(t.meta);
    await texts.upsert('shop.ready', 'en_US', { name: 'Ready', body: 'Your order is ready.', enabled: true, managedBy: 'shop', installId: bare.row.id, contentHash: 'changed-since' });

    const get = (url: string, user = t.superAdmin) => t.app.inject({ method: 'GET', url, headers: asUser(user) });
    const one = await get('/api/v1/i18n/packages/app%3Ashop/templates?install=shop');
    expect(one.statusCode, one.body).toBe(200);
    expect(one.json().templates).toEqual([
      { kind: 'email', key: 'shop.order', locale: 'de_DE', name: 'Order received', edited: false, edit: { method: 'PUT', path: `/api/v1/email-templates/${wrote.id}` } },
      { kind: 'text', key: 'shop.ready', locale: 'en_US', name: 'Ready', edited: true, edit: { method: 'PUT', path: '/api/v1/sms/text-templates/shop.ready/en_US' } },
    ]);
    const other = (await get('/api/v1/i18n/packages/app%3Ashop/templates?install=shop~kiln')).json().templates as { key: string; edited: boolean }[];
    expect(other).toEqual([expect.objectContaining({ key: 'shop.order~kiln', edited: true })]);
    expect(((await get('/api/v1/i18n/packages/app%3Ashop/templates')).json().templates as unknown[]).length).toBe(3);
    // An add-on ships none; an install the app does not have is not found; somebody who may not edit words may not list them.
    expect((await get('/api/v1/i18n/packages/addon%3Aforms/templates')).statusCode).toBe(422);
    expect((await get('/api/v1/i18n/packages/app%3Ashop/templates?install=shop~nowhere')).statusCode).toBe(404);
    expect((await get('/api/v1/i18n/packages/app%3Ashop/templates', t.viewer)).statusCode).toBe(403);
  });

  it('resets to the built-in with a hard delete and bumps again', async () => {
    await put({ ...KEY, value: 'Mein Konto' });
    const res = await t.app.inject({
      method: 'DELETE',
      url: '/api/v1/i18n/keys?locale=de_DE&namespace=common&key=account.title',
      headers: asUser(t.superAdmin),
    });
    expect(res.statusCode).toBe(200);
    // The version MUST move on a delete — a MAX(updated_at) stamp could not
    // see this, and it is the most common admin operation.
    expect(res.json().version).toBe(2);
    expect(await translationsRepo(t.meta).get(KEY)).toBeNull();
  });

  it('rejects an unknown key so a bad import cannot grow junk rows', async () => {
    const res = await put({ ...KEY, key: 'not.a.real.key', value: 'x' });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('ERR_I18N_INVALID_MESSAGE');
  });

  it('rejects placeholder drift and a changed placeholder type', async () => {
    // `studio:remap.diff.count` is `{count} changes` in en-US.
    const drift = await put({
      locale: 'de_DE',
      namespace: 'studio',
      key: 'remap.diff.count',
      value: 'Änderungen',
    });
    expect(drift.statusCode).toBe(422);

    // Type change is the literal-token hazard.
    const typed = await put({
      locale: 'de_DE',
      namespace: 'studio',
      key: 'remap.diff.count',
      value: '{count, number} Änderungen',
    });
    expect(typed.statusCode).toBe(422);

    const ok = await put({
      locale: 'de_DE',
      namespace: 'studio',
      key: 'remap.diff.count',
      value: '{count} Änderungen',
    });
    expect(ok.statusCode).toBe(200);
  });

  it('refuses to blank a key that feeds an accessible name', async () => {
    const keys = await t.app.inject({
      method: 'GET',
      url: '/api/v1/i18n/keys?locale=de_DE&namespace=common&state=all&limit=200',
      headers: asUser(t.superAdmin),
    });
    const critical = keys
      .json()
      .items.find((row: { a11yCritical: boolean }) => row.a11yCritical) as { key: string } | undefined;
    expect(critical, 'expected at least one a11y-critical key in common').toBeDefined();

    const blanked = await put({
      locale: 'de_DE',
      namespace: 'common',
      key: critical?.key,
      value: '',
    });
    expect(blanked.statusCode).toBe(422);
    expect(blanked.json().error.message).toMatch(/accessible name/i);
  });

  it('never lists or takes an override of the words the server puts in a text', async () => {
    const listed = await t.app.inject({ method: 'GET', url: '/api/v1/i18n/keys?locale=de_DE&namespace=email&state=all&limit=200&q=texts.', headers: asUser(t.superAdmin) });
    expect(listed.statusCode).toBe(200);
    expect((listed.json().items as { key: string }[]).filter((row) => row.key.startsWith('texts.'))).toEqual([]);
    const searched = await t.app.inject({ method: 'GET', url: `/api/v1/i18n/keys?locale=de_DE&namespace=email&state=all&limit=200&q=${encodeURIComponent('STOP')}`, headers: asUser(t.superAdmin) });
    expect((searched.json().items as { key: string }[]).some((row) => row.key.startsWith('texts.'))).toBe(false);
    const written = await put({ locale: 'de_DE', namespace: 'email', key: 'texts.stopConfirmed', value: 'Sie sind abgemeldet. Wollen Sie ein Angebot?' });
    expect(written.statusCode).toBe(422);
    expect(written.json().error.message).toMatch(/fixed/i);
    const bulk = await t.app.inject({ method: 'POST', url: '/api/v1/i18n/keys/bulk', headers: asUser(t.superAdmin), payload: { items: [{ locale: 'de_DE', namespace: 'email', key: 'texts.optOut.reply', value: 'Schreiben Sie uns.' }] } });
    expect(bulk.json().written).toBe(0);
    expect(bulk.json().rejected).toHaveLength(1);
    expect(await translationsRepo(t.meta).get({ locale: 'de_DE', namespace: 'email', key: 'texts.optOut.reply' })).toBeNull();
  });

  it('reports item-wise rejections in a bulk write instead of failing the batch', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/i18n/keys/bulk',
      headers: asUser(t.superAdmin),
      payload: {
        items: [
          { ...KEY, value: 'Mein Konto' },
          { ...KEY, key: 'nope.not.here', value: 'x' },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().written).toBe(1);
    expect(res.json().rejected).toHaveLength(1);
  });

  it('locks the immutable fields of a built-in locale', async () => {
    const hijack = await t.app.inject({
      method: 'PATCH',
      url: '/api/v1/i18n/locales/ar_EG',
      headers: asUser(t.superAdmin),
      payload: { dir: 'ltr' },
    });
    expect(hijack.statusCode).toBe(422);
    expect(hijack.json().error.code).toBe('ERR_I18N_BUILTIN_FIELD_LOCKED');

    const disable = await t.app.inject({
      method: 'PATCH',
      url: '/api/v1/i18n/locales/ar_EG',
      headers: asUser(t.superAdmin),
      payload: { enabled: false },
    });
    expect(disable.statusCode).toBe(200);
    expect(disable.json().locale.enabled).toBe(false);
    expect(disable.json().locale.dir).toBe('rtl');
  });

  it('creates a custom locale with frozen plural categories from its borrow tag', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/i18n/locales',
      headers: asUser(t.superAdmin),
      payload: {
        locale: 'tlh_KL',
        english: 'Klingon',
        native: 'tlhIngan Hol',
        dir: 'ltr',
        fontHint: 'latin',
        intlTag: 'pl-PL',
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().locale.pluralCategories).toEqual(
      expect.arrayContaining(['one', 'few', 'many', 'other']),
    );
  });

  it('rejects a borrow tag no ICU implementation has rules for', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/i18n/locales',
      headers: asUser(t.superAdmin),
      payload: {
        locale: 'xx_YY',
        english: 'X',
        native: 'X',
        dir: 'ltr',
        fontHint: 'latin',
        intlTag: 'not a tag',
      },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('ERR_I18N_BAD_INTL_TAG');
  });

  it('refuses to delete a compiled locale', async () => {
    const res = await t.app.inject({
      method: 'DELETE',
      url: '/api/v1/i18n/locales/de_DE',
      headers: asUser(t.superAdmin),
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('ERR_I18N_BUILTIN_LOCALE');
  });

  it('refuses to delete the workspace default', async () => {
    await t.app.inject({
      method: 'POST',
      url: '/api/v1/i18n/locales',
      headers: asUser(t.superAdmin),
      payload: { locale: 'sw_KE', english: 'Swahili', native: 'Kiswahili', dir: 'ltr', fontHint: 'latin', intlTag: 'sw-KE' },
    });
    await settingsRepo(t.meta).set('locale.default', 'sw_KE');

    const res = await t.app.inject({
      method: 'DELETE',
      url: '/api/v1/i18n/locales/sw_KE',
      headers: asUser(t.superAdmin),
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('ERR_I18N_LOCALE_IS_DEFAULT');
  });

  // The delete has to reach FOUR stores. Missing one leaves an
  // orphan that renders as a raw identifier or collides on a unique index.
  it('cleans up user prefs, overrides and email variants when a locale is deleted', async () => {
    await t.app.inject({
      method: 'POST',
      url: '/api/v1/i18n/locales',
      headers: asUser(t.superAdmin),
      payload: { locale: 'sw_KE', english: 'Swahili', native: 'Kiswahili', dir: 'ltr', fontHint: 'latin', intlTag: 'sw-KE' },
    });
    await put({ locale: 'sw_KE', namespace: 'common', key: 'account.title', value: 'Akaunti' });
    await userPrefsRepo(t.meta).set(t.viewer.id, { locale: 'sw_KE' });
    await emailTemplatesRepo(t.meta).upsert('password-reset', 'sw_KE', {
      name: 'Reset',
      subject: 'Weka upya',
      blocks: [],
      enabled: true,
    });

    const res = await t.app.inject({
      method: 'DELETE',
      url: '/api/v1/i18n/locales/sw_KE?reassignTo=inherit',
      headers: asUser(t.superAdmin),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.reassignedUsers).toBe(1);
    expect(body.deletedOverrides).toBe(1);
    expect(body.deletedEmailTemplates).toBe(1);

    // `inherit` means NULL — back to following the workspace default, which is
    // the state the user was in before they ever chose.
    expect((await userPrefsRepo(t.meta).get(t.viewer.id))?.locale).toBeNull();
    expect(await translationsRepo(t.meta).listLocale('sw_KE')).toEqual([]);
    expect(await emailTemplatesRepo(t.meta).findByKeyLocale('password-reset', 'sw_KE')).toBeNull();
  });

  it('marks a row stale once the en-US source moves under it', async () => {
    await translationsRepo(t.meta).upsert({
      ...KEY,
      value: 'Mein Konto',
      sourceText: 'Something the English used to say',
    });
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/v1/i18n/keys?locale=de_DE&namespace=common&state=stale&limit=50',
      headers: asUser(t.superAdmin),
    });
    expect(res.json().items.some((row: { key: string }) => row.key === 'account.title')).toBe(true);
  });
});

describe('i18n transfer', () => {
  let t: Harness;

  beforeEach(async () => {
    t = await buildHarness();
  });
  afterEach(async () => {
    await t.app.close();
    await t.meta.db.destroy();
    resetRuntimeLocales();
  });

  const exportLocale = async (locale: string) =>
    t.app.inject({
      method: 'GET',
      url: `/api/v1/i18n/export/${locale}`,
      headers: asUser(t.superAdmin),
    });

  const importLocale = async (locale: string, payload: InjectPayload, includeSensitive = false) =>
    t.app.inject({
      method: 'POST',
      url: `/api/v1/i18n/import/${locale}?includeSensitive=${String(includeSensitive)}`,
      headers: asUser(t.superAdmin),
      payload,
    });

  it('refuses to import the words the server puts in a text', async () => {
    const exported = await exportLocale('de_DE');
    const imported = await importLocale('de_DE', { ...(exported.json() as Record<string, unknown>), entries: { email: { 'texts.optOut.reply': 'Schreiben Sie uns.' } } });
    expect(imported.statusCode).toBe(200);
    expect(imported.json().written).toBe(0);
    expect(JSON.stringify(imported.json().rejected)).toContain('texts.optOut.reply');
    expect(await translationsRepo(t.meta).get({ locale: 'de_DE', namespace: 'email', key: 'texts.optOut.reply' })).toBeNull();
  });

  it('round-trips a locale', async () => {
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/i18n/keys',
      headers: asUser(t.superAdmin),
      payload: { ...KEY, value: 'Mein Konto' },
    });

    const exported = await exportLocale('de_DE');
    expect(exported.statusCode).toBe(200);
    expect(exported.json().entries.common['account.title']).toBe('Mein Konto');

    const imported = await importLocale('fr_FR', exported.json());
    expect(imported.statusCode).toBe(200);
    expect(imported.json().written).toBe(1);
    expect(await translationsRepo(t.meta).get({ locale: 'fr_FR', namespace: 'common', key: 'account.title' })).not.toBeNull();
  });

  // An import must never GROW the key space — that is how a bad file quietly
  // fills the table with rows nobody can find or delete.
  it('rejects keys this build does not have', async () => {
    const res = await importLocale('de_DE', {
      formatVersion: 1,
      entries: { common: { 'totally.made.up': 'x' } },
    });
    expect(res.json().written).toBe(0);
    expect(res.json().rejected[0].reason).toMatch(/No such key/);
  });

  // Carrying translations turns import into a UI-copy injection channel; the
  // error and sign-in namespaces need saying yes on purpose.
  it('refuses error copy without an explicit opt-in, and reports the count', async () => {
    const payload = { formatVersion: 1, entries: { errors: { NOT_FOUND: 'Gone.' } } };

    const refused = await importLocale('de_DE', payload, false);
    expect(refused.json().written).toBe(0);
    expect(refused.json().sensitiveCount).toBe(1);
    expect(refused.json().rejected[0].reason).toMatch(/explicit opt-in/);

    const allowed = await importLocale('de_DE', payload, true);
    expect(allowed.json().written).toBe(1);
  });

  it('applies the same message validation an editor write gets', async () => {
    const res = await importLocale('de_DE', {
      formatVersion: 1,
      entries: { studio: { 'remap.diff.count': '{count, number} Änderungen' } },
    });
    expect(res.json().written).toBe(0);
    expect(res.json().rejected[0].reason).toMatch(/placeholder/i);
  });

  it('refuses a document from an unknown format version', async () => {
    const res = await importLocale('de_DE', { formatVersion: 9, entries: {} });
    // 422 is this API's validation envelope.
    expect(res.statusCode).toBe(422);
  });
});
