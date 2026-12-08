// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Runtime factory tests: ICU plurals/args, the missing-key fallback chain
 * (locale → en-US → defaultValue), lazy bundle loading, and the preloaded
 * live locale switch.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { createI18n, switchLocale } from './create-i18n.js';
import { loadLocaleBundle } from './resources/lazy.js';
import { DEFERRED_NAMESPACES } from './resources/namespaces.js';
import { wordsReady } from './ui-words.js';

/**
 * The first string leaf in a bundle that takes no arguments, as `dotted.key`
 * plus its value.
 *
 * Placeholder-free on purpose. The question here is whether a deferred
 * namespace resolves in the active locale at all; calling `t()` on `{name}
 * wurde wiederhergestellt` without a `name` would instead exercise the ICU
 * error path, which is a different subject with its own tests — and, today,
 * its own defect (the handler's `console.warn` throws `RangeError: Invalid
 * string length` under vitest's console capture, so a missing argument fails
 * as an unreadable crash rather than the warning it promises).
 */
function firstPlainLeaf(node: Record<string, unknown>, prefix = ''): [string, string] {
  for (const [k, v] of Object.entries(node)) {
    const key = prefix === '' ? k : `${prefix}.${k}`;
    if (typeof v === 'string') {
      if (!v.includes('{')) return [key, v];
      continue;
    }
    if (v !== null && typeof v === 'object') {
      try {
        return firstPlainLeaf(v as Record<string, unknown>, key);
      } catch {
        continue; // nothing usable in this subtree; keep looking in the next
      }
    }
  }
  throw new Error(`no argument-free string leaf under ${prefix || '<root>'}`);
}

const DE_COMMON = {
  greeting: 'Hallo {name}',
  tables: '{count, plural, one {Wir haben # Tabelle gefunden} other {Wir haben # Tabellen gefunden}}',
};

describe('createI18n', () => {
  it('starts in the requested locale with the bundled en-US resources', async () => {
    const i18n = await createI18n({ locale: 'en_US' });
    expect(i18n.language).toBe('en-US');
    expect(i18n.t('nav.notificationSettings')).toBe('Notification settings');
    // ui/errors namespaces resolve via the ns: prefix.
    expect(i18n.t('ui:action.cancel')).toBe('Cancel');
    expect(i18n.t('errors:NOT_FOUND')).toBe('That resource doesn’t exist or was removed.');
  });

  it('formats ICU plurals and arguments', async () => {
    const i18n = await createI18n({
      locale: 'en_US',
      resources: {
        'en-US': {
          common: {
            tables: '{count, plural, one {We found # table} other {We found # tables}}',
            hello: 'Hello {name}',
          },
        },
      },
    });
    expect(i18n.t('tables', { count: 1 })).toBe('We found 1 table');
    expect(i18n.t('tables', { count: 8 })).toBe('We found 8 tables');
    expect(i18n.t('hello', { name: 'Ava' })).toBe('Hello Ava');
  });

  it('formats the settings adoption message with plural + number args', async () => {
    const i18n = await createI18n({ locale: 'en_US' });
    // `settings` is a group en-US delivers later: its screens wait for it.
    await wordsReady(i18n, 'common');
    expect(i18n.t('settings.defaults.adoption', { following: 8, total: 12 })).toBe(
      '8 of 12 users follow this default.',
    );
    expect(i18n.t('settings.defaults.adoption', { following: 1, total: 1 })).toBe(
      '1 of 1 user follow this default.',
    );
  });

  it('falls back locale → en-US → defaultValue (chain semantics)', async () => {
    const i18n = await createI18n({
      locale: 'de_DE',
      resources: { 'de-DE': { common: DE_COMMON } },
    });
    // Present in de.
    expect(i18n.t('greeting', { name: 'Ava' })).toBe('Hallo Ava');
    // Missing in de → bundled en-US text.
    expect(i18n.t('nav.notificationSettings')).toBe('Notification settings');
    // Missing everywhere → provided fallback.
    expect(i18n.t('not.a.key', { defaultValue: 'Fallback copy' })).toBe('Fallback copy');
  });

  it('reports missing keys through onMissingKey', async () => {
    const onMissingKey = vi.fn();
    const i18n = await createI18n({ locale: 'en_US', onMissingKey });
    i18n.t('definitely.missing', { defaultValue: 'x' });
    expect(onMissingKey).toHaveBeenCalled();
    const call = onMissingKey.mock.calls[0] as [string, string, string];
    expect(call[1]).toBe('common');
    expect(call[2]).toBe('definitely.missing');
  });

  it('loads lazy bundles through loadBundle and switches without a half-translated frame', async () => {
    const loadBundle = vi.fn(async (tag: string, ns: string) => {
      if (tag === 'de-DE' && ns === 'common') return DE_COMMON;
      return null;
    });
    const i18n = await createI18n({ locale: 'en_US', loadBundle });
    expect(i18n.t('greeting', { name: 'Ava', defaultValue: 'missing' })).toBe('missing');

    await switchLocale(i18n, 'de_DE');
    expect(i18n.language).toBe('de-DE');
    // The de bundle was preloaded before changeLanguage resolved.
    expect(i18n.t('greeting', { name: 'Ava' })).toBe('Hallo Ava');
    expect(i18n.t('tables', { count: 1 })).toBe('Wir haben 1 Tabelle gefunden');
    // en-US remains the fallback for keys the lazy bundle lacks.
    expect(i18n.t('nav.notificationSettings')).toBe('Notification settings');
    expect(loadBundle).toHaveBeenCalledWith('de-DE', 'common');
  });

  it('degrades to en-US when a locale has no bundles at all', async () => {
    const i18n = await createI18n({ locale: 'cs_CZ', loadBundle: async () => null });
    expect(i18n.language).toBe('cs-CZ');
    expect(i18n.t('nav.notificationSettings')).toBe('Notification settings');
  });

  it('switchLocale is a no-op for the active locale', async () => {
    const loadBundle = vi.fn(async () => null);
    const i18n = await createI18n({ locale: 'en_US', loadBundle });
    loadBundle.mockClear();
    await switchLocale(i18n, 'en_US');
    expect(loadBundle).not.toHaveBeenCalled();
  });
});

