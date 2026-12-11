// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The core's words, finished: budgets measured from what ships and held on
 * every write that adds words, the export that says whose words it holds, a
 * language's words copied into another, how complete each language is, and the
 * built-in e-mails told when their words move.
 */
import BetterSqlite3 from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSqliteMetaDb, firstRun, rolesRepo, translationsRepo, usersRepo, type MetaDb, type User } from '@adminium/meta';
import { LOCALES, loadLocaleBundle, resetRuntimeLocales } from '@adminium/i18n';
import { flattenBundle, sourceIndex } from '@adminium/i18n/editing';

import { buildServer, type AdminiumServer } from '../src/app.js';
import { builtinEmailReseeder } from '../src/email/builtins.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { RealtimeHub } from '../src/realtime/hub.js';
import { BUDGETED_NAMESPACES, bytesAfter, languageBudgetBytes, largestShippedLanguageBytes, shippedWords } from '../src/routes/i18n/budget.js';
import { i18nRoutes } from '../src/routes/i18n/index.js';
import { makeEnv, type InjectPayload } from './helpers.js';

interface Harness {
  app: AdminiumServer;
  meta: MetaDb;
  owner: User;
  emailEdits: { count: number };
}

async function harness(budgets?: { languageBytes?: number; instanceBytes?: number }): Promise<Harness> {
  const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
  const owner = await usersRepo(meta).create({ email: 'ava@adminium.test', name: 'Ava', passwordHash: 'h', status: 'active' });
  await rolesRepo(meta).assignToUser(owner.id, (await rolesRepo(meta).findBySlug('super-admin'))!.id);

  const app = await buildServer({ env: makeEnv(), logger: false });
  app.addHook('onRequest', async (request) => {
    const id = request.headers['x-test-user-id'];
    if (typeof id === 'string') {
      const user = await usersRepo(meta).findById(id);
      if (user !== null) (request as unknown as { user: { id: string; name: string; email: string } }).user = { id: user.id, name: user.name, email: user.email };
    }
  });
  await app.register(rbacPlugin, { meta });
  app.decorate('realtime', new RealtimeHub());
  const emailEdits = { count: 0 };
  await app.register(
    async (api) => {
      await api.register(i18nRoutes({ meta, version: '9.9.9', emailWordsChanged: () => (emailEdits.count += 1), ...(budgets === undefined ? {} : { budgets }) }));
    },
    { prefix: '/api/v1' },
  );
  await app.ready();
  return { app, meta, owner, emailEdits };
}

let t: Harness;

const send = (method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: InjectPayload) =>
  t.app.inject({ method, url, headers: { 'x-test-user-id': t.owner.id }, ...(payload === undefined ? {} : { payload }) });

const put = (locale: string, namespace: string, key: string, value: string) => send('PUT', '/api/v1/i18n/keys', { locale, namespace, key, value });

const addLanguage = (locale: string, intlTag: string, extra: Record<string, unknown> = {}) =>
  send('POST', '/api/v1/i18n/locales', { locale, english: locale, native: locale, dir: 'ltr', fontHint: 'latin', intlTag, ...extra });

afterEach(async () => {
  await t?.app.close();
  await t?.meta.db.destroy();
  resetRuntimeLocales();
});

