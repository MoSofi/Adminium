// SPDX-License-Identifier: AGPL-3.0-only
/**
 * EVERY PACKAGE'S WORDS: the routes behind Studio › Translations.
 *
 *   GET    /i18n/packages                              — every package, per language: how complete
 *   GET    /i18n/packages/:scope                       — one package: parts, languages, room, installs
 *   GET    /i18n/packages/:scope/words                 — its words in one language, for one install
 *   PUT    /i18n/packages/:scope/words                 — a person's word
 *   DELETE /i18n/packages/:scope/words                 — back to what ships (and "delete now" for an unused word)
 *   POST   /i18n/packages/:scope/still-right           — an edit still fits English that changed under it
 *   POST   /i18n/packages/:scope/copy-to-every-install — an install's own words, for every install too
 *   POST   /i18n/approve                               — a model's drafts are right: some, a run's, or all
 *
 * A package is the core (`workspace`), the legal kit (`kit:legal`), an app
 * (`app:<key>`), an add-on (`addon:<key>`) or a skin (`skin:<key>`); a site
 * keeps its words in the site and is only listed. Words are kept per install
 * (an app run for two businesses keeps each one's), and an install reads its
 * own edit, then the edit for every install, then what the package ships.
 *
 * The core's words are written where they always were (`PUT /i18n/keys`);
 * here they are read, approved and confirmed. A locked word is written
 * through `/i18n/locked`.
 *
 * Nothing here walks the store word by word: a package's words in a language
 * are one read, and what is made from them is kept until the package's words,
 * its version or the server's languages change (`memo`). A search runs over
 * that kept list, in process.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  BARE_SLUG,
  DEFAULT_TRANSLATION_SCOPE,
  EVERY_INSTALL,
  SERVER_SCOPE,
  parseTranslationScope,
  readI18nVersion,
  readScopeVersion,
  translationsRepo,
  type MetaDb,
  type TranslationRow,
} from '@adminium/meta';
import { KIT_LEGAL_SCOPE } from '@adminium/legal-kit';

import { AppError, NotFoundError } from '../../errors.js';
import { bcp47 } from '../../i18n/bcp47.js';
import { instanceLanguages, type InstanceLanguage } from '../../i18n/instance-languages.js';
import { INSTALL_SLUG_SEPARATOR } from '../../installs/resolve.js';
import { skinBlockOf } from '../../skins/state.js';
import { storeLocaleOf } from '../../translations/folder.js';
import { installedWords, packageReader, type PackageReaders } from '../../translations/packages.js';
import {
  coreWords,
  countViews,
  folderSource,
  kitSource,
  packageBudgetBytes,
  skinSource,
  stateCounts,
  wordViews,
  type LanguageCounts,
  type SkinWordsFile,
  type SourceWord,
  type WordSource,
  type WordView,
} from '../../translations/word-sources.js';
import { BUDGETED_NAMESPACES, INSTANCE_BUDGET_BYTES, languageBudgetBytes } from './budget.js';
import { packageTemplates } from './package-templates.js';
import {
  approveBody,
  approveReply,
  copyToEveryInstallBody,
  copyToEveryInstallQuery,
  copyToEveryInstallReply,
  packageReply,
  packageScopeParams,
  packagesReply,
  packageWordBody,
  packageWordRef,
  packageWordReply,
  packageWordsQuery,
  packageWordsReply,
  type PackageWordView,
} from './schema.js';

/** A site: whether an installed app is one, its languages and its pages. */
export type SiteReader = (key: string, version: string) => Promise<{ languages: string[]; pages: number } | null>;

export interface PackageIndexDeps {
  meta: MetaDb;
  /** Installed packages' files, by their pinned copies: an app's, and an add-on's (a skin is an add-on). */
  packageFiles?: PackageReaders | undefined;
  /** Whether an installed app is a site. */
  siteOf?: SiteReader | undefined;
  budgets?: { languageBytes?: number; instanceBytes?: number } | undefined;
}

export interface PackageRoutesDeps extends PackageIndexDeps {
  /** The index the AI fill shares; made from the deps above when not given. */
  index?: PackageIndex | undefined;
  /** The `translations.manage` gate the other word routes ask. */
  requireManage: (request: { can: (p: string) => Promise<boolean> }) => Promise<void>;
  /** Tells the screens a package's words changed. */
  announce: (scope: string, at: number) => Promise<number>;
}

export type PackageKind = 'core' | 'kit' | 'app' | 'addon' | 'skin' | 'site';
export type PackageStatus = 'ok' | 'no-folder' | 'broken-folder' | 'site' | 'uninstalled';

interface InstallRef {
  install: string;
  name: string | null;
  connectionId: string | null;
}

