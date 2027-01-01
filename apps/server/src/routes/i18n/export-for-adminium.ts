// SPDX-License-Identifier: MIT
/**
 * EXPORT FOR ADMINIUM: one package's changed words in one language, as a
 * file the server's people save and send back themselves.
 *
 *   POST /i18n/export-for-adminium?preview=1   the words a file may hold, each with its tick
 *   POST /i18n/export-for-adminium             the file of the ticked words
 *
 * Offered: only words that differ from what the package ships, written for
 * every install, in a package whose words go back (the core, an app, an
 * add-on). Never offered, each counted by kind so the page can say so:
 *
 *   locked     the core's fixed keys, a package's locked keys, the legal kit
 *   renames    a person's own names for tables and columns (kept in the
 *              connection's schema, never in the words)
 *   templates  e-mail and text-message words (the core's `email` part, an
 *              app's edited templates)
 *   ownInstall the words one install keeps for itself
 *   instance   words the app wrote for this server while it was set up
 *   sites      a site's words are the business's own
 *
 * Each offered word is read for what a business or a person put in it (the
 * flags, `translations/adminium-words.ts`), with each fragment's place so the
 * page can mark it. Unticked at first: a flagged word, an imported one ("tick
 * it only if you wrote it") and an AI draft nobody approved; a ticked draft
 * goes in the file marked `ai`. Ticked at first: a person's word and an
 * approved AI word.
 *
 * Nothing leaves the server: the reply is the file, and the person saves it.
 * The file names no server, install, business or person.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { EVERY_INSTALL, LEGAL_SERVER_SCOPE, legalTextsRepo, settingsRepo, translationsRepo, type LegalIdentity, type MetaDb, type TranslationRow } from '@adminium/meta';
import { isFixedKey } from '@adminium/i18n/editing';
import type { Namespace } from '@adminium/i18n';
import { KIT_LEGAL_SCOPE } from '@adminium/legal-kit';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../../connections/manager.js';
import { AppError } from '../../errors.js';
import { installsOf } from '../../installs/resolve.js';
import { identityOf, sellerNumbersOf } from '../../legal/identity.js';
import { legalInstallOf } from '../../legal/store.js';
import { businessName } from '../../privacy/business.js';
import { adminiumWordsFileName, ADMINIUM_WORDS_FORMAT, flagsOf, type AdminiumWordsFile, type ExportKind, type ExportOrigin, type KnownNames, type WordFlag } from '../../translations/adminium-words.js';
import { storeLocaleOf } from '../../translations/folder.js';
import type { SourceWord, WordSource } from '../../translations/word-sources.js';
import { packageTemplates } from './package-templates.js';
import type { PackageEntry, PackageIndex } from './packages.js';
import { exportForAdminiumBody, exportForAdminiumQuery, exportForAdminiumReply } from './schema.js';

export interface ExportRoutesDeps {
  meta: MetaDb;
  index: PackageIndex;
  requireManage: (request: { can: (p: string) => Promise<boolean> }) => Promise<void>;
  /** The engine's version: the core's words are the engine's. */
  version: string;
  /** An install's own database, to read the business identity its settings hold; without it Studio's alone. */
  dataFor?: ((connectionId: string) => Promise<Kysely<SourceDatabase>>) | undefined;
}

/** The core's words travel as the engine's. */
const CORE_KEY = 'adminium';
/** The core's part whose words are its e-mails'. */
const CORE_EMAIL_PART = 'email';

export interface ExportCandidate {
  part: string;
  key: string;
  english: string;
  text: string;
  origin: ExportOrigin;
  approved: boolean;
  by: { id: string; name: string | null } | null;
  at: number;
  flags: WordFlag[];
  ticked: boolean;
  why: 'flagged' | 'imported' | 'ai-draft' | null;
}

export interface NeverOffered {
  locked: number;
  renames: number;
  templates: number;
  ownInstall: { words: number; installs: { install: string; name: string | null; words: number }[] };
  instance: number;
  sites: number;
}

const OFFERED_ORIGINS: ReadonlySet<string> = new Set<ExportOrigin>(['person', 'ai', 'import', 'accepted']);

function exportKindOf(entry: PackageEntry): ExportKind {
  if (entry.kind === 'core') return 'core';
  if (entry.kind === 'app') return 'app';
  if (entry.kind === 'addon') return 'addon';
  const why =
    entry.kind === 'site'
      ? "A site's words are the business's own, and never go back."
      : entry.kind === 'skin'
        ? "A skin's words go back to its author, not to Adminium."
        : 'The legal words are locked, and never go back.';
  throw new AppError(422, 'ERR_I18N_SCOPE', why);
}

