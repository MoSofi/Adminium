// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Runtime-translations routes, mounted under `/api/v1/i18n`.
 *
 *   GET    /i18n/manifest              — version stamp + the locale registry
 *   GET    /i18n/bundle/:locale/:ns    — this locale's OVERRIDES (not the bundle)
 *   GET    /i18n/keys                  — paged key browser for the editor
 *   PUT    /i18n/keys                  — upsert one override
 *   DELETE /i18n/keys                  — reset one key to the built-in
 *   POST   /i18n/keys/bulk             — batch upsert, item-wise rejection
 *   GET    /i18n/format-errors         — ICU failures observed at render time
 *   GET/POST/PATCH/DELETE /i18n/locales — the locale registry
 *
 *   GET    /i18n/progress              — how complete each language is
 *   /i18n/packages/*, /i18n/approve     — every package's words (`./packages.ts`)
 *   GET    /i18n/export/:locale        — one language's overrides, as a file
 *   POST   /i18n/import/:locale        — that file back, item-wise rejection
 *   POST   /i18n/copy/:locale          — another language's words into this one
 *
 * Reads need a session. The words (reading them for editing, every write,
 * import, export, copy) are guarded by `system:translations:manage`, a key of
 * their own so a translator is given the words and nothing else. Which
 * languages are offered stays `system:settings:manage`: every reader sees the
 * list, and removing a language moves people off it. Every write that adds
 * words is measured against the budgets in `./budget.ts`.
 *
 * NOTHING here is anonymous. `GET /bootstrap` is session-bound, so an
 * unauthenticated i18n route would be the first unauthenticated DB-backed
 * admin-authored-content route in the API — on public marketplace demo
 * instances that is an unbounded anonymous read.
 *
 * Key SEARCH runs in-process over the compiled en-US index; the database is
 * only ever asked for an `(namespace, key) IN (…)` slice. A portable
 * `LIKE '%q%'` scan over a table that grows with every override is the thing
 * this avoids.
 */
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  LOCALES,
  NAMESPACES,
  formatFailures,
  isBuiltinLocaleId,
  localeEntry,
  pluralCategoriesForLocale,
  setRuntimeLocales,
  tagFromLocaleId,
  type Namespace,
  type RuntimeLocaleEntry,
} from '@adminium/i18n';
import {
  isA11yCriticalKey,
  isFixedKey,
  keyGroup,
  sourceIndex,
  sourceMessage,
  validateMessage,
} from '@adminium/i18n/editing';
import {
  emailTemplatesRepo,
  localesRepo,
  readI18nVersion,
  readScopeVersion,
  sentenceForComparing,
  settingsRepo,
  parseTranslationScope,
  DEFAULT_TRANSLATION_SCOPE,
  EVERY_INSTALL,
  translationsRepo,
  userPrefsRepo,
  type LocaleRow,
  type MetaDb,
} from '@adminium/meta';

import { AppError, ForbiddenError, NotFoundError } from '../../errors.js';
import { TRANSLATION_PARTS, wordProblems } from '../../translations/folder.js';
import { packageTemplates } from './package-templates.js';
import { bcp47 } from '../../i18n/bcp47.js';
import { instanceLanguages } from '../../i18n/instance-languages.js';
import { storeLocaleOf, type TranslationPart, type TranslationsFolder } from '../../translations/folder.js';
import { lockOf, lockedSentence } from '../../translations/locks.js';
import { KIT_ENGLISH, KIT_LEGAL_SCOPE, kitWords, type Locale } from '@adminium/legal-kit';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { BUDGETED_NAMESPACES, INSTANCE_BUDGET_BYTES, bytesAfter, languageBudgetBytes, shippedWords, storedWords, type BudgetWrite } from './budget.js';
import { CORE_SCOPE, buildExport, parseImport } from './transfer.js';
import { packageIndex, packageRoutes, type SiteReader } from './packages.js';
import { fillRoutes } from './fill.js';
import { exportForAdminiumRoutes } from './export-for-adminium.js';
import { createFillService, type FillConnections } from '../../translations/fill/service.js';
import { registerTranslationFillHandler } from '../../jobs/translation-fill.js';
import type { JobRegistry } from '../../jobs/registry.js';
import type { Kysely } from 'kysely';
import type { SourceDatabase } from '../../connections/manager.js';
import type { OperatorAiMeter } from '../../llm/operator-ai.js';
import type { PackageReaders } from '../../translations/packages.js';
import {
  bundleParams,
  bundleQuery,
  packageTemplatesParams,
  packageTemplatesQuery,
  packageTemplatesReply,
  lockedQuery,
  lockedReply,
  lockedWriteBody,
  lockedWriteReply,
  bulkKeysBody,
  bulkKeysReply,
  copyWordsBody,
  copyWordsReply,
  progressReply,
  createLocaleBody,
  deleteKeyQuery,
  deleteLocaleQuery,
  deleteLocaleReply,
  formatFailuresReply,
  exportQuery,
  importQuery,
  translationExportReply,
  translationImportBody,
  translationImportReply,
  i18nBundleReply,
  i18nManifestReply,
  keysQuery,
  keysReply,
  localeMutationReply,
  localeParams,
  patchLocaleBody,
  upsertKeyBody,
  writeKeyReply,
  type KeyRowView,
  type LocaleManifestEntry,
} from './schema.js';
import { tagRoutes } from '../../security/route-audience.js';

/** Realtime event type carried on the `config-changed` channel. */
export const I18N_CHANGED = 'i18n.changed';