describe('the language budget', () => {
  it('is measured from the largest shipped language, and is no longer the old fixed 256 KiB', async () => {
    let largest = 0;
    for (const locale of LOCALES) {
      let bytes = 0;
      for (const ns of BUDGETED_NAMESPACES) {
        // English ships its first-paint words inline; the source index is all of them.
        const mod = locale.tag === 'en-US' ? null : await loadLocaleBundle(locale.tag, ns);
        const words = locale.tag === 'en-US' ? sourceIndex().get(ns) : mod === null ? undefined : flattenBundle(mod.default);
        for (const value of words?.values() ?? []) bytes += Buffer.byteLength(value, 'utf8');
      }
      largest = Math.max(largest, bytes);
    }
    expect(await largestShippedLanguageBytes()).toBe(largest);
    expect(await languageBudgetBytes()).toBe(Math.ceil(largest * 1.5));
    expect(await languageBudgetBytes()).toBeGreaterThan(256 * 1024);
  });

  it('reads English whole, its first-paint words included', async () => {
    const common = await shippedWords('en-US', 'common');
    expect(common.size).toBe(sourceIndex().get('common')!.size);
    expect((await shippedWords('de-DE', 'common')).size).toBeGreaterThan(common.size * 0.9);
  });

  it('counts a replaced word by the difference only', () => {
    const existing = new Map([['common:a', '1234567890']]);
    expect(bytesAfter(10, existing, [{ namespace: 'common', key: 'a', value: '12345678901' }])).toBe(11);
    // The last write of one key wins, as in the store.
    expect(bytesAfter(10, existing, [{ namespace: 'common', key: 'a', value: 'x' }, { namespace: 'common', key: 'a', value: 'xy' }])).toBe(2);
    // A namespace outside the measured ones does not count toward the language's budget.
    expect(bytesAfter(10, existing, [{ namespace: 'generated', key: 'b', value: 'abc' }], ['common'])).toBe(10);
  });

  it('takes a whole new language: every English word, written as that language', async () => {
    t = await harness();
    expect((await addLanguage('pl_PL', 'pl-PL')).statusCode).toBe(200);
    const entries: Record<string, Record<string, string>> = {};
    for (const [ns, bundle] of sourceIndex()) {
      if (!(BUDGETED_NAMESPACES as readonly string[]).includes(ns)) continue;
      // Plain words only: plural forms are checked against Polish, which the English ones do not all satisfy.
      for (const [key, english] of bundle) if (!english.includes('{')) (entries[ns] ??= {})[key] = english;
    }
    const res = await send('POST', '/api/v1/i18n/import/pl_PL?includeSensitive=true', { formatVersion: 2, scope: 'workspace', entries });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().written).toBeGreaterThan(5000);
  }, 120_000);

  it('refuses one word past it, and never an edit of a word already there', async () => {
    t = await harness({ languageBytes: 20 });
    expect((await put('de_DE', 'common', 'account.title', '123456789012345')).statusCode).toBe(200);
    // Replacing the same word with one as long fits: it counts only the difference.
    expect((await put('de_DE', 'common', 'account.title', 'abcdefghijklmno')).statusCode).toBe(200);
    const over = await put('de_DE', 'common', 'common.retry', '1234567890');
    expect(over.statusCode).toBe(422);
    expect(over.body).toContain('ERR_I18N_BUDGET_EXCEEDED');
    // Another language has a budget of its own.
    expect((await put('fr_FR', 'common', 'common.retry', '1234567890')).statusCode).toBe(200);
  });

  it('holds a batch and an import to it, refusing them whole', async () => {
    t = await harness({ languageBytes: 20 });
    const bulk = await send('POST', '/api/v1/i18n/keys/bulk', {
      items: [
        { locale: 'de_DE', namespace: 'common', key: 'account.title', value: '1234567890' },
        { locale: 'de_DE', namespace: 'common', key: 'common.retry', value: '12345678901' },
      ],
    });
    expect(bulk.statusCode).toBe(422);
    expect(await translationsRepo(t.meta).listLocale('de_DE')).toEqual([]);
    const imported = await send('POST', '/api/v1/i18n/import/de_DE', { formatVersion: 1, entries: { common: { 'account.title': '1234567890', 'common.retry': '12345678901' } } });
    expect(imported.statusCode).toBe(422);
    expect(await translationsRepo(t.meta).listLocale('de_DE')).toEqual([]);
  });

  it('holds every language together to the instance budget', async () => {
    t = await harness({ instanceBytes: 25 });
    expect((await put('de_DE', 'common', 'account.title', '1234567890')).statusCode).toBe(200);
    expect((await put('fr_FR', 'common', 'account.title', '1234567890')).statusCode).toBe(200);
    const over = await put('da_DK', 'common', 'account.title', '1234567890');
    expect(over.statusCode).toBe(422);
    expect(over.body).toContain('ERR_I18N_INSTANCE_BUDGET_EXCEEDED');
  });

  it('measures a new language copied from another before making it', async () => {
    t = await harness({ languageBytes: 5 });
    await translationsRepo(t.meta).upsertMany([{ locale: 'de_DE', namespace: 'common', key: 'account.title', value: '1234567890' }]);
    const res = await addLanguage('de_AT', 'de-AT', { copyFrom: 'de_DE' });
    expect(res.statusCode).toBe(422);
    // Refused before anything was made: no half-made language is left behind.
    const list = await send('GET', '/api/v1/i18n/locales');
    expect(JSON.stringify(list.json())).not.toContain('de_AT');
  });
});