describe('real locale bundles through loadLocaleBundle', () => {
  it('serves the shipped bundles and keeps en-US chunk-free (loader returns null)', async () => {
    expect(await loadLocaleBundle('en-US', 'common')).toBeNull();
    const de = await loadLocaleBundle('de-DE', 'common');
    expect(de).not.toBeNull();
  });

  it('renders German after a live switch', async () => {
    const i18n = await createI18n({ locale: 'en_US', loadBundle: loadLocaleBundle });
    await switchLocale(i18n, 'de_DE');
    expect(i18n.t('nav.notificationSettings')).toBe('Benachrichtigungseinstellungen');
    expect(i18n.t('ui:action.cancel')).toBe('Abbrechen');
    expect(i18n.t('errors:CONNECTION_FAILED')).toBe('Adminium konnte die Datenbank nicht erreichen.');
  });

  /*
   * EVERY DEFERRED NAMESPACE, not just the eager three.
   *
   * The German test above reads `common`, `ui` and `errors`, which all ship in
   * the entry chunk: they resolve whether or not a lazy loader exists for them.
   * A deferred namespace only resolves if `lazy.ts` registers a loader AND the
   * switch joins it, and nothing asked that until `addOns` shipped without a
   * loader and rendered English in all seven locales while every gate stayed
   * green. Parity caught it eventually, by comparing MODULES; this asks the
   * question the user asks, which is whether the string comes out translated.
   *
   * Driven off DEFERRED_NAMESPACES rather than a list here, so a namespace
   * added later is covered the day it is added.
   */
  it.each(DEFERRED_NAMESPACES)('resolves the deferred %s namespace in German', async (ns) => {
    const bundle = JSON.parse(
      readFileSync(path.join(__dirname, '..', 'locales', 'de-DE', `${ns}.json`), 'utf8'),
    ) as Record<string, unknown>;
    const [key, expected] = firstPlainLeaf(bundle);

    const i18n = await createI18n({ locale: 'en_US', loadBundle: loadLocaleBundle });
    await switchLocale(i18n, 'de_DE');
    // Asked for explicitly: a deferred namespace is absent until something
    // requests it, and a switch does not fetch one nobody wanted (the cases at
    // the bottom of this file pin both halves). This is the screen opening.
    await i18n.loadNamespaces(ns);
    // Compared against the de-DE BUNDLE, not against "differs from English":
    // some values are legitimately identical across locales (a product name),
    // and that must not read as a failure.
    expect(i18n.t(`${ns}:${key}`)).toBe(expected);
  });

  it('applies Czech plural categories (one/few/many/other)', async () => {
    const i18n = await createI18n({ locale: 'cs_CZ', loadBundle: loadLocaleBundle });
    // 1 → one (genitive sg), 2 → few, 5 → other.
    expect(i18n.t('settings.defaults.adoption', { following: 1, total: 1 })).toContain('1 uživatele');
    expect(i18n.t('settings.defaults.adoption', { following: 2, total: 2 })).toContain('2 uživatelů');
    expect(i18n.t('settings.defaults.adoption', { following: 3, total: 5 })).toContain('5 uživatelů');
  });

  it('applies the six Arabic plural categories', async () => {
    const i18n = await createI18n({ locale: 'ar_EG', loadBundle: loadLocaleBundle });
    expect(i18n.t('settings.defaults.adoption', { following: 1, total: 1 })).toContain('مستخدم واحد');
    expect(i18n.t('settings.defaults.adoption', { following: 2, total: 2 })).toContain('مستخدمَين');
    expect(i18n.t('settings.defaults.adoption', { following: 3, total: 5 })).toContain('مستخدمين');
    expect(i18n.t('settings.defaults.adoption', { following: 10, total: 15 })).toContain('مستخدمًا');
  });

  // ICU must format under the locale's INTL tag, not
  // i18next's active language. Without the hook, a custom locale's plural
  // branches are dead code: ICU has no data for `tlh-KL`, resolves every
  // count to `other`, throws nothing and logs nothing.
  it('formats a custom locale under its borrowed Intl tag', async () => {
    const { resetRuntimeLocales, setRuntimeLocales } = await import('./locales.js');
    setRuntimeLocales([
      {
        id: 'tlh_KL',
        tag: 'tlh-KL',
        english: 'Klingon',
        native: 'tlhIngan Hol',
        dir: 'ltr',
        fontHint: 'latin',
        builtin: false,
        enabled: true,
        sortOrder: 1,
        // Polish: one / few / many / other.
        intlTag: 'pl-PL',
        pluralCategories: ['one', 'few', 'many', 'other'],
      },
    ]);
    try {
      const i18n = await createI18n({
        locale: 'tlh_KL',
        resources: {
          'tlh-KL': {
            common: { items: '{count, plural, one {ONE} few {FEW} many {MANY} other {OTHER}}' },
          },
        },
      });
      expect(i18n.t('items', { count: 1 })).toBe('ONE');
      // 3 is `few` in Polish and `other` in English — this is the assertion
      // that fails when ICU is handed the raw `tlh-KL`.
      expect(i18n.t('items', { count: 3 })).toBe('FEW');
      expect(i18n.t('items', { count: 25 })).toBe('MANY');
    } finally {
      resetRuntimeLocales();
    }
  });

  // The runtime-override layer merges DB rows into the
  // i18next resource store; i18next stores bundles by reference and its
  // `deepExtend` writes straight into the target object. If the store aliased
  // the compiled ES modules, that merge would rewrite `EN_US_RESOURCES` (a
  // process-wide singleton) for every instance — destroying the built-in text
  // that "reset to built-in" has to restore, and leaking one caller's copy
  // into the next. These two assert the store owns its own copy.
  it('does not let a store mutation reach a second instance', async () => {
    const first = await createI18n({ locale: 'en_US' });
    first.addResourceBundle('en-US', 'common', { nav: { notificationSettings: 'OVERRIDDEN' } }, true, true);
    expect(first.t('nav.notificationSettings')).toBe('OVERRIDDEN');

    const second = await createI18n({ locale: 'en_US' });
    expect(second.t('nav.notificationSettings')).toBe('Notification settings');
  });

  it('does not let a store mutation reach a lazily loaded bundle', async () => {
    const first = await createI18n({ locale: 'de_DE', loadBundle: loadLocaleBundle });
    first.addResourceBundle('de-DE', 'common', { nav: { notificationSettings: 'ÜBERSCHRIEBEN' } }, true, true);
    expect(first.t('nav.notificationSettings')).toBe('ÜBERSCHRIEBEN');

    const second = await createI18n({ locale: 'de_DE', loadBundle: loadLocaleBundle });
    expect(second.t('nav.notificationSettings')).toBe('Benachrichtigungseinstellungen');
  });

  it('keeps zh_CN and zh_TW independent at runtime', async () => {
    const cn = await createI18n({ locale: 'zh_CN', loadBundle: loadLocaleBundle });
    const tw = await createI18n({ locale: 'zh_TW', loadBundle: loadLocaleBundle });
    expect(cn.t('generated:app.title')).toBe('仪表盘');
    expect(tw.t('generated:app.title')).toBe('儀表板');
    expect(cn.t('ui:action.save')).toBe('保存');
    expect(tw.t('ui:action.save')).toBe('儲存');
  });
});