export interface I18nRoutesDeps {
  meta: MetaDb;
  /** The engine's version, stamped on an exported file. */
  version?: string;
  /**
   * Asked after a write that touches the `email` namespace: the built-in
   * e-mails are drawn from those words, and seeded at start only otherwise.
   * The caller debounces it (`email/builtins.ts`).
   */
  emailWordsChanged?: () => void;
  /** The two budgets, when not the measured ones: for tests that need to reach them. */
  budgets?: { languageBytes?: number; instanceBytes?: number };
  /** An installed package's own `translations/` folder (`app:<key>`, `addon:<key>`): where its locked keys are named. */
  packageFolder?: (scope: string) => Promise<TranslationsFolder | null>;
  /** Installed packages' files by their pinned copies: what Translations reads a package's words from. */
  packageFiles?: PackageReaders;
  /** Whether an installed app is a site: its words live in the site, and Translations only lists it. */
  siteOf?: SiteReader;
  /** An install's own database: Export for Adminium reads the business identity its settings hold. */
  dataFor?: (connectionId: string) => Promise<Kysely<SourceDatabase>>;
  /** Fill with AI: the AI connections, the operator's allowance, and the queue its runs' batches go on. Absent, no fill routes. */
  fill?: {
    connections: FillConnections;
    operatorAi: Pick<OperatorAiMeter, 'left'>;
    registry: JobRegistry;
  };
}

/** Compiled translations per (tag, ns), loaded once and cached per process. */
const compiledCache = new Map<string, ReadonlyMap<string, string>>();

async function compiledBundle(tag: string, ns: Namespace): Promise<ReadonlyMap<string, string>> {
  const cacheKey = `${tag}/${ns}`;
  const hit = compiledCache.get(cacheKey);
  if (hit !== undefined) return hit;
  const flat = await shippedWords(tag, ns);
  compiledCache.set(cacheKey, flat);
  return flat;
}

/** Merge the compiled registry with DB rows into the manifest shape. */
function toManifest(rows: readonly LocaleRow[], counts: ReadonlyMap<string, number>): LocaleManifestEntry[] {
  const byLocale = new Map(rows.map((r) => [r.locale, r]));
  const out: LocaleManifestEntry[] = [];

  for (const compiled of LOCALES) {
    const row = byLocale.get(compiled.id);
    out.push({
      locale: compiled.id,
      tag: compiled.tag,
      english: compiled.english,
      native: compiled.native,
      dir: compiled.dir,
      fontHint: compiled.fontHint,
      intlTag: compiled.tag,
      pluralCategories: [...new Intl.PluralRules(compiled.tag).resolvedOptions().pluralCategories],
      builtin: true,
      // A built-in row may only carry these two — everything else above comes
      // from the compiled registry (field lock).
      enabled: row?.enabled ?? true,
      sortOrder: row?.sortOrder ?? 0,
      overrideCount: counts.get(compiled.id) ?? 0,
    });
  }

  for (const row of rows) {
    if (row.isBuiltin || isBuiltinLocaleId(row.locale)) continue;
    out.push({
      locale: row.locale,
      tag: tagFromLocaleId(row.locale),
      english: row.english ?? row.locale,
      native: row.native ?? row.locale,
      dir: row.dir ?? 'ltr',
      fontHint: row.fontHint ?? 'latin',
      intlTag: row.intlTag ?? tagFromLocaleId(row.locale),
      pluralCategories: row.pluralCategories ?? ['other'],
      builtin: false,
      enabled: row.enabled,
      sortOrder: row.sortOrder,
      overrideCount: counts.get(row.locale) ?? 0,
    });
  }

  return out.sort((a, b) => a.sortOrder - b.sortOrder || a.locale.localeCompare(b.locale));
}

/** Manifest entries → the shape `@adminium/i18n`'s runtime registry wants. */
function toRuntimeEntries(entries: readonly LocaleManifestEntry[]): RuntimeLocaleEntry[] {
  return entries.map((e) => ({
    id: e.locale,
    tag: e.tag,
    english: e.english,
    native: e.native,
    dir: e.dir,
    fontHint: e.fontHint,
    builtin: e.builtin,
    enabled: e.enabled,
    sortOrder: e.sortOrder,
    intlTag: e.intlTag,
    pluralCategories: e.pluralCategories,
  }));
}