describe('the export file', () => {
  it('says whose words it holds, and an import of another package’s words is refused whole', async () => {
    t = await harness();
    await put('de_DE', 'common', 'account.title', 'Mein Konto');
    const exported = await send('GET', '/api/v1/i18n/export/de_DE');
    expect(exported.json()).toMatchObject({ formatVersion: 2, scope: 'workspace', package: { kind: 'core', key: 'adminium', version: '9.9.9' }, locale: 'de_DE', exportedKeys: 1 });

    const file = exported.json() as Record<string, unknown>;
    const back = await send('POST', '/api/v1/i18n/import/fr_FR', file);
    expect(back.json().written).toBe(1);

    const foreign = await send('POST', '/api/v1/i18n/import/fr_FR', { ...file, scope: 'app:ordering', package: { kind: 'app', key: 'ordering', version: '0.2.3' } });
    expect(foreign.statusCode).toBe(200);
    expect(foreign.json().written).toBe(0);
    expect(foreign.json().rejected[0].reason).toContain('app "ordering"');
  });
});

describe("a package's words", () => {
  it('export by scope and install, for the author to pull into the package', async () => {
    t = await harness();
    const words = translationsRepo(t.meta);
    await words.upsertMany([
      { scope: 'app:shop', locale: 'de_DE', namespace: 'customer', key: 'cart.total', value: 'Summe' },
      { scope: 'app:shop', install: 'shop~b', locale: 'de_DE', namespace: 'customer', key: 'cart.total', value: 'Gesamt' },
      { locale: 'de_DE', namespace: 'common', key: 'account.title', value: 'Mein Konto' },
    ]);
    const every = await send('GET', '/api/v1/i18n/export/de_DE?scope=app:shop');
    expect(every.statusCode, every.body).toBe(200);
    expect(every.json()).toMatchObject({ formatVersion: 2, scope: 'app:shop', package: { kind: 'app', key: 'shop', version: '' }, exportedKeys: 1, entries: { customer: { 'cart.total': 'Summe' } } });
    const one = await send('GET', '/api/v1/i18n/export/de_DE?scope=app:shop&install=shop~b');
    expect(one.json().entries).toEqual({ customer: { 'cart.total': 'Gesamt' } });
    expect((await send('GET', '/api/v1/i18n/export/de_DE?scope=addon:forms')).json()).toMatchObject({ package: { kind: 'add-on', key: 'forms' }, exportedKeys: 0 });
    expect((await send('GET', '/api/v1/i18n/export/de_DE?scope=theme:dawn')).statusCode).toBe(422);
    // The core's export holds the core's words only.
    expect((await send('GET', '/api/v1/i18n/export/de_DE')).json().entries).toEqual({ common: { 'account.title': 'Mein Konto' } });
  });
});