/** One package as Translations lists it. */
export interface PackageEntry {
  scope: string | null;
  kind: PackageKind;
  key: string;
  name: string;
  version: string | null;
  publisher: string | null;
  status: PackageStatus;
  problem: string | null;
  installs: InstallRef[];
  keptUntil: number | null;
  skinOf: string | null;
  site: { languages: string[]; pages: number } | null;
  source: WordSource | null;
  /** What its words were read from: a new copy is new words. */
  stamp: string;
}

/** Search hits past this are not listed: the search is narrowed instead. */
export const SEARCH_CAP = 500;
/** Kept answers, at most: packages read, one package's counts in one language, one language's words for one install (the core's are 12,000). */
const MEMO_MAX = { sources: 64, counts: 512, views: 16 } as const;

/** Kept per meta store, so two servers in one process (tests) never share an answer. */
interface Memos {
  sources: Map<string, Promise<{ source: WordSource | null; status: PackageStatus; problem: string | null }>>;
  counts: Map<string, LanguageCounts>;
  views: Map<string, { views: WordView[]; hay: string[] }>;
}
const memos = new WeakMap<MetaDb, Memos>();

function memosOf(meta: MetaDb): Memos {
  let held = memos.get(meta);
  if (held === undefined) memos.set(meta, (held = { sources: new Map(), counts: new Map(), views: new Map() }));
  return held;
}

function remember<V>(map: Map<string, V>, max: number, key: string, value: V): V {
  if (map.size >= max) map.clear();
  map.set(key, value);
  return value;
}

const readJson = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
};

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

const grantKey = (key: string, slug: string): string => (slug === BARE_SLUG ? key : `${key}${INSTALL_SLUG_SEPARATOR}${slug}`);