export function i18nRoutes(deps: I18nRoutesDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const locales = localesRepo(meta);
  const translations = translationsRepo(meta);
  const settings = settingsRepo(meta);
  const prefs = userPrefsRepo(meta);
  const emailTemplates = emailTemplatesRepo(meta);

  async function manifest(): Promise<{ version: number; locales: LocaleManifestEntry[] }> {
    const [version, rows, counts] = await Promise.all([
      readI18nVersion(meta.db),
      locales.list(),
      translations.countsByLocale(),
    ]);
    const entries = toManifest(rows, counts);
    // Keep THIS process's registry current too: the server resolves label
    // locales, email locales and pref directions through the same helpers.
    setRuntimeLocales(toRuntimeEntries(entries));
    return { version, locales: entries };
  }

  /** The words: reading them for editing, editing, importing and exporting. A translator's key, not the settings'. */
  async function requireManage(request: { can: (p: string) => Promise<boolean> }): Promise<void> {
    if (!(await request.can(PERMISSIONS.translationsManage))) {
      throw new ForbiddenError('You do not have permission to edit translations.', 'FORBIDDEN', {
        permission: PERMISSIONS.translationsManage,
      });
    }
  }

  /**
   * Which languages the instance offers: adding, switching on or off, reordering and removing one. Every reader of
   * every page sees the list, and removing a language moves people off it, so it stays a settings change.
   */
  async function requireLanguages(request: { can: (p: string) => Promise<boolean> }): Promise<void> {
    if (!(await request.can(PERMISSIONS.settingsManage))) {
      throw new ForbiddenError('You do not have permission to change the languages.', 'FORBIDDEN', {
        permission: PERMISSIONS.settingsManage,
      });
    }
  }

  /** Shared write validation. Returns an error message or null. */
  async function rejectReason(input: {
    locale: string;
    namespace: Namespace;
    key: string;
    value: string;
  }): Promise<string | null> {
    const source = sourceMessage(input.namespace, input.key);
    if (source === null) return `Unknown key ${input.namespace}:${input.key}.`;
    if (isFixedKey(input.namespace, input.key)) return 'These words are fixed: the server sends them as they ship, so they cannot be changed here.';

    if (input.value === '' && isA11yCriticalKey(input.namespace, input.key)) {
      // No CI gate in this repo can observe a blanked accessible name — the
      // axe ratchet only sees @adminium/ui stories, never a t() key, let alone
      // a database row.
      return 'This string is an accessible name and cannot be left blank. Translate it instead.';
    }

    const result = validateMessage({
      candidate: input.value,
      source,
      locale: input.locale,
      allowEmpty: true,
    });
    return result.ok ? null : result.errors.map((e) => e.message).join(' ');
  }

  /**
   * Refuses a write that would take a language past its budget, or the
   * instance past its own. Measured by what the store will hold afterwards.
   */
  async function assertBudget(locale: string, writes: readonly BudgetWrite[]): Promise<void> {
    if (writes.length === 0) return;
    const [rows, current, total, limit] = await Promise.all([
      translations.listLocale(locale),
      translations.byteSize(locale, BUDGETED_NAMESPACES),
      translations.totalByteSize(),
      deps.budgets?.languageBytes ?? languageBudgetBytes(),
    ]);
    const instanceLimit = deps.budgets?.instanceBytes ?? INSTANCE_BUDGET_BYTES;
    const existing = storedWords(rows);
    if (bytesAfter(current, existing, writes, BUDGETED_NAMESPACES) > limit) {
      throw new AppError(
        422,
        'ERR_I18N_BUDGET_EXCEEDED',
        `This language's words would exceed its ${Math.round(limit / 1024)} KiB budget (one and a half times the largest language Adminium ships).`,
      );
    }
    if (bytesAfter(total, existing, writes) > instanceLimit) {
      throw new AppError(
        422,
        'ERR_I18N_INSTANCE_BUDGET_EXCEEDED',
        `The words stored on this server would exceed ${Math.round(instanceLimit / (1024 * 1024))} MiB. Remove a language you no longer use first.`,
      );
    }
  }

  /** The version of a package installed here, or '' when it is not (its words are kept a while after it goes). */
  async function installedVersion(kind: string, key: string): Promise<string> {
    if (kind !== 'app' && kind !== 'addon') return '';
    // key-wide: the label of the words every install shares; mid-update, the newest copy's version.
    const row = await meta.db
      .selectFrom('adminium_manifests')
      .select(['version'])
      .where('manifestKey', '=', key)
      .where('kind', '=', kind === 'app' ? 'app' : 'add-on')
      .orderBy('updatedAt', 'desc')
      .executeTakeFirst();
    return row?.version ?? '';
  }

  /** Writes in chunks of 100, each one transaction: the shape every batch write here takes. */
  async function writeChunked(
    locale: string,
    items: readonly { namespace: Namespace | string; key: string; value: string; sourceText?: string | null }[],
    by: { updatedBy: string | null; at: number; origin: 'person' | 'import' },
  ): Promise<number> {
    let written = 0;
    for (let i = 0; i < items.length; i += 100) {
      const chunk = items.slice(i, i + 100);
      await translations.upsertMany(
        chunk.map((item) => ({ locale, namespace: item.namespace, key: item.key, value: item.value, sourceText: item.sourceText ?? sourceMessage(item.namespace, item.key), origin: by.origin })),
        { updatedBy: by.updatedBy, at: by.at },
      );
      written += chunk.length;
    }
    return written;
  }

  /** After a write: tell the built-in e-mails when their words moved. */
  function afterWrite(namespaces: Iterable<string>): void {
    for (const namespace of namespaces) {
      if (namespace === 'email') {
        deps.emailWordsChanged?.();
        return;
      }
    }
  }

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    async function announce(at: number): Promise<number> {
      const version = await readI18nVersion(meta.db);
      app.realtime.publish('config-changed', I18N_CHANGED, { version }, at);
      return version;
    }

    async function announceScope(scope: string, at: number): Promise<number> {
      const [version, scopeVersion] = await Promise.all([readI18nVersion(meta.db), readScopeVersion(meta.db, scope)]);
      app.realtime.publish('config-changed', I18N_CHANGED, { version, scope, scopeVersion }, at);
      return scopeVersion;
    }

    // Every package's words: Studio › Translations (`./packages.ts`). The fill reads them through the same index.
    const index = packageIndex({ meta, packageFiles: deps.packageFiles, siteOf: deps.siteOf, budgets: deps.budgets });
    await packageRoutes({ meta, index, requireManage, announce: announceScope })(app);
    // Export for Adminium (`./export-for-adminium.ts`): a package's changed words in a language, as a file.
    await exportForAdminiumRoutes({ meta, index, requireManage, version: deps.version ?? '0.0.0', dataFor: deps.dataFor })(app);

    // Fill with AI (`./fill.ts`): its runs' batches are jobs, and a run left without one is queued again at start.
    if (deps.fill !== undefined) {
      const fill = createFillService({
        meta,
        index,
        connections: deps.fill.connections,
        operatorAi: deps.fill.operatorAi,
        hub: app.realtime,
        announce: announceScope,
        emailWordsChanged: () => deps.emailWordsChanged?.(),
      });
      registerTranslationFillHandler(deps.fill.registry, fill);
      app.addHook('onReady', async () => {
        await fill.sweep().catch((error: unknown) => app.log.warn({ err: error }, 'the fill runs left without a batch could not be queued again'));
      });
      await fillRoutes({ meta, fill, requireManage })(app);
    }

    // --- manifest + bundle (session) -----------------------------------------

    app.get('/i18n/manifest', { schema: { response: { 200: i18nManifestReply } } }, async () =>
      manifest(),
    );

    app.get(
      '/i18n/bundle/:locale/:namespace',
      {
        schema: {
          params: bundleParams,
          querystring: bundleQuery,
          response: { 200: i18nBundleReply },
        },
      },
      async (request) => {
        const { locale, namespace } = request.params;
        const { scope, install } = request.query;
        if (scope === undefined || scope === DEFAULT_TRANSLATION_SCOPE) {
          if (!(NAMESPACES as readonly string[]).includes(namespace)) throw new AppError(422, 'ERR_I18N_SCOPE', `"${namespace}" is a part of a package's words: name the package with ?scope=.`);
          const [rows, version] = await Promise.all([translations.listBundle(locale, namespace), readI18nVersion(meta.db)]);
          const overrides: Record<string, string> = {};
          for (const row of rows) overrides[row.key] = row.value;
          return { locale, namespace, version, overrides };
        }
        // A package's words: one of its parts, the edit for every install under the install's own.
        const parsed = parseTranslationScope(scope);
        if (parsed === null || parsed.kind === 'core') throw new AppError(422, 'ERR_I18N_SCOPE', `"${scope}" names no package's words.`);
        if (!(TRANSLATION_PARTS as readonly string[]).includes(namespace)) throw new AppError(422, 'ERR_I18N_SCOPE', `A package's words are kept in ${TRANSLATION_PARTS.join(', ')}.`);
        const overrides: Record<string, string> = {};
        const installs = install === undefined || install === EVERY_INSTALL ? [EVERY_INSTALL] : [EVERY_INSTALL, install];
        for (const one of installs) for (const row of await translations.listBundle(locale, namespace, { scope, install: one })) overrides[row.key] = row.value;
        return { locale, namespace, version: await readScopeVersion(meta.db, scope), overrides };
      },
    );

    /*
     * An app's e-mails and texts, listed under it, each with whether it was
     * changed and the route it is changed through: they are kept as e-mails
     * and texts, not as words (`package-templates.ts`).
     */
    app.get(
      '/i18n/packages/:scope/templates',
      { schema: { params: packageTemplatesParams, querystring: packageTemplatesQuery, response: { 200: packageTemplatesReply } } },
      async (request) => {
        await requireManage(request);
        const parsed = parseTranslationScope(request.params.scope);
        if (parsed === null || parsed.kind !== 'app') throw new AppError(422, 'ERR_I18N_SCOPE', `"${request.params.scope}" names no app: only an app ships e-mails and texts.`);
        const templates = await packageTemplates(meta, parsed.key, request.query.install ?? EVERY_INSTALL);
        if (templates === null) throw new NotFoundError(`"${request.query.install ?? ''}" is no install of ${parsed.key}.`);
        return { templates };
      },
    );

    /*
     * LOCKED WORDS IN A NEW LANGUAGE. The legal kit's words (`kit:legal`) and a
     * package's locked keys are locked where they ship; in a language that
     * does not ship one, a person writes it once and types that they answer
     * for it (`translations/locks.ts`). Every install reads the same word.
     */
    async function lockedTarget(scope: string, locale: string): Promise<{ tag: string; name: string; folder: TranslationsFolder | null; keys: { key: string; english: string }[] }> {
      const tag = bcp47(locale);
      const language = (await instanceLanguages(meta)).languages.find((one) => one.tag === tag);
      if (language === undefined) throw new AppError(422, 'ERR_I18N_LANGUAGE', `${tag} is not a language this server offers.`);
      if (scope === KIT_LEGAL_SCOPE) return { tag, name: language.name, folder: null, keys: Object.entries(KIT_ENGLISH).map(([key, english]) => ({ key, english })) };
      const parsed = parseTranslationScope(scope);
      if (parsed === null || (parsed.kind !== 'app' && parsed.kind !== 'addon')) throw new AppError(422, 'ERR_I18N_SCOPE', `"${scope}" names no package with locked words: the legal kit's are under ${KIT_LEGAL_SCOPE}.`);
      const folder = (await deps.packageFolder?.(scope)) ?? null;
      if (folder === null) throw new NotFoundError(`${scope} is not installed, or has no words of its own here.`);
      return { tag, name: language.name, folder, keys: folder.index.locked.map((key) => ({ key, english: '' })) };
    }

    /** A locked word as it ships in the language asked for. */
    function shippedWord(key: string, part: string, target: { tag: string; folder: TranslationsFolder | null }): string | null {
      if (target.folder === null) return kitWords(target.tag as Locale)[key] ?? null;
      return target.folder.words.get(part as TranslationPart)?.get(target.tag)?.get(key) ?? null;
    }

    /** One shipped language's word beside the English, other than the one asked for: the kit's German, or the package's first. */
    function checkedWord(key: string, part: string, target: { tag: string; folder: TranslationsFolder | null }): { tag: string; value: string } | null {
      if (target.folder === null) {
        const tag = target.tag === 'de-DE' ? 'fr-FR' : 'de-DE';
        return { tag, value: kitWords(tag)[key] ?? '' };
      }
      const files = target.folder.words.get(part as TranslationPart);
      for (const tag of target.folder.index.languages) {
        if (tag === target.folder.index.english || tag === target.tag) continue;
        const value = files?.get(tag)?.get(key);
        if (value !== undefined) return { tag, value };
      }
      return null;
    }

    app.get('/i18n/locked', { schema: { querystring: lockedQuery, response: { 200: lockedReply } } }, async (request) => {
      await requireManage(request);
      const { scope, locale } = request.query;
      const target = await lockedTarget(scope, locale);
      const written = new Map<string, string>();
      for (const part of new Set(target.keys.map(({ key }) => lockOf(scope, '', key, target.tag, target.folder)?.part).filter((part): part is string => part !== undefined))) {
        for (const row of await translations.listBundle(storeLocaleOf(target.tag), part, { scope, install: EVERY_INSTALL })) written.set(row.key, row.value);
      }
      const names = new Map((await instanceLanguages(meta)).languages.map((one) => [one.tag, one.name]));
      const words = target.keys.flatMap(({ key }) => {
        const lock = lockOf(scope, '', key, target.tag, target.folder);
        if (lock === null) return [];
        const beside = checkedWord(key, lock.part, target);
        const value = lock.shipped ? shippedWord(key, lock.part, target) : (written.get(key) ?? null);
        return [{ key, part: lock.part, english: lock.english, shipped: lock.shipped, value, checked: beside === null ? null : { ...beside, name: names.get(beside.tag) ?? beside.tag } }];
      });
      return {
        language: { tag: target.tag, name: target.name },
        sentence: words.some((word) => !word.shipped) ? lockedSentence(scope === KIT_LEGAL_SCOPE ? 'legal' : 'package', target.name) : null,
        words,
      };
    });

    app.put('/i18n/locked', { schema: { body: lockedWriteBody, response: { 200: lockedWriteReply } } }, async (request) => {
      await requireManage(request);
      const { scope, locale, key, value, sentence } = request.body;
      const target = await lockedTarget(scope, locale);
      const lock = lockOf(scope, '', key, target.tag, target.folder);
      if (lock === null) throw new AppError(422, 'ERR_I18N_NOT_LOCKED', `"${key}" is no locked word of ${scope}: change it where its other words are changed.`);
      if (lock.shipped) throw new AppError(422, 'ERR_I18N_LOCKED', `"${key}" is locked in ${target.name}: it ships in that language, and nobody may change it.`);
      const expected = lockedSentence(lock.kind === 'legal' ? 'legal' : 'package', target.name);
      if (sentenceForComparing(sentence) !== sentenceForComparing(expected)) throw new AppError(422, 'ERR_I18N_SENTENCE', `Type "${expected}" to write it.`);
      const checked = wordProblems(value, lock.english, target.tag, 'plain');
      if (checked.errors.length > 0) throw new AppError(422, 'ERR_I18N_INVALID_MESSAGE', checked.errors.join(' '));
      const at = Date.now();
      await translations.upsert({ scope, install: EVERY_INSTALL, locale: storeLocaleOf(target.tag), namespace: lock.part, key, value, sourceText: lock.english, origin: 'person' }, { updatedBy: request.user?.id ?? null, at });
      // The sentence is part of the record: who answered for which word, in which language, and when.
      await app.rbac.audit(request, {
        category: 'settings',
        action: 'i18n.locked.write',
        changes: { after: { scope, locale: storeLocaleOf(target.tag), key, sentence: expected } },
      });
      return { ok: true as const, version: await readScopeVersion(meta.db, scope) };
    });

    app.get('/i18n/format-errors', { schema: { response: { 200: formatFailuresReply } } }, async (request) => {
      await requireManage(request);
      return { items: [...formatFailures()] };
    });

    // --- key browser ----------------------------------------------------------

    app.get('/i18n/keys', { schema: { querystring: keysQuery, response: { 200: keysReply } } }, async (request) => {
      await requireManage(request);
      const { locale, namespace, group, q, state, offset, limit } = request.query;

      const index = sourceIndex();
      const namespaces = namespace === undefined ? NAMESPACES : [namespace];
      const needle = q?.trim().toLowerCase() ?? '';

      // 1. Candidate keys from the COMPILED index — in process, no DB scan.
      const candidates: { namespace: Namespace; key: string; source: string }[] = [];
      const groupCounts = new Map<string, number>();
      for (const ns of namespaces) {
        const bundle = index.get(ns);
        if (bundle === undefined) continue;
        for (const [key, source] of bundle) {
          // Words the server reads from the catalogue alone: an override of them would change nothing.
          if (isFixedKey(ns, key)) continue;
          const g = keyGroup(key);
          groupCounts.set(g, (groupCounts.get(g) ?? 0) + 1);
          if (group !== undefined && g !== group) continue;
          if (
            needle !== '' &&
            !key.toLowerCase().includes(needle) &&
            !source.toLowerCase().includes(needle)
          ) {
            continue;
          }
          candidates.push({ namespace: ns, key, source });
        }
      }
      candidates.sort((a, b) => a.namespace.localeCompare(b.namespace) || a.key.localeCompare(b.key));

      // 2. Override rows for exactly those keys.
      const byNs = new Map<Namespace, string[]>();
      for (const c of candidates) {
        const list = byNs.get(c.namespace) ?? [];
        list.push(c.key);
        byNs.set(c.namespace, list);
      }
      const overrides = new Map<string, { value: string; sourceText: string | null; updatedAt: number }>();
      for (const [ns, keys] of byNs) {
        // Chunked so a namespace-wide selection cannot build a 1,500-term IN.
        for (let i = 0; i < keys.length; i += 500) {
          const rows = await translations.listKeys(locale, ns, keys.slice(i, i + 500));
          for (const row of rows) {
            overrides.set(`${ns}:${row.key}`, {
              value: row.value,
              sourceText: row.sourceText,
              updatedAt: row.updatedAt,
            });
          }
        }
      }

      // 3. Compiled translations, for the "built-in" column.
      const tag = tagFromLocaleId(locale);
      const compiled = new Map<Namespace, ReadonlyMap<string, string>>();
      for (const ns of namespaces) compiled.set(ns, await compiledBundle(tag, ns));

      const rows: KeyRowView[] = candidates.map((c) => {
        const override = overrides.get(`${c.namespace}:${c.key}`);
        return {
          namespace: c.namespace,
          key: c.key,
          source: c.source,
          builtin: compiled.get(c.namespace)?.get(c.key) ?? null,
          override: override?.value ?? null,
          stale: override !== undefined && override.sourceText !== null && override.sourceText !== c.source,
          a11yCritical: isA11yCriticalKey(c.namespace, c.key),
          updatedAt: override?.updatedAt ?? null,
        };
      });

      const filtered = rows.filter((row) => {
        if (state === 'overridden') return row.override !== null;
        if (state === 'stale') return row.stale;
        if (state === 'untranslated') return row.override === null && row.builtin === null;
        return true;
      });

      return {
        items: filtered.slice(offset, offset + limit),
        total: filtered.length,
        groups: [...groupCounts.entries()]
          .map(([g, count]) => ({ group: g, count }))
          .sort((a, b) => a.group.localeCompare(b.group)),
        version: await readI18nVersion(meta.db),
      };
    });

    // --- writes ---------------------------------------------------------------

    app.put('/i18n/keys', { schema: { body: upsertKeyBody, response: { 200: writeKeyReply } } }, async (request) => {
      await requireManage(request);
      const { locale, namespace, key, value } = request.body;
      const reason = await rejectReason({ locale, namespace, key, value });
      if (reason !== null) throw new AppError(422, 'ERR_I18N_INVALID_MESSAGE', reason);
      await assertBudget(locale, [{ namespace, key, value }]);

      const at = Date.now();
      const source = sourceMessage(namespace, key);
      const row = await translations.upsert(
        { locale, namespace, key, value, sourceText: source },
        { updatedBy: request.user?.id ?? null, at },
      );
      await app.rbac.audit(request, {
        category: 'settings',
        action: 'i18n.key.update',
        changes: { after: { locale, namespace, key } },
      });
      afterWrite([namespace]);
      const version = await announce(at);
      return {
        ok: true as const,
        version,
        row: {
          namespace,
          key,
          source: source ?? '',
          builtin: (await compiledBundle(tagFromLocaleId(locale), namespace)).get(key) ?? null,
          override: row.value,
          stale: false,
          a11yCritical: isA11yCriticalKey(namespace, key),
          updatedAt: row.updatedAt,
        },
      };
    });

    app.delete(
      '/i18n/keys',
      { schema: { querystring: deleteKeyQuery, response: { 200: writeKeyReply } } },
      async (request) => {
        await requireManage(request);
        const { locale, namespace, key } = request.query;
        const at = Date.now();
        // A hard DELETE — this is "reset to built-in", which is a different
        // operation from writing '' ("render nothing").
        const removed = await translations.remove({ locale, namespace, key }, { at });
        if (!removed) throw new NotFoundError('No override for that key.');
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'i18n.key.reset',
          changes: { before: { locale, namespace, key } },
        });
        afterWrite([namespace]);
        return { ok: true as const, version: await announce(at), row: null };
      },
    );

    app.post(
      '/i18n/keys/bulk',
      { schema: { body: bulkKeysBody, response: { 200: bulkKeysReply } } },
      async (request) => {
        await requireManage(request);
        const at = Date.now();
        const accepted: typeof request.body.items = [];
        const rejected: { namespace: string; key: string; reason: string }[] = [];

        for (const item of request.body.items) {
          const reason = await rejectReason(item);
          if (reason === null) accepted.push(item);
          else rejected.push({ namespace: item.namespace, key: item.key, reason });
        }

        // Each language measured on its own, before anything is written: a batch is refused whole.
        const byLocale = new Map<string, typeof accepted>();
        for (const item of accepted) byLocale.set(item.locale, [...(byLocale.get(item.locale) ?? []), item]);
        for (const [locale, items] of byLocale) await assertBudget(locale, items);

        let written = 0;
        for (const [locale, items] of byLocale) written += await writeChunked(locale, items, { updatedBy: request.user?.id ?? null, at, origin: 'person' });
        afterWrite(accepted.map((item) => item.namespace));

        if (written > 0) {
          await app.rbac.audit(request, {
            category: 'settings',
            action: 'i18n.keys.bulk',
            changes: { after: { written, rejected: rejected.length } },
          });
        }
        return { ok: true as const, version: await announce(at), written, rejected };
      },
    );

    // --- transfer ---------------------------------------------------

    app.get(
      '/i18n/export/:locale',
      { schema: { params: localeParams, querystring: exportQuery, response: { 200: translationExportReply } } },
      async (request) => {
        await requireManage(request);
        const scope = request.query.scope ?? CORE_SCOPE;
        const install = request.query.install ?? '';
        if (scope === CORE_SCOPE) {
          const rows = await translations.listLocale(request.params.locale);
          return buildExport(request.params.locale, rows, { scope: CORE_SCOPE, package: { kind: 'core', key: 'adminium', version: deps.version ?? '' } });
        }
        // A package's words, for its author to pull into its translations/ folder.
        const parsed = parseTranslationScope(scope);
        if (parsed === null || parsed.kind === 'core') throw new AppError(422, 'ERR_I18N_SCOPE', `"${scope}" names no package's words.`);
        const rows = await translations.listLocale(request.params.locale, { scope, install });
        return buildExport(request.params.locale, rows, { scope, package: { kind: parsed.kind === 'addon' ? 'add-on' : parsed.kind, key: parsed.key, version: await installedVersion(parsed.kind, parsed.key) } });
      },
    );

    app.post(
      '/i18n/import/:locale',
      {
        schema: {
          params: localeParams,
          querystring: importQuery,
          body: translationImportBody,
          response: { 200: translationImportReply },
        },
      },
      async (request) => {
        await requireManage(request);
        const { locale } = request.params;
        const parsed = parseImport(request.body, {
          namespaces: NAMESPACES,
          scope: CORE_SCOPE,
          includeSensitive: request.query.includeSensitive === true,
        });

        // Message-level validation on top of the envelope check, so an import
        // can never write something the editor would have refused.
        const accepted: { namespace: Namespace; key: string; value: string }[] = [];
        const rejected = [...parsed.rejected];
        for (const item of parsed.items) {
          const reason = await rejectReason({ locale, ...item });
          if (reason === null) accepted.push(item);
          else rejected.push({ namespace: item.namespace, key: item.key, reason });
        }

        await assertBudget(locale, accepted);
        const at = Date.now();
        const written = await writeChunked(locale, accepted, { updatedBy: request.user?.id ?? null, at, origin: 'import' });
        afterWrite(accepted.map((item) => item.namespace));

        if (written > 0) {
          await app.rbac.audit(request, {
            category: 'settings',
            action: 'i18n.import',
            changes: { after: { locale, written, rejected: rejected.length } },
          });
        }
        return {
          ok: true as const,
          version: await announce(at),
          written,
          rejected,
          sensitiveCount: parsed.sensitiveCount,
        };
      },
    );

    // --- copy from another language -------------------------------------------

    app.post(
      '/i18n/copy/:locale',
      { schema: { params: localeParams, body: copyWordsBody, response: { 200: copyWordsReply } } },
      async (request) => {
        await requireManage(request);
        const { locale } = request.params;
        const { from, overwrite } = request.body;
        if (from === locale) throw new AppError(422, 'ERR_I18N_COPY_SAME', 'A language cannot be copied into itself.');
        const known = new Set((await manifest()).locales.map((entry) => entry.locale));
        if (!known.has(from)) throw new NotFoundError(`No language ${from} on this server.`);
        if (!known.has(locale)) throw new NotFoundError(`No language ${locale} on this server.`);

        const [fromRows, toRows] = await Promise.all([translations.listLocale(from), translations.listLocale(locale)]);
        const fromEdits = storedWords(fromRows);
        const toEdits = storedWords(toRows);
        const fromTag = tagFromLocaleId(from);
        const toTag = tagFromLocaleId(locale);

        const candidates: { namespace: Namespace; key: string; value: string }[] = [];
        let skipped = 0;
        for (const [namespace, bundle] of sourceIndex()) {
          const [fromShipped, toShipped] = await Promise.all([compiledBundle(fromTag, namespace), compiledBundle(toTag, namespace)]);
          for (const key of bundle.keys()) {
            if (isFixedKey(namespace, key)) continue;
            const id = `${namespace}:${key}`;
            // The other language's own words: its edit, else what it ships. English it falls back to is not its words.
            const value = fromEdits.get(id) ?? fromShipped.get(key);
            if (value === undefined) continue;
            const mine = toEdits.get(id);
            if ((mine !== undefined && !overwrite) || (mine ?? toShipped.get(key)) === value) {
              skipped += 1;
              continue;
            }
            candidates.push({ namespace, key, value });
          }
        }

        // The checks an edit gets: plural forms are this language's, not the other's.
        const accepted: typeof candidates = [];
        const rejected: { namespace: string; key: string; reason: string }[] = [];
        for (const item of candidates) {
          const reason = await rejectReason({ locale, ...item });
          if (reason === null) accepted.push(item);
          else rejected.push({ namespace: item.namespace, key: item.key, reason });
        }
        await assertBudget(locale, accepted);
        const at = Date.now();
        const written = await writeChunked(locale, accepted, { updatedBy: request.user?.id ?? null, at, origin: 'import' });
        if (written > 0) {
          await app.rbac.audit(request, {
            category: 'settings',
            action: 'i18n.copy',
            changes: { after: { locale, from, written, rejected: rejected.length } },
          });
          afterWrite(accepted.map((item) => item.namespace));
        }
        return { ok: true as const, version: written > 0 ? await announce(at) : await readI18nVersion(meta.db), written, skipped, rejected };
      },
    );

    // --- progress -------------------------------------------------------------

    app.get('/i18n/progress', { schema: { response: { 200: progressReply } } }, async (request) => {
      await requireManage(request);
      const { locales: entries } = await manifest();
      const index = sourceIndex();
      let total = 0;
      for (const [namespace, bundle] of index) for (const key of bundle.keys()) if (!isFixedKey(namespace, key)) total += 1;

      const languages = [];
      for (const entry of entries) {
        const edits = await translations.listLocale(entry.locale);
        const edited = new Map(edits.map((row) => [`${row.namespace}:${row.key}`, row]));
        let translated = 0;
        let englishChanged = 0;
        for (const [namespace, bundle] of index) {
          const shipped = await compiledBundle(entry.tag, namespace);
          for (const [key, english] of bundle) {
            if (isFixedKey(namespace, key)) continue;
            const edit = edited.get(`${namespace}:${key}`);
            if (edit !== undefined || shipped.has(key)) translated += 1;
            if (edit !== undefined && edit.sourceText !== null && edit.sourceText !== english) englishChanged += 1;
          }
        }
        languages.push({ locale: entry.locale, translated, edited: edits.length, englishChanged });
      }
      return { total, languages };
    });

    // --- locale registry ------------------------------------------------------

    app.get('/i18n/locales', { schema: { response: { 200: i18nManifestReply } } }, async (request) => {
      // Read by the translations editor and by the languages settings alike.
      if (!(await request.can(PERMISSIONS.settingsManage))) await requireManage(request);
      return manifest();
    });

    app.post(
      '/i18n/locales',
      { schema: { body: createLocaleBody, response: { 200: localeMutationReply } } },
      async (request) => {
        await requireLanguages(request);
        const body = request.body;
        if (isBuiltinLocaleId(body.locale)) {
          throw new AppError(
            422,
            'ERR_I18N_BUILTIN_FIELD_LOCKED',
            `${body.locale} ships with Adminium — use PATCH to enable, disable or reorder it.`,
          );
        }
        if ((await locales.get(body.locale)) !== null) {
          throw new AppError(409, 'ERR_I18N_LOCALE_EXISTS', `${body.locale} already exists.`);
        }
        // The borrow tag must be real: it is the tag ICU formats plurals,
        // numbers and dates with.
        let pluralCategories: string[];
        try {
          Intl.getCanonicalLocales(body.intlTag);
          pluralCategories = [...new Intl.PluralRules(body.intlTag).resolvedOptions().pluralCategories];
        } catch {
          throw new AppError(
            422,
            'ERR_I18N_BAD_INTL_TAG',
            `"${body.intlTag}" is not a language tag this system has formatting rules for.`,
          );
        }

        // Measured before the language exists, so a refused copy leaves nothing half made.
        const seed = body.copyFrom === undefined ? [] : await translations.listLocale(body.copyFrom);
        await assertBudget(body.locale, seed);

        const at = Date.now();
        await locales.upsertCustom(
          body.locale,
          {
            english: body.english,
            native: body.native,
            dir: body.dir,
            fontHint: body.fontHint,
            intlTag: body.intlTag,
            // FROZEN at create time so client-side and server-side validation
            // cannot disagree for a tag one of them lacks data for.
            pluralCategories,
            enabled: body.enabled,
            sortOrder: body.sortOrder,
          },
          { updatedBy: request.user?.id ?? null, at },
        );

        if (seed.length > 0) {
          await writeChunked(body.locale, seed, { updatedBy: request.user?.id ?? null, at, origin: 'import' });
          afterWrite(seed.map((row) => row.namespace));
        }

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'i18n.locale.create',
          changes: { after: { locale: body.locale, intlTag: body.intlTag } },
        });
        const version = await announce(at);
        const { locales: entries } = await manifest();
        return {
          ok: true as const,
          version,
          locale: entries.find((e) => e.locale === body.locale) ?? null,
        };
      },
    );

    app.patch(
      '/i18n/locales/:locale',
      { schema: { params: localeParams, body: patchLocaleBody, response: { 200: localeMutationReply } } },
      async (request) => {
        await requireLanguages(request);
        const { locale } = request.params;
        const body = request.body;
        const at = Date.now();

        if (isBuiltinLocaleId(locale)) {
          // Field lock: a built-in carries `enabled`/`sortOrder` only.
          // Direction, names and fonts come from the compiled registry,
          // so an admin cannot flip ar_EG to ltr and corrupt its rendering.
          const forbidden = (['english', 'native', 'dir', 'fontHint', 'intlTag'] as const).filter(
            (field) => body[field] !== undefined,
          );
          if (forbidden.length > 0) {
            throw new AppError(
              422,
              'ERR_I18N_BUILTIN_FIELD_LOCKED',
              `${locale} ships with Adminium — ${forbidden.join(', ')} cannot be changed.`,
            );
          }
          await locales.upsertBuiltin(
            locale,
            { ...(body.enabled === undefined ? {} : { enabled: body.enabled }), ...(body.sortOrder === undefined ? {} : { sortOrder: body.sortOrder }) },
            { updatedBy: request.user?.id ?? null, at },
          );
        } else {
          const existing = await locales.get(locale);
          if (existing === null) throw new NotFoundError(`Locale ${locale} not found.`);
          await locales.upsertCustom(
            locale,
            {
              english: body.english ?? existing.english ?? locale,
              native: body.native ?? existing.native ?? locale,
              dir: body.dir ?? existing.dir ?? 'ltr',
              fontHint: body.fontHint ?? existing.fontHint ?? 'latin',
              intlTag: body.intlTag ?? existing.intlTag ?? tagFromLocaleId(locale),
              pluralCategories:
                body.intlTag === undefined
                  ? (existing.pluralCategories ?? ['other'])
                  : [...new Intl.PluralRules(body.intlTag).resolvedOptions().pluralCategories],
              ...(body.enabled === undefined ? {} : { enabled: body.enabled }),
              ...(body.sortOrder === undefined ? {} : { sortOrder: body.sortOrder }),
            },
            { updatedBy: request.user?.id ?? null, at },
          );
        }

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'i18n.locale.update',
          changes: { after: { locale, ...body } },
        });
        const version = await announce(at);
        const { locales: entries } = await manifest();
        return { ok: true as const, version, locale: entries.find((e) => e.locale === locale) ?? null };
      },
    );

    app.delete(
      '/i18n/locales/:locale',
      {
        schema: {
          params: localeParams,
          querystring: deleteLocaleQuery,
          response: { 200: deleteLocaleReply },
        },
      },
      async (request) => {
        await requireLanguages(request);
        const { locale } = request.params;
        const { reassignTo } = request.query;

        if (isBuiltinLocaleId(locale)) {
          throw new AppError(
            422,
            'ERR_I18N_BUILTIN_LOCALE',
            `${locale} ships with Adminium and cannot be deleted — disable it instead.`,
          );
        }

        const workspaceDefault = await settings.get('locale.default');
        if (workspaceDefault === locale) {
          throw new AppError(
            409,
            'ERR_I18N_LOCALE_IS_DEFAULT',
            'This is the server’s default language. Choose a different default first.',
          );
        }
        const { locales: entries } = await manifest();
        if (entries.filter((e) => e.enabled).length <= 1) {
          throw new AppError(409, 'ERR_I18N_LAST_LOCALE', 'At least one language must remain available.');
        }

        const at = Date.now();
        // Every store that holds a locale id — missing one leaves an orphan
        // that renders as a raw identifier or collides on a unique index.
        const affectedUsers = await meta.db
          .selectFrom('adminium_user_prefs')
          .select(['userId'])
          .where('locale', '=', locale)
          .execute();
        for (const row of affectedUsers) {
          await prefs.set(row.userId, { locale: reassignTo === 'inherit' ? null : reassignTo }, at);
        }

        const deletedOverrides = await translations.removeLocale(locale, { at });

        // email_templates is UNIQUE(key, locale); a naive reassign collides, so
        // the variants are deleted rather than moved.
        const templateRows = await emailTemplates.list();
        let deletedEmailTemplates = 0;
        for (const row of templateRows) {
          if (row.locale !== locale) continue;
          await emailTemplates.remove(row.key, row.locale);
          deletedEmailTemplates += 1;
        }

        await locales.remove(locale, { updatedBy: request.user?.id ?? null, at });

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'i18n.locale.delete',
          changes: {
            before: { locale },
            after: { reassignTo, reassignedUsers: affectedUsers.length, deletedOverrides },
          },
        });

        return {
          ok: true as const,
          version: await announce(at),
          reassignedUsers: affectedUsers.length,
          deletedOverrides,
          deletedEmailTemplates,
          workspaceDefaultReset: false,
        };
      },
    );
  };
}

/** Re-exported so composition can prime the registry at boot. */
export { localeEntry, pluralCategoriesForLocale };