describe('copying another language', () => {
  it('copies the words it has that this one lacks, keeps an edit, and skips the same words', async () => {
    t = await harness();
    expect((await addLanguage('de_AT', 'de-AT')).statusCode).toBe(200);
    await put('de_DE', 'common', 'account.title', 'Mein Konto');
    await put('de_AT', 'common', 'common.retry', 'Nochmals');

    const res = await send('POST', '/api/v1/i18n/copy/de_AT', { from: 'de_DE' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().written).toBeGreaterThan(1000);
    const tr = translationsRepo(t.meta);
    // The other language's edit, not what it ships.
    expect((await tr.get({ locale: 'de_AT', namespace: 'common', key: 'account.title' }))?.value).toBe('Mein Konto');
    // An edit someone made stays.
    expect((await tr.get({ locale: 'de_AT', namespace: 'common', key: 'common.retry' }))?.value).toBe('Nochmals');

    // Copied again: everything is the same already.
    const again = await send('POST', '/api/v1/i18n/copy/de_AT', { from: 'de_DE' });
    expect(again.json().written).toBe(0);

    const over = await send('POST', '/api/v1/i18n/copy/de_AT', { from: 'de_DE', overwrite: true });
    expect(over.json().written).toBe(1);
    expect((await tr.get({ locale: 'de_AT', namespace: 'common', key: 'common.retry' }))?.value).not.toBe('Nochmals');
  }, 120_000);

  it('refuses a language that is not there, and a copy into itself', async () => {
    t = await harness();
    expect((await send('POST', '/api/v1/i18n/copy/de_DE', { from: 'xx_XX' })).statusCode).toBe(404);
    expect((await send('POST', '/api/v1/i18n/copy/de_DE', { from: 'de_DE' })).statusCode).toBe(422);
  });
});

describe('progress per language', () => {
  it('counts what each language says in its own words, its edits, and edits whose English moved', async () => {
    t = await harness();
    expect((await addLanguage('pl_PL', 'pl-PL')).statusCode).toBe(200);
    await put('pl_PL', 'common', 'account.title', 'Konto');
    await translationsRepo(t.meta).upsertMany([{ locale: 'pl_PL', namespace: 'common', key: 'common.retry', value: 'Ponów', sourceText: 'Try once more' }]);

    const res = await send('GET', '/api/v1/i18n/progress');
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as { total: number; languages: { locale: string; translated: number; edited: number; englishChanged: number }[] };
    expect(body.total).toBeGreaterThan(10_000);
    const of = (locale: string) => body.languages.find((one) => one.locale === locale)!;
    expect(of('en_US').translated).toBe(body.total);
    expect(of('pl_PL')).toEqual({ locale: 'pl_PL', translated: 2, edited: 2, englishChanged: 1 });
    expect(of('de_DE').translated).toBeGreaterThan(body.total * 0.9);
  }, 120_000);
});

describe('the built-in e-mails', () => {
  it('are told after a write to their words, and not after another', async () => {
    t = await harness();
    await put('de_DE', 'common', 'account.title', 'Mein Konto');
    expect(t.emailEdits.count).toBe(0);
    // A word with no placeholders, so any plain word is a valid edit of it.
    const emailKey = [...sourceIndex().get('email')!].find(([, english]) => !/[{<]/.test(english))![0];
    const res = await put('de_DE', 'email', emailKey, 'Ein Wort');
    expect(res.statusCode, res.body).toBe(200);
    expect(t.emailEdits.count).toBe(1);
  });

  it('are drawn once, a while after the last of several edits', async () => {
    vi.useFakeTimers();
    try {
      const seed = vi.fn(async () => undefined);
      const reseed = builtinEmailReseeder({} as MetaDb, null, { delayMs: 1000, seed });
      reseed.request();
      await vi.advanceTimersByTimeAsync(600);
      reseed.request();
      reseed.request();
      await vi.advanceTimersByTimeAsync(600);
      expect(seed).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(500);
      expect(seed).toHaveBeenCalledTimes(1);
      reseed.request();
      await reseed.flush();
      expect(seed).toHaveBeenCalledTimes(2);
      reseed.request();
      reseed.stop();
      await vi.advanceTimersByTimeAsync(5000);
      expect(seed).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('report a failed drawing and keep going', async () => {
    const errors: unknown[] = [];
    let calls = 0;
    const reseed = builtinEmailReseeder({} as MetaDb, null, {
      delayMs: 1,
      seed: async () => {
        calls += 1;
        if (calls === 1) throw new Error('boom');
      },
      onError: (error) => errors.push(error),
    });
    reseed.request();
    await reseed.flush();
    reseed.request();
    await reseed.flush();
    expect(calls).toBe(2);
    expect(errors).toHaveLength(1);
  });
});