// The `studio` namespace is in neither the bundled en-US set nor the initial
// `ns` list (./resources/namespaces.ts). These assert the whole shape
// of that trade: what a caller gets before it asks, what asking gives it, and
// the one non-obvious consequence — that a namespace pulled in on demand has
// to survive a later locale switch, or the Studio would keep rendering the
// language the user just left.
describe('the deferred `studio` namespace', () => {
  it('is absent until asked for, and the caller sees its fallback meanwhile', async () => {
    const i18n = await createI18n({ locale: 'en_US', loadBundle: loadLocaleBundle });
    expect(i18n.hasResourceBundle('en-US', 'studio')).toBe(false);
    expect(i18n.t('studio:hub.title', { defaultValue: 'Data connections' })).toBe('Data connections');
  });

  it('resolves from the catalogue once loaded', async () => {
    const i18n = await createI18n({ locale: 'en_US', loadBundle: loadLocaleBundle });
    await i18n.loadNamespaces('studio');
    expect(i18n.hasResourceBundle('en-US', 'studio')).toBe(true);
    // Resolved from the bundle, not from the defaultValue — a deliberately
    // wrong fallback proves which one answered.
    expect(i18n.t('studio:hub.title', { defaultValue: 'WRONG' })).toBe('Data connections');
    expect(i18n.t('studio:pages.title', { defaultValue: 'WRONG' })).toBe('Pages');
  });

  it('loads the active locale AND the en-US fallback behind it', async () => {
    const i18n = await createI18n({ locale: 'de_DE', loadBundle: loadLocaleBundle });
    await i18n.loadNamespaces('studio');
    expect(i18n.hasResourceBundle('de-DE', 'studio')).toBe(true);
    expect(i18n.hasResourceBundle('en-US', 'studio')).toBe(true);
    expect(i18n.t('studio:hub.title')).toBe('Datenverbindungen');
  });

  it('follows a later locale switch, having joined `options.ns` on first load', async () => {
    const i18n = await createI18n({ locale: 'en_US', loadBundle: loadLocaleBundle });
    await i18n.loadNamespaces('studio');
    await switchLocale(i18n, 'fr_FR');
    // `switchLocale` preloads `options.ns` for the target language before
    // `changeLanguage` fires. If loading a namespace on demand did not add it
    // to that list, this would still read the English loaded a moment ago.
    expect(i18n.t('studio:hub.title')).toBe('Connexions de données');
  });

  it('is not fetched by a locale switch nobody asked for it in', async () => {
    const i18n = await createI18n({ locale: 'en_US', loadBundle: loadLocaleBundle });
    await switchLocale(i18n, 'de_DE');
    expect(i18n.hasResourceBundle('de-DE', 'studio')).toBe(false);
  });
});