/** The strings an identity holds that name or reach the business. */
function identityStrings(identity: LegalIdentity | null | undefined): string[] {
  if (identity === null || identity === undefined) return [];
  return [identity.name, identity.address, identity.email, identity.phone, identity.representative, identity.vatId, identity.register].filter((one): one is string => typeof one === 'string' && one.trim() !== '');
}

export function exportForAdminiumRoutes(deps: ExportRoutesDeps) {
  const { meta, index } = deps;
  const repo = translationsRepo(meta);

  /** What the server knows of the businesses and the people on it. */
  async function knownNames(): Promise<KnownNames> {
    const business: string[] = [];
    for (const install of await installsOf(meta).list('app')) {
      const found = await identityOf({ meta, dataFor: deps.dataFor }, legalInstallOf(install)).catch(() => null);
      business.push(...identityStrings(found?.identity));
      const numbers = await sellerNumbersOf({ meta, dataFor: deps.dataFor }, legalInstallOf(install)).catch(() => null);
      business.push(...[numbers?.taxNumber, numbers?.vatId].filter((one): one is string => one !== undefined));
    }
    const legal = identityStrings((await legalTextsRepo(meta).source(LEGAL_SERVER_SCOPE))?.identity);
    const settings = settingsRepo(meta);
    for (const key of ['privacy.businessName', 'branding.appName'] as const) {
      const value = await settings.get(key);
      if (typeof value === 'string' && value.trim() !== '' && value.trim() !== 'Adminium') legal.push(value);
    }
    const named = await businessName(meta).catch(() => '');
    if (named !== '') legal.push(named);
    const people = (await meta.db.selectFrom('adminium_users').select(['name']).execute()).map((row) => row.name).filter((name): name is string => typeof name === 'string');
    return { business, legal, people };
  }

  /** A person's own names for tables and columns on the connections the package's installs use; the core's: every connection's. */
  async function renamesOf(entry: PackageEntry): Promise<number> {
    if (entry.kind === 'addon') return 0;
    let query = meta.db
      .selectFrom('adminium_schema_overrides')
      .select((eb) => eb.fn.countAll<number>().as('n'))
      .where('op', 'in', ['table.label', 'column.label'])
      .where('status', '=', 'active')
      .where('origin', '=', 'user');
    if (entry.kind === 'app') {
      const connections = entry.installs.map((one) => one.connectionId).filter((id): id is string => id !== null);
      if (connections.length === 0) return 0;
      query = query.where('connectionId', 'in', connections);
    }
    return Number((await query.executeTakeFirst())?.n ?? 0);
  }

  /** The app's e-mails and texts somebody changed, in this language. */
  async function editedTemplates(entry: PackageEntry, tag: string): Promise<number> {
    if (entry.kind !== 'app') return 0;
    const found = (await packageTemplates(meta, entry.key, EVERY_INSTALL)) ?? [];
    return found.filter((one) => one.edited && storeLocaleOf(one.locale) === storeLocaleOf(tag)).length;
  }

  /** The words a file may hold, and the ones it never may, counted. */
  async function candidatesOf(entry: PackageEntry & { source: WordSource }, tag: string): Promise<{ items: ExportCandidate[]; never: NeverOffered }> {
    const { source } = entry;
    const locale = storeLocaleOf(tag);
    const rows = await repo.listScope(source.scope, { locale });
    const shipped = await source.shipped(tag);
    const words = new Map<string, SourceWord>(source.words.map((word) => [`${word.part}\u0000${word.key}`, word]));
    const known = await knownNames();
    const names = new Map((await meta.db.selectFrom('adminium_users').select(['id', 'name']).execute()).map((row) => [row.id, row.name]));

    const never: NeverOffered = { locked: 0, renames: 0, templates: 0, ownInstall: { words: 0, installs: [] }, instance: 0, sites: 0 };
    const perInstall = new Map<string, number>();
    const items: ExportCandidate[] = [];
    for (const row of rows) {
      if (row.origin === 'instance') {
        never.instance += 1;
        continue;
      }
      if (row.install !== EVERY_INSTALL) {
        perInstall.set(row.install, (perInstall.get(row.install) ?? 0) + 1);
        continue;
      }
      if (row.unusedSince !== null) continue;
      if (source.kind === 'core' && isFixedKey(row.namespace as Namespace, row.key)) {
        never.locked += 1;
        continue;
      }
      if (source.kind === 'core' && row.namespace === CORE_EMAIL_PART) {
        never.templates += 1;
        continue;
      }
      const word = words.get(`${row.namespace}\u0000${row.key}`);
      if (word === undefined) continue;
      if (source.lock(word, tag) !== null) {
        never.locked += 1;
        continue;
      }
      if (!OFFERED_ORIGINS.has(row.origin) || row.value === shipped(word)) continue;
      items.push(candidate(row, word, known, names));
    }
    if (source.kind === 'core') never.locked += (await repo.listScope(KIT_LEGAL_SCOPE, { locale })).length;
    never.templates += await editedTemplates(entry, tag);
    never.renames = await renamesOf(entry);
    never.sites = (await index.catalog()).filter((one) => one.kind === 'site').length;
    for (const [install, count] of perInstall) {
      never.ownInstall.words += count;
      never.ownInstall.installs.push({ install, name: entry.installs.find((one) => one.install === install)?.name ?? null, words: count });
    }
    never.ownInstall.installs.sort((a, b) => b.words - a.words || a.install.localeCompare(b.install));
    items.sort((a, b) => a.part.localeCompare(b.part) || a.key.localeCompare(b.key));
    return { items, never };
  }

  function candidate(row: TranslationRow, word: SourceWord, known: KnownNames, names: ReadonlyMap<string, string>): ExportCandidate {
    const origin = row.origin as ExportOrigin;
    const flags = flagsOf(row.value, word.english, known);
    const draft = origin === 'ai' && row.approvedAt === null;
    const why = flags.length > 0 ? 'flagged' : origin === 'import' ? 'imported' : draft ? 'ai-draft' : null;
    return {
      part: word.part,
      key: word.key,
      english: word.english,
      text: row.value,
      origin,
      approved: row.approvedAt !== null,
      by: row.updatedBy === null ? null : { id: row.updatedBy, name: names.get(row.updatedBy) ?? null },
      at: row.updatedAt,
      flags,
      ticked: why === null,
      why,
    };
  }

  return async (app: FastifyInstance): Promise<void> => {
    const api = app.withTypeProvider<ZodTypeProvider>();

    api.post('/i18n/export-for-adminium', { schema: { querystring: exportForAdminiumQuery, body: exportForAdminiumBody, response: { 200: exportForAdminiumReply } } }, async (request) => {
      await deps.requireManage(request);
      const entry = await index.entryOf(request.body.scope);
      const kind = exportKindOf(entry);
      const readable = await index.readable(request.body.scope);
      const language = await index.languageOf(request.body.locale, readable.source);
      if (language.tag === readable.source.english) throw new AppError(422, 'ERR_I18N_LANGUAGE', `${language.tag} is the language ${readable.name} is written in.`);
      const version = kind === 'core' ? deps.version : (readable.version ?? '0.0.0');
      const key = kind === 'core' ? CORE_KEY : readable.key;
      const fileName = adminiumWordsFileName(key, version, language.tag);
      const { items, never } = await candidatesOf(readable, language.tag);

      if (request.query.preview) {
        return {
          preview: true as const,
          package: { kind, key, name: readable.name, version },
          language: { tag: language.tag, locale: storeLocaleOf(language.tag), name: language.name, dir: language.dir },
          fileName,
          counts: {
            differ: items.length,
            ticked: items.filter((one) => one.ticked).length,
            flagged: items.filter((one) => one.flags.length > 0).length,
            imported: items.filter((one) => one.origin === 'import').length,
            aiDrafts: items.filter((one) => one.origin === 'ai' && !one.approved).length,
          },
          items,
          never,
        };
      }

      const wanted = request.body.keys;
      if (wanted === undefined || wanted.length === 0) throw new AppError(422, 'ERR_I18N_NOTHING_TICKED', 'Tick at least one word for the file.');
      const offered = new Map(items.map((one) => [`${one.part}\u0000${one.key}`, one]));
      const picked: ExportCandidate[] = [];
      const seen = new Set<string>();
      for (const one of wanted) {
        const id = `${one.part}\u0000${one.key}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const found = offered.get(id);
        if (found === undefined) throw new AppError(422, 'ERR_I18N_NOT_OFFERED', `"${one.key}" in ${one.part} is not a word this file may hold: it is locked, kept for one install, the same as what ships, or no word of ${readable.name}.`);
        picked.push(found);
      }
      const word = (one: ExportCandidate) => readable.source.words.find((candidate) => candidate.part === one.part && candidate.key === one.key)!;
      const file: AdminiumWordsFile = {
        format: ADMINIUM_WORDS_FORMAT,
        package: { kind, key, version },
        language: language.tag,
        fluent: request.body.fluent,
        // The key the package's own files use: a long manifest label's English, not the store's cut of it.
        entries: picked.map((one) => ({ part: one.part, key: word(one).fileKey, text: one.text, origin: one.origin, english: one.english })),
      };
      await app.rbac.audit(request, {
        category: 'settings',
        action: 'i18n.export-for-adminium',
        changes: {
          after: {
            scope: readable.source.scope,
            locale: storeLocaleOf(language.tag),
            words: picked.length,
            ai: picked.filter((one) => one.origin === 'ai').length,
            flagged: picked.filter((one) => one.flags.length > 0).length,
            fluent: request.body.fluent,
          },
        },
      });
      return { preview: false as const, fileName, words: picked.length, file };
    });
  };
}