/** What the routes and the AI fill share: every package, its words per language and install, and its room. */
export function packageIndex(deps: PackageIndexDeps) {
  const { meta } = deps;
  const repo = translationsRepo(meta);


  /** A package's own words: its folder or its skin data, read once per copy. */
  function readSource(kind: 'app' | 'addon' | 'skin', key: string, version: string, stamp: string, skinData: string | null): Promise<{ source: WordSource | null; status: PackageStatus; problem: string | null }> {
    const memo = memosOf(meta).sources;
    const id = `${kind}:${key}@${version}#${stamp}`;
    const held = memo.get(id);
    if (held !== undefined) return held;
    const scope = `${kind}:${key}`;
    const reading = (async (): Promise<{ source: WordSource | null; status: PackageStatus; problem: string | null }> => {
      const files = deps.packageFiles;
      if (files === undefined) return { source: null, status: 'no-folder', problem: null };
      try {
        if (kind === 'skin') {
          if (skinData === null) return { source: null, status: 'no-folder', problem: null };
          const parsed = JSON.parse((await files.addOn(key, version, skinData)).toString('utf8')) as Partial<SkinWordsFile> | null;
          if (parsed === null || typeof parsed.defaultLanguage !== 'string' || typeof parsed.words !== 'object' || parsed.words === null) return { source: null, status: 'broken-folder', problem: 'Its data file holds no words.' };
          return { source: skinSource(scope, parsed as SkinWordsFile), status: 'ok', problem: null };
        }
        const read = await installedWords(packageReader(kind === 'app' ? files.app : files.addOn, key, version));
        if (read.folder !== null) return { source: folderSource(scope, kind, read.folder), status: 'ok', problem: null };
        const error = read.problems.find((problem) => problem.level === 'error');
        return error === undefined ? { source: null, status: 'no-folder', problem: null } : { source: null, status: 'broken-folder', problem: `${error.path}: ${error.message}` };
      } catch (error) {
        // A file that could not be read this time (a pinned copy gone, a store away) is asked again next time.
        memo.delete(id);
        return { source: null, status: 'broken-folder', problem: error instanceof Error ? error.message : String(error) };
      }
    })();
    return remember(memo, MEMO_MAX.sources, id, reading);
  }

  /** Every package on this server, the core first. */
  async function catalog(): Promise<PackageEntry[]> {
    const rows = await meta.db
      .selectFrom('adminium_manifests')
      .select(['id', 'manifestKey', 'kind', 'version', 'manifest', 'status', 'scopeKey', 'instanceSlug', 'connectionId', 'updatedAt'])
      .execute();
    const connections = new Map((await meta.db.selectFrom('adminium_connections').select(['id', 'name']).execute()).map((row) => [row.id, row.name]));
    const installOf = (row: (typeof rows)[number]): InstallRef => ({
      install: grantKey(row.manifestKey, row.instanceSlug),
      name: row.scopeKey === SERVER_SCOPE ? null : (connections.get(row.scopeKey) ?? null),
      connectionId: row.connectionId,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));

    const groups = new Map<string, (typeof rows)[number][]>();
    for (const row of rows) {
      if (row.status === 'installing' || (row.kind !== 'app' && row.kind !== 'add-on')) continue;
      const id = `${row.kind}\u0000${row.manifestKey}`;
      groups.set(id, [...(groups.get(id) ?? []), row]);
    }

    const out: PackageEntry[] = [
      { scope: DEFAULT_TRANSLATION_SCOPE, kind: 'core', key: 'adminium', name: 'Core words', version: null, publisher: null, status: 'ok', problem: null, installs: [], keptUntil: null, skinOf: null, site: null, source: coreWords(), stamp: 'core' },
      { scope: KIT_LEGAL_SCOPE, kind: 'kit', key: 'legal', name: 'Legal words', version: null, publisher: null, status: 'ok', problem: null, installs: [], keptUntil: null, skinOf: null, site: null, source: kitSource(), stamp: 'kit' },
    ];
    const installed = new Set<string>();
    let attached: { manifestId: string; hostInstall: string }[] | null = null;
    for (const copies of groups.values()) {
      // One version of a key runs on a server: the newest copy's document and files speak for every copy.
      const newest = [...copies].sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt))[0]!;
      const document = readJson(newest.manifest) as { name?: unknown; publisher?: { name?: unknown } } | null;
      const name = text(document?.name) ?? newest.manifestKey;
      const publisher = text(document?.publisher?.name);
      const stamp = `${newest.version}@${String(newest.updatedAt)}`;
      const installs = copies.map(installOf).sort((a, b) => a.install.localeCompare(b.install));
      const base = { key: newest.manifestKey, name, version: newest.version, publisher, installs, keptUntil: null, stamp };
      if (newest.kind === 'app') {
        const site = (await deps.siteOf?.(newest.manifestKey, newest.version)) ?? null;
        if (site !== null) {
          out.push({ ...base, scope: null, kind: 'site', status: 'site', problem: null, skinOf: null, site, source: null });
          continue;
        }
        installed.add(`app:${newest.manifestKey}`);
        const read = await readSource('app', newest.manifestKey, newest.version, stamp, null);
        out.push({ ...base, scope: `app:${newest.manifestKey}`, kind: 'app', ...read, skinOf: null, site: null });
        continue;
      }
      const skin = skinBlockOf(document);
      if (skin !== null) {
        // A skin's words are kept per install of the app it skins.
        const ids = new Set(copies.map((row) => row.id));
        attached ??= await meta.db.selectFrom('adminium_manifest_attachments').select(['manifestId', 'hostInstall']).execute();
        const hosts = new Map<string, InstallRef>();
        for (const one of attached) {
          if (!ids.has(one.manifestId)) continue;
          const host = byId.get(one.hostInstall);
          if (host !== undefined) hosts.set(host.id, installOf(host));
        }
        installed.add(`skin:${newest.manifestKey}`);
        const read = await readSource('skin', newest.manifestKey, newest.version, stamp, skin.data);
        out.push({ ...base, installs: [...hosts.values()].sort((a, b) => a.install.localeCompare(b.install)), scope: `skin:${newest.manifestKey}`, kind: 'skin', ...read, skinOf: skin.of.app, site: null });
        continue;
      }
      installed.add(`addon:${newest.manifestKey}`);
      const read = await readSource('addon', newest.manifestKey, newest.version, stamp, null);
      out.push({ ...base, scope: `addon:${newest.manifestKey}`, kind: 'addon', ...read, skinOf: null, site: null });
    }

    // Packages whose last install went: their words are kept a while.
    const kept = await meta.db.selectFrom('adminium_translation_scopes').select(['scope', 'keptUntil']).where('keptUntil', 'is not', null).execute();
    for (const row of kept) {
      const parsed = parseTranslationScope(row.scope);
      if (parsed === null || parsed.kind === 'core' || parsed.kind === 'kit' || installed.has(row.scope)) continue;
      out.push({ scope: row.scope, kind: parsed.kind, key: parsed.key, name: parsed.key, version: null, publisher: null, status: 'uninstalled', problem: null, installs: [], keptUntil: Number(row.keptUntil), skinOf: null, site: null, source: null, stamp: 'gone' });
    }
    return out;
  }

  async function entryOf(scope: string): Promise<PackageEntry> {
    const found = (await catalog()).find((one) => one.scope === scope);
    if (found === undefined) throw new NotFoundError(`"${scope}" names no package on this server.`);
    return found;
  }

  /** An entry whose words can be read, with them. */
  async function readable(scope: string): Promise<PackageEntry & { source: WordSource }> {
    const entry = await entryOf(scope);
    if (entry.source === null) {
      const why =
        entry.status === 'uninstalled'
          ? 'is not installed: its words are kept, and cannot be edited until it is installed again'
          : entry.status === 'broken-folder'
            ? `has a translations/ folder that does not read (${entry.problem ?? 'unknown'})`
            : 'has no translations/ folder, so its screens cannot be edited yet';
      throw new AppError(422, 'ERR_I18N_NO_WORDS', `${entry.name} ${why}.`);
    }
    return entry as PackageEntry & { source: WordSource };
  }

  /** A language this server has, or the package's own English. */
  async function languageOf(locale: string, source: WordSource): Promise<InstanceLanguage> {
    const tag = bcp47(locale);
    const languages = (await instanceLanguages(meta)).languages;
    const found = languages.find((one) => one.tag === tag);
    if (found !== undefined) return found;
    if (tag === source.english) return { tag, name: tag, dir: 'ltr', plurals: ['one', 'other'] };
    throw new AppError(422, 'ERR_I18N_LANGUAGE', `${tag} is not a language this server offers.`);
  }

  /** `''`, or an install of this package by its grant key. */
  function installOf(entry: PackageEntry, install: string): string {
    if (install === EVERY_INSTALL) return install;
    if (!entry.installs.some((one) => one.install === install)) throw new NotFoundError(`"${install}" is no install of ${entry.name}.`);
    return install;
  }

  /** A package's version of its words, and of the server's languages: what every kept answer is kept under. */
  async function stampOf(entry: PackageEntry): Promise<string> {
    const [scopeVersion, i18n] = await Promise.all([entry.scope === null ? 0 : readScopeVersion(meta.db, entry.scope), readI18nVersion(meta.db)]);
    return `${entry.scope ?? entry.key}|${entry.stamp}|${String(scopeVersion)}|${String(i18n)}`;
  }

  /** How complete a package is in each language, for every install. */
  async function countsOf(entry: PackageEntry & { source: WordSource }, languages: readonly InstanceLanguage[]): Promise<(LanguageCounts & { tag: string })[]> {
    const memo = memosOf(meta).counts;
    const stamp = await stampOf(entry);
    const out: (LanguageCounts & { tag: string })[] = [];
    let rows: Map<string, TranslationRow[]> | null = null;
    for (const language of languages) {
      const id = `${stamp}|${language.tag}`;
      let counts = memo.get(id);
      if (counts === undefined) {
        if (rows === null) {
          rows = new Map();
          for (const row of await repo.listScope(entry.source.scope, { install: EVERY_INSTALL })) rows.set(row.locale, [...(rows.get(row.locale) ?? []), row]);
        }
        const shipped = await entry.source.shipped(language.tag);
        counts = remember(memo, MEMO_MAX.counts, id, countViews(wordViews(entry.source, language.tag, EVERY_INSTALL, rows.get(storeLocaleOf(language.tag)) ?? [], shipped, language.plurals)));
      }
      out.push({ tag: language.tag, ...counts });
    }
    return out;
  }

  /** Every word in one language for one install, and what a search reads of each. */
  async function viewsOf(entry: PackageEntry & { source: WordSource }, language: InstanceLanguage, install: string): Promise<{ views: WordView[]; hay: string[] }> {
    const memo = memosOf(meta).views;
    const id = `${await stampOf(entry)}|${language.tag}|${install}`;
    const held = memo.get(id);
    if (held !== undefined) return held;
    const rows = (await repo.listScope(entry.source.scope, { locale: storeLocaleOf(language.tag) })).filter((row) => row.install === EVERY_INSTALL || row.install === install);
    const views = wordViews(entry.source, language.tag, install, rows, await entry.source.shipped(language.tag), language.plurals);
    const hay = views.map((one) => [one.word.key, one.word.english, one.shipped ?? '', one.edit?.value ?? ''].join('\u0000').toLowerCase());
    return remember(memo, MEMO_MAX.views, id, { views, hay });
  }

  function wordIn(source: WordSource, part: string, key: string): SourceWord {
    const word = source.words.find((one) => one.part === part && one.key === key);
    if (word === undefined) throw new AppError(422, 'ERR_I18N_UNKNOWN_KEY', `"${key}" is no word of ${source.scope}'s ${part} part.`);
    return word;
  }

  /** The store's bytes for one package in one language, every install's. */
  async function usedBytes(scope: string, locale: string): Promise<number> {
    if (scope === DEFAULT_TRANSLATION_SCOPE) return repo.byteSize(locale, BUDGETED_NAMESPACES);
    return (await repo.listScope(scope, { locale })).reduce((sum, row) => sum + Buffer.byteLength(row.value, 'utf8'), 0);
  }

  async function budgetOf(source: WordSource): Promise<number> {
    if (source.kind === 'core') return deps.budgets?.languageBytes ?? languageBudgetBytes();
    return packageBudgetBytes(source);
  }

  /**
   * Refuses a write that would take a package's words in a language past its
   * room, or the server's words past the instance's. `delta` is the bytes the
   * store holds afterwards less what it holds now.
   */
  async function assertRoom(source: WordSource, locale: string, delta: number): Promise<void> {
    if (delta <= 0) return;
    const [used, budget, total] = await Promise.all([usedBytes(source.scope, locale), budgetOf(source), repo.totalByteSize()]);
    if (used + delta > budget) {
      throw new AppError(
        422,
        'ERR_I18N_BUDGET_EXCEEDED',
        `This package's words in this language would take ${String(Math.ceil((used + delta) / 1024))} KB of the ${String(Math.round(budget / 1024))} KB it has room for (one and a half times its largest shipped language).`,
      );
    }
    const instanceLimit = deps.budgets?.instanceBytes ?? INSTANCE_BUDGET_BYTES;
    if (total + delta > instanceLimit) {
      throw new AppError(422, 'ERR_I18N_INSTANCE_BUDGET_EXCEEDED', `The words stored on this server would exceed ${String(Math.round(instanceLimit / (1024 * 1024)))} MiB. Remove a language you no longer use first.`);
    }
  }

  return { catalog, entryOf, readable, languageOf, installOf, countsOf, viewsOf, wordIn, usedBytes, budgetOf, assertRoom };
}

export type PackageIndex = ReturnType<typeof packageIndex>;

export function packageRoutes(deps: PackageRoutesDeps) {
  const { meta } = deps;
  const repo = translationsRepo(meta);
  const { catalog, entryOf, readable, languageOf, installOf, countsOf, viewsOf, wordIn, usedBytes, budgetOf, assertRoom } = deps.index ?? packageIndex(deps);

  /** People's names, by id. */
  async function namesOf(ids: Iterable<string | null>): Promise<Map<string, string>> {
    const wanted = [...new Set([...ids].filter((id): id is string => id !== null))];
    if (wanted.length === 0) return new Map();
    const rows = await meta.db.selectFrom('adminium_users').select(['id', 'name']).where('id', 'in', wanted).execute();
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  function wordOut(one: WordView, names: ReadonlyMap<string, string>): PackageWordView {
    const who = (id: string | null) => (id === null ? null : { id, name: names.get(id) ?? null });
    const { edit } = one;
    return {
      part: one.word.part,
      key: one.word.key,
      english: one.word.english,
      keyedByEnglish: one.word.part === 'manifest',
      shipped: one.shipped,
      edit:
        edit === null
          ? null
          : {
              value: edit.value,
              origin: edit.origin,
              install: edit.install,
              own: one.own,
              by: who(edit.updatedBy),
              at: edit.updatedAt,
              runId: edit.runId,
              approvedBy: who(edit.approvedBy),
              approvedAt: edit.approvedAt,
              sourceText: edit.sourceText,
            },
      state: one.state,
      states: one.states,
      plural: one.plural,
      accessibleName: one.accessibleName,
      lock: one.lock === null ? null : { kind: one.lock.kind, shipped: one.lock.shipped },
      unusedSince: edit?.unusedSince ?? null,
      deleteAt: one.deleteAt,
    };
  }

  /** One word, as the editor shows it after a write. */
  async function oneWord(entry: PackageEntry & { source: WordSource }, language: InstanceLanguage, install: string, part: string, key: string): Promise<PackageWordView | null> {
    const { views } = await viewsOf(entry, language, install);
    const one = views.find((view) => view.word.part === part && view.word.key === key);
    if (one === undefined) return null;
    return wordOut(one, await namesOf([one.edit?.updatedBy ?? null, one.edit?.approvedBy ?? null]));
  }

  /** A package whose words are written here: an app, an add-on or a skin. */
  function assertWritable(entry: PackageEntry): void {
    if (entry.kind === 'core') throw new AppError(422, 'ERR_I18N_SCOPE', "The core's words are written through PUT /api/v1/i18n/keys.");
    if (entry.kind === 'kit') throw new AppError(422, 'ERR_I18N_LOCKED', 'The legal words are locked: one is written in a new language through PUT /api/v1/i18n/locked.');
  }

  return async (app: FastifyInstance): Promise<void> => {
    const api = app.withTypeProvider<ZodTypeProvider>();

    api.get('/i18n/packages', { schema: { response: { 200: packagesReply } } }, async (request) => {
      await deps.requireManage(request);
      const languages = (await instanceLanguages(meta)).languages;
      const entries = await catalog();
      const groups = [];
      for (const kind of ['core', 'app', 'addon', 'skin', 'site'] as const) {
        const packages: (ReturnType<typeof summaryOf> & { languages: (LanguageCounts & { tag: string })[] })[] = [];
        for (const entry of entries.filter((one) => (kind === 'core' ? one.kind === 'core' || one.kind === 'kit' : one.kind === kind))) {
          const counts = entry.source === null ? [] : await countsOf(entry as PackageEntry & { source: WordSource }, languages);
          packages.push({ ...summaryOf(entry), languages: counts });
        }
        if (kind !== 'core') packages.sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
        groups.push({ kind, packages });
      }
      return { languages: languages.map((one) => ({ tag: one.tag, locale: storeLocaleOf(one.tag), name: one.name, dir: one.dir, plurals: one.plurals })), groups };
    });

    api.get('/i18n/packages/:scope', { schema: { params: packageScopeParams, response: { 200: packageReply } } }, async (request) => {
      await deps.requireManage(request);
      const entry = await entryOf(request.params.scope);
      const scope = entry.scope!;
      const version = await readScopeVersion(meta.db, scope);
      const summary = summaryOf(entry);
      const rows = await repo.listScope(scope);
      const perInstall = new Map<string, number>();
      for (const row of rows) perInstall.set(row.install, (perInstall.get(row.install) ?? 0) + 1);
      const installs = [
        { install: EVERY_INSTALL, name: null, connectionId: null, edits: perInstall.get(EVERY_INSTALL) ?? 0 },
        ...entry.installs.map((one) => ({ ...one, edits: perInstall.get(one.install) ?? 0 })),
      ];
      const templates = entry.kind === 'app' ? await templateCounts(entry.key) : null;
      if (entry.source === null) return { package: summary, version, parts: [], languages: [], installs, englishChanged: { words: 0, edits: 0 }, templates };

      const source = entry.source;
      const languages = (await instanceLanguages(meta)).languages;
      const counts = await countsOf(entry as PackageEntry & { source: WordSource }, languages);
      const budget = await budgetOf(source);
      const out = [];
      for (const [i, language] of languages.entries()) {
        const locale = storeLocaleOf(language.tag);
        out.push({ ...counts[i]!, locale, name: language.name, dir: language.dir, room: { used: await usedBytes(scope, locale), budget } });
      }
      const parts = source.parts.map((part) => ({ part, words: source.words.filter((word) => word.part === part).length })).filter((part) => part.words > 0 || source.kind !== 'core');

      // Edits whose English changed under them, in every language and install.
      const english = new Map(source.words.map((word) => [`${word.part}\u0000${word.key}`, word.english]));
      const changedWords = new Set<string>();
      let changedEdits = 0;
      for (const row of rows) {
        const now = english.get(`${row.namespace}\u0000${row.key}`);
        if (now === undefined || row.unusedSince !== null || row.sourceText === null || row.sourceText === now) continue;
        changedEdits += 1;
        changedWords.add(`${row.namespace}\u0000${row.key}`);
      }
      return { package: summary, version, parts, languages: out, installs, englishChanged: { words: changedWords.size, edits: changedEdits }, templates };
    });

    api.get('/i18n/packages/:scope/words', { schema: { params: packageScopeParams, querystring: packageWordsQuery, response: { 200: packageWordsReply } } }, async (request) => {
      await deps.requireManage(request);
      const { locale, part, q, state, offset, limit } = request.query;
      const entry = await readable(request.params.scope);
      const install = installOf(entry, request.query.install);
      const language = await languageOf(locale, entry.source);
      if (part !== undefined && !entry.source.parts.includes(part)) throw new AppError(422, 'ERR_I18N_SCOPE', `${entry.name}'s words are kept in ${entry.source.parts.join(', ')}.`);
      const { views, hay } = await viewsOf(entry, language, install);

      // Part and search first: the state counts are over what they leave.
      const needle = q?.trim().toLowerCase() ?? '';
      const left: WordView[] = [];
      let capped = false;
      for (const [i, one] of views.entries()) {
        if (part !== undefined && one.word.part !== part) continue;
        if (needle !== '' && !hay[i]!.includes(needle)) continue;
        if (needle !== '' && left.length >= SEARCH_CAP) {
          capped = true;
          break;
        }
        left.push(one);
      }
      const filtered = state === 'all' ? left : left.filter((one) => one.states.includes(state));
      const page = filtered.slice(offset, offset + limit);
      const names = await namesOf(page.flatMap((one) => [one.edit?.updatedBy ?? null, one.edit?.approvedBy ?? null]));

      // The runs with drafts here nobody approved: the editor's "approve the run of …".
      const drafts = new Map<string, number>();
      for (const one of views) if (one.states.includes('ai') && one.edit?.runId !== null && one.edit?.runId !== undefined) drafts.set(one.edit.runId, (drafts.get(one.edit.runId) ?? 0) + 1);
      const started =
        drafts.size === 0 ? new Map<string, number>() : new Map((await meta.db.selectFrom('adminium_translation_runs').select(['id', 'createdAt']).where('id', 'in', [...drafts.keys()]).execute()).map((row) => [row.id, Number(row.createdAt)]));
      const runs = [...drafts.entries()].map(([runId, count]) => ({ runId, drafts: count, startedAt: started.get(runId) ?? null })).sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0) || a.runId.localeCompare(b.runId));

      return {
        scope: entry.source.scope,
        install,
        locale: storeLocaleOf(language.tag),
        tag: language.tag,
        dir: language.dir,
        version: await readScopeVersion(meta.db, entry.source.scope),
        plural: entry.source.plural,
        parts: [...entry.source.parts],
        counts: stateCounts(left),
        total: filtered.length,
        capped,
        items: page.map((one) => wordOut(one, names)),
        runs,
      };
    });

    api.put('/i18n/packages/:scope/words', { schema: { params: packageScopeParams, body: packageWordBody, response: { 200: packageWordReply } } }, async (request) => {
      await deps.requireManage(request);
      const entry = await readable(request.params.scope);
      assertWritable(entry);
      const { part, key, value } = request.body;
      const install = installOf(entry, request.body.install);
      const language = await languageOf(request.body.locale, entry.source);
      const locale = storeLocaleOf(language.tag);
      const word = wordIn(entry.source, part, key);
      const lock = entry.source.lock(word, language.tag);
      if (lock !== null) {
        throw new AppError(422, 'ERR_I18N_LOCKED', lock.shipped ? `"${key}" is locked in ${language.name}: it ships in that language, and nobody may change it.` : `"${key}" is locked: it is written once in ${language.name} through PUT /api/v1/i18n/locked.`);
      }
      const problems = entry.source.problems(word, value, language.tag);
      if (problems.length > 0) throw new AppError(422, 'ERR_I18N_INVALID_MESSAGE', problems.join(' '));
      const before = await repo.get({ scope: entry.source.scope, install, locale, namespace: part, key });
      await assertRoom(entry.source, locale, Buffer.byteLength(value, 'utf8') - (before === null ? 0 : Buffer.byteLength(before.value, 'utf8')));

      const at = Date.now();
      await repo.upsert({ scope: entry.source.scope, install, locale, namespace: part, key, value, sourceText: word.english, origin: 'person' }, { updatedBy: request.user?.id ?? null, at });
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.word.update', changes: { after: { scope: entry.source.scope, install, locale, part, key } } });
      const version = await deps.announce(entry.source.scope, at);
      return { ok: true as const, version, row: await oneWord(entry, language, install, part, key) };
    });

    api.delete('/i18n/packages/:scope/words', { schema: { params: packageScopeParams, querystring: packageWordRef, response: { 200: packageWordReply } } }, async (request) => {
      await deps.requireManage(request);
      const entry = await entryOf(request.params.scope);
      if (entry.kind === 'core') throw new AppError(422, 'ERR_I18N_SCOPE', "The core's words are reset through DELETE /api/v1/i18n/keys.");
      const scope = entry.scope!;
      const { part, key } = request.query;
      const install = installOf(entry, request.query.install);
      const locale = storeLocaleOf(bcp47(request.query.locale));
      // A hard DELETE: back to what ships. A word the package no longer uses goes now rather than at the nightly sweep.
      const before = await repo.get({ scope, install, locale, namespace: part, key });
      if (before === null) throw new NotFoundError('No edit of that word here.');
      const at = Date.now();
      await repo.remove({ scope, install, locale, namespace: part, key }, { updatedBy: request.user?.id ?? null, at });
      await app.rbac.audit(request, {
        category: 'settings',
        action: before.unusedSince === null ? 'i18n.word.reset' : 'i18n.word.delete-unused',
        changes: { before: { scope, install, locale, part, key, origin: before.origin } },
      });
      const version = await deps.announce(scope, at);
      if (entry.source === null) return { ok: true as const, version, row: null };
      const language = await languageOf(locale, entry.source).catch(() => null);
      return { ok: true as const, version, row: language === null ? null : await oneWord(entry as PackageEntry & { source: WordSource }, language, install, part, key) };
    });

    api.post('/i18n/packages/:scope/still-right', { schema: { params: packageScopeParams, body: packageWordRef, response: { 200: packageWordReply } } }, async (request) => {
      await deps.requireManage(request);
      const entry = await readable(request.params.scope);
      const { part, key } = request.body;
      const install = installOf(entry, request.body.install);
      const language = await languageOf(request.body.locale, entry.source);
      const locale = storeLocaleOf(language.tag);
      const word = wordIn(entry.source, part, key);
      const at = Date.now();
      if (!(await repo.confirmSource({ scope: entry.source.scope, install, locale, namespace: part, key }, word.english, { updatedBy: request.user?.id ?? null, at }))) {
        throw new NotFoundError('No edit of that word here.');
      }
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.word.still-right', changes: { after: { scope: entry.source.scope, install, locale, part, key } } });
      const version = await deps.announce(entry.source.scope, at);
      return { ok: true as const, version, row: await oneWord(entry, language, install, part, key) };
    });

    api.post(
      '/i18n/packages/:scope/copy-to-every-install',
      { schema: { params: packageScopeParams, querystring: copyToEveryInstallQuery, body: copyToEveryInstallBody, response: { 200: copyToEveryInstallReply } } },
      async (request) => {
        await deps.requireManage(request);
        const entry = await readable(request.params.scope);
        assertWritable(entry);
        const scope = entry.source.scope;
        const install = installOf(entry, request.body.install);
        if (install === EVERY_INSTALL) throw new AppError(422, 'ERR_I18N_SCOPE', 'Name the install whose words are copied.');
        const locale = request.body.locale === undefined ? undefined : storeLocaleOf((await languageOf(request.body.locale, entry.source)).tag);
        const preview = request.query.preview;
        const one = request.body.word;
        if (one !== undefined && locale === undefined) throw new AppError(422, 'ERR_I18N_SCOPE', 'Name the language of the word that is copied.');
        const word = one === undefined ? undefined : { namespace: one.part, key: one.key };
        const planned = await repo.copyToEveryInstall(scope, install, { locale, word, dryRun: true });
        const tagged = (languages: typeof planned.languages) => languages.map((one) => ({ ...one, tag: bcp47(one.locale) }));
        if (preview || planned.copied === 0) {
          return { ok: true as const, preview, version: await readScopeVersion(meta.db, scope), copied: planned.copied, replaced: planned.replaced, languages: tagged(planned.languages) };
        }
        // Each language measured on its own, before anything is written: a copy is refused whole.
        for (const one of planned.languages) {
          const rows = await repo.listScope(scope, { locale: one.locale });
          const every = new Map(rows.filter((row) => row.install === EVERY_INSTALL).map((row) => [`${row.namespace}\u0000${row.key}`, row.value]));
          let delta = 0;
          for (const row of rows) {
            if (row.install !== install || row.unusedSince !== null) continue;
            if (word !== undefined && (row.namespace !== word.namespace || row.key !== word.key)) continue;
            const replaced = every.get(`${row.namespace}\u0000${row.key}`);
            delta += Buffer.byteLength(row.value, 'utf8') - (replaced === undefined ? 0 : Buffer.byteLength(replaced, 'utf8'));
          }
          await assertRoom(entry.source, one.locale, delta);
        }
        const at = Date.now();
        const done = await repo.copyToEveryInstall(scope, install, { locale, word, updatedBy: request.user?.id ?? null, at });
        await app.rbac.audit(request, { category: 'settings', action: 'i18n.copy-to-every-install', changes: { after: { scope, from: install, locale: locale ?? null, ...(word === undefined ? {} : { word }), copied: done.copied, replaced: done.replaced } } });
        const version = await deps.announce(scope, at);
        return { ok: true as const, preview: false, version, copied: done.copied, replaced: done.replaced, languages: tagged(done.languages) };
      },
    );

    api.post('/i18n/approve', { schema: { body: approveBody, response: { 200: approveReply } } }, async (request) => {
      await deps.requireManage(request);
      const { scope, keys, runId } = request.body;
      const entry = await entryOf(scope);
      if (entry.scope === null) throw new AppError(422, 'ERR_I18N_SCOPE', `${entry.name} keeps its words in the site.`);
      const install = installOf(entry, request.body.install);
      const locale = storeLocaleOf(bcp47(request.body.locale));
      const at = Date.now();
      const approved = await repo.approveDrafts(
        { scope: entry.scope, install, locale, ...(keys === undefined ? {} : { keys: keys.map((one) => ({ namespace: one.part, key: one.key })) }), ...(runId === undefined ? {} : { runId }) },
        { approvedBy: request.user?.id ?? null, at },
      );
      if (approved > 0) {
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'i18n.approve',
          changes: { after: { scope: entry.scope, install, locale, approved, by: keys !== undefined ? 'keys' : runId !== undefined ? 'run' : 'all', ...(runId === undefined ? {} : { runId }) } },
        });
        return { ok: true as const, version: await deps.announce(entry.scope, at), approved };
      }
      return { ok: true as const, version: await readScopeVersion(meta.db, entry.scope), approved };
    });
  };

  async function templateCounts(appKey: string): Promise<{ emails: number; texts: number; edited: number }> {
    const found = (await packageTemplates(meta, appKey, EVERY_INSTALL)) ?? [];
    return { emails: found.filter((one) => one.kind === 'email').length, texts: found.filter((one) => one.kind === 'text').length, edited: found.filter((one) => one.edited).length };
  }
}

function summaryOf(entry: PackageEntry) {
  return {
    scope: entry.scope,
    kind: entry.kind,
    key: entry.key,
    name: entry.name,
    version: entry.version,
    publisher: entry.publisher,
    status: entry.status,
    problem: entry.problem,
    words: entry.source === null ? null : entry.source.words.length,
    installs: entry.installs,
    shippedLanguages: entry.source === null ? [] : [...entry.source.shippedLanguages],
    keptUntil: entry.keptUntil,
    skinOf: entry.skinOf,
    site: entry.site,
  };
}
