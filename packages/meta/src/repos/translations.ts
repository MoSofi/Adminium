// SPDX-License-Identifier: AGPL-3.0-only
/**
 * translationsRepo — adminium_translations.
 *
 * A sparse overlay: one row per OVERRIDDEN message. Three states, and the
 * repo preserves all three faithfully:
 *
 *   no row            → the shipped word renders
 *   row, value != ''  → the override renders
 *   row, value == ''  → nothing renders (a deliberate blank)
 *
 * So `remove()` is a real DELETE (that is what "reset to built-in" means) and
 * is NOT the same operation as upserting `''`. Callers must not conflate them.
 *
 * Whose words: `scope` names the package (`workspace` is the core, then
 * `app:<key>`, `addon:<key>`, `skin:<key>`, `kit:legal`), `install` the
 * install of it they belong to (`''` = every install). A read goes install →
 * every install → shipped; that order is the caller's, as every read here
 * names one install.
 *
 * Who wrote it: every write says its `origin` and `run_id`. A person's word
 * clears the run that drafted it, so undoing that run cannot take the
 * person's correction with it; a fill job writes through `insertMissing`,
 * which never overwrites anything.
 *
 * ICU validity, placeholder parity against the en-US source and the
 * a11y-critical empty-value rule are the CALLER's job: they need the
 * compiled bundles and the locale's plural categories, neither of which the
 * meta store may import.
 *
 * Every mutating method moves the version of each scope it touched, in the
 * same transaction: the core's is `settings['i18n.version']` (see
 * i18n-version.ts), a package's is its row in `adminium_translation_scopes`.
 * An edit of one package leaves every other's cached words alone.
 */

import { sql, type Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { AdminiumTranslationsTable } from '../schema/tables.js';
import { bumpI18nVersion, readI18nVersion, type MetaExecutor } from './i18n-version.js';
import { affected, isDuplicateKeyError } from './util.js';

/** The core's scope. */
export const DEFAULT_TRANSLATION_SCOPE = 'workspace';
/** `install` for a word every install of a package reads, and for every core word. */
export const EVERY_INSTALL = '';

/** Who wrote a word. */
export const TRANSLATION_ORIGINS = ['person', 'ai', 'import', 'accepted', 'instance'] as const;
export type TranslationOrigin = (typeof TRANSLATION_ORIGINS)[number];

/** The kinds of package a scope names. */
export const TRANSLATION_SCOPE_KINDS = ['app', 'addon', 'skin', 'kit'] as const;
export type TranslationScopeKind = (typeof TRANSLATION_SCOPE_KINDS)[number];

/** A package key in a scope: lower case, digits and `-`, as package keys are written; at most 80. */
const SCOPE_KEY = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

/** The scope of a package's words: `app:shop`, `addon:holiday-calendars`, `kit:legal`. */
export function translationScope(kind: TranslationScopeKind, key: string): string {
  if (!SCOPE_KEY.test(key)) throw new RangeError(`"${key}" is not a package key.`);
  return `${kind}:${key}`;
}

/** A scope read back: the core, a package, or null when it is neither. */
export function parseTranslationScope(scope: string): { kind: 'core' } | { kind: TranslationScopeKind; key: string } | null {
  if (scope === DEFAULT_TRANSLATION_SCOPE) return { kind: 'core' };
  const colon = scope.indexOf(':');
  if (colon < 0) return null;
  const kind = scope.slice(0, colon);
  const key = scope.slice(colon + 1);
  if (!(TRANSLATION_SCOPE_KINDS as readonly string[]).includes(kind) || !SCOPE_KEY.test(key)) return null;
  return { kind: kind as TranslationScopeKind, key };
}

/** A word no longer used by its package is kept this long, then swept. */
export const UNUSED_KEEP_DAYS = 90;
/** A package's words are kept this long after its last install goes. */
export const UNINSTALLED_KEEP_DAYS = 30;
const DAY_MS = 86_400_000;

export interface TranslationRow {
  id: string;
  scope: string;
  install: string;
  locale: string;
  namespace: string;
  key: string;
  value: string;
  sourceText: string | null;
  origin: TranslationOrigin;
  runId: string | null;
  approvedBy: string | null;
  approvedAt: number | null;
  unusedSince: number | null;
  updatedBy: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface TranslationKeyRef {
  locale: string;
  namespace: string;
  key: string;
  scope?: string | undefined;
  install?: string | undefined;
}

export interface UpsertTranslationInput extends TranslationKeyRef {
  value: string;
  /** The en-US text this override was authored against (staleness badge). */
  sourceText?: string | null | undefined;
  /** Who wrote it; a person when not said. */
  origin?: TranslationOrigin | undefined;
  /** The fill run that wrote it; only an `ai` word has one. */
  runId?: string | null | undefined;
}

/** Which rows: one scope (the core when not given) and one install (`''`, every install, when not given). */
export interface ScopeFilter {
  scope?: string | undefined;
  install?: string | undefined;
}

const num = (value: number | string | bigint | null): number | null => (value === null ? null : Number(value));

function decode(row: Selectable<AdminiumTranslationsTable>): TranslationRow {
  return {
    id: row.id,
    scope: row.scope,
    install: row.install,
    locale: row.locale,
    namespace: row.namespace,
    key: row.key,
    value: row.value,
    sourceText: row.sourceText,
    origin: (TRANSLATION_ORIGINS as readonly string[]).includes(row.origin) ? (row.origin as TranslationOrigin) : 'person',
    runId: row.runId,
    approvedBy: row.approvedBy,
    approvedAt: num(row.approvedAt),
    unusedSince: num(row.unusedSince),
    updatedBy: row.updatedBy,
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
  };
}

/** A package's version, 0 before its first word. */
export async function readScopeVersion(db: MetaExecutor, scope: string): Promise<number> {
  if (scope === DEFAULT_TRANSLATION_SCOPE) return readI18nVersion(db);
  const row = await db.selectFrom('adminium_translation_scopes').select(['version']).where('scope', '=', scope).executeTakeFirst();
  return row === undefined ? 0 : Number(row.version);
}

/** Moves one scope's version on; the core's is the settings counter every dashboard reads. */
export async function bumpScopeVersion(db: MetaExecutor, scope: string, at: number, updatedBy: string | null): Promise<number> {
  if (scope === DEFAULT_TRANSLATION_SCOPE) return bumpI18nVersion(db, at, updatedBy);
  const next = (await readScopeVersion(db, scope)) + 1;
  const res = await db.updateTable('adminium_translation_scopes').set({ version: next, updatedAt: at }).where('scope', '=', scope).executeTakeFirst();
  if (affected(res.numUpdatedRows) === 0) {
    await db.insertInto('adminium_translation_scopes').values({ scope, version: next, keptUntil: null, updatedAt: at }).execute();
  }
  return next;
}

export function translationsRepo(meta: MetaDb) {
  const { db } = meta;
  const scoped = (scope?: string | undefined): string => scope ?? DEFAULT_TRANSLATION_SCOPE;
  const installed = (install?: string | undefined): string => install ?? EVERY_INSTALL;
  const bumpAll = async (trx: MetaExecutor, scopes: Iterable<string>, at: number, by: string | null): Promise<void> => {
    for (const scope of new Set(scopes)) await bumpScopeVersion(trx, scope, at, by);
  };

  return {
    /**
     * Every override for one (locale, namespace) — the bundle read path.
     * Served by `ix_adminium_translations_scope_locale_ns`.
     */
    async listBundle(locale: string, namespace: string, opts: ScopeFilter = {}): Promise<TranslationRow[]> {
      const rows = await db
        .selectFrom('adminium_translations')
        .selectAll()
        .where('scope', '=', scoped(opts.scope))
        .where('install', '=', installed(opts.install))
        .where('locale', '=', locale)
        .where('namespace', '=', namespace)
        .orderBy('key', 'asc')
        .execute();
      return rows.map(decode);
    },

    /** Every override for one locale, across namespaces. */
    async listLocale(locale: string, opts: ScopeFilter = {}): Promise<TranslationRow[]> {
      const rows = await db
        .selectFrom('adminium_translations')
        .selectAll()
        .where('scope', '=', scoped(opts.scope))
        .where('install', '=', installed(opts.install))
        .where('locale', '=', locale)
        .orderBy('namespace', 'asc')
        .orderBy('key', 'asc')
        .execute();
      return rows.map(decode);
    },

    /**
     * Rows for an explicit key slice — the editor's page fetch. The key set
     * comes from an in-process search over the compiled bundles, so this
     * stays an `IN (…)` lookup and never a portable `LIKE '%q%'` scan over
     * a growing table.
     */
    async listKeys(locale: string, namespace: string, keys: readonly string[], opts: ScopeFilter = {}): Promise<TranslationRow[]> {
      if (keys.length === 0) return [];
      const rows = await db
        .selectFrom('adminium_translations')
        .selectAll()
        .where('scope', '=', scoped(opts.scope))
        .where('install', '=', installed(opts.install))
        .where('locale', '=', locale)
        .where('namespace', '=', namespace)
        .where('key', 'in', [...keys])
        .execute();
      return rows.map(decode);
    },

    async get(ref: TranslationKeyRef): Promise<TranslationRow | null> {
      const row = await db
        .selectFrom('adminium_translations')
        .selectAll()
        .where('scope', '=', scoped(ref.scope))
        .where('install', '=', installed(ref.install))
        .where('locale', '=', ref.locale)
        .where('namespace', '=', ref.namespace)
        .where('key', '=', ref.key)
        .executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    /**
     * Every word of one package: of one install (`''`, every install) or of
     * all of them when `install` is not given, and of one language or all.
     * What a package's counts and its editor are made from, in one read.
     */
    async listScope(scope: string, opts: { install?: string | undefined; locale?: string | undefined } = {}): Promise<TranslationRow[]> {
      let query = db.selectFrom('adminium_translations').selectAll().where('scope', '=', scope);
      if (opts.install !== undefined) query = query.where('install', '=', opts.install);
      if (opts.locale !== undefined) query = query.where('locale', '=', opts.locale);
      const rows = await query.orderBy('locale', 'asc').orderBy('namespace', 'asc').orderBy('key', 'asc').orderBy('install', 'asc').execute();
      return rows.map(decode);
    },

    /** Every word a fill run wrote that is still its own (a person's correction cleared it). */
    async listRun(runId: string): Promise<TranslationRow[]> {
      const rows = await db.selectFrom('adminium_translations').selectAll().where('runId', '=', runId).orderBy('namespace', 'asc').orderBy('key', 'asc').execute();
      return rows.map(decode);
    },

    /** Total override bytes for one locale over the given namespaces (budget). */
    async byteSize(locale: string, namespaces: readonly string[], opts: ScopeFilter = {}): Promise<number> {
      if (namespaces.length === 0) return 0;
      const rows = await db
        .selectFrom('adminium_translations')
        .select(['value'])
        .where('scope', '=', scoped(opts.scope))
        .where('install', '=', installed(opts.install))
        .where('locale', '=', locale)
        .where('namespace', 'in', [...namespaces])
        .execute();
      let total = 0;
      for (const row of rows) total += Buffer.byteLength(row.value, 'utf8');
      return total;
    },

    async upsert(input: UpsertTranslationInput, opts: { updatedBy?: string | null; at?: number } = {}): Promise<TranslationRow> {
      const rows = await this.upsertMany([input], opts);
      const row = rows[0];
      if (row === undefined) throw new Error('upsert produced no row');
      return row;
    },

    /**
     * Bulk upsert in ONE transaction with ONE version bump per scope. Chunking
     * is the caller's concern; this method writes whatever it is handed
     * atomically. A word written over another takes the new writer's origin
     * and run, and loses the old one's approval: an approval was of the words
     * that are no longer there.
     */
    async upsertMany(inputs: readonly UpsertTranslationInput[], opts: { updatedBy?: string | null; at?: number } = {}): Promise<TranslationRow[]> {
      if (inputs.length === 0) return [];
      const at = opts.at ?? Date.now();
      const updatedBy = opts.updatedBy ?? null;
      await meta.db.transaction().execute(async (trx) => {
        for (const input of inputs) {
          const scope = scoped(input.scope);
          const install = installed(input.install);
          const origin = input.origin ?? 'person';
          const runId = input.runId ?? null;
          const res = await trx
            .updateTable('adminium_translations')
            .set({ value: input.value, sourceText: input.sourceText ?? null, origin, runId, approvedBy: null, approvedAt: null, updatedBy, updatedAt: at })
            .where('scope', '=', scope)
            .where('install', '=', install)
            .where('locale', '=', input.locale)
            .where('namespace', '=', input.namespace)
            .where('key', '=', input.key)
            .executeTakeFirst();
          if (affected(res.numUpdatedRows) === 0) {
            await trx
              .insertInto('adminium_translations')
              .values({
                id: newId('trn'),
                scope,
                install,
                locale: input.locale,
                namespace: input.namespace,
                key: input.key,
                value: input.value,
                sourceText: input.sourceText ?? null,
                origin,
                runId,
                approvedBy: null,
                approvedAt: null,
                unusedSince: null,
                updatedBy,
                createdAt: at,
                updatedAt: at,
              })
              .execute();
          }
        }
        await bumpAll(trx, inputs.map((input) => scoped(input.scope)), at, updatedBy);
      });

      const out: TranslationRow[] = [];
      for (const input of inputs) {
        const row = await this.get(input);
        if (row !== null) out.push(row);
      }
      return out;
    },

    /**
     * Writes only the words that are not there yet — a fill job's write. A
     * word somebody wrote meanwhile, even in the same instant, stays and is
     * counted as skipped; nothing is overwritten and nothing fails. Each word
     * is its own statement, so a duplicate refuses that word alone (on
     * PostgreSQL a failed statement inside a transaction would end the whole
     * transaction). One version bump per scope, when anything was written.
     */
    async insertMissing(
      inputs: readonly UpsertTranslationInput[],
      opts: { updatedBy?: string | null; at?: number } = {},
    ): Promise<{ written: number; skipped: number }> {
      const at = opts.at ?? Date.now();
      const updatedBy = opts.updatedBy ?? null;
      const touched = new Set<string>();
      let written = 0;
      for (const input of inputs) {
        const scope = scoped(input.scope);
        try {
          await db
            .insertInto('adminium_translations')
            .values({
              id: newId('trn'),
              scope,
              install: installed(input.install),
              locale: input.locale,
              namespace: input.namespace,
              key: input.key,
              value: input.value,
              sourceText: input.sourceText ?? null,
              origin: input.origin ?? 'person',
              runId: input.runId ?? null,
              approvedBy: null,
              approvedAt: null,
              unusedSince: null,
              updatedBy,
              createdAt: at,
              updatedAt: at,
            })
            .execute();
          written += 1;
          touched.add(scope);
        } catch (error) {
          if (!isDuplicateKeyError(error)) throw error;
        }
      }
      if (touched.size > 0) await meta.db.transaction().execute((trx) => bumpAll(trx, touched, at, updatedBy));
      return { written, skipped: inputs.length - written };
    },

    /** Says drafted words are right. They keep their origin: an approved draft is still a draft somebody approved. */
    async approve(refs: readonly TranslationKeyRef[], opts: { approvedBy: string | null; at?: number }): Promise<number> {
      const at = opts.at ?? Date.now();
      let approved = 0;
      const touched = new Set<string>();
      await meta.db.transaction().execute(async (trx) => {
        for (const ref of refs) {
          const res = await trx
            .updateTable('adminium_translations')
            .set({ approvedBy: opts.approvedBy, approvedAt: at })
            .where('scope', '=', scoped(ref.scope))
            .where('install', '=', installed(ref.install))
            .where('locale', '=', ref.locale)
            .where('namespace', '=', ref.namespace)
            .where('key', '=', ref.key)
            .where('approvedAt', 'is', null)
            .executeTakeFirst();
          const n = affected(res.numUpdatedRows);
          approved += n;
          if (n > 0) touched.add(scoped(ref.scope));
        }
        await bumpAll(trx, touched, at, opts.approvedBy);
      });
      return approved;
    },

    /** Every word a run wrote and nobody approved, approved. */
    async approveRun(runId: string, opts: { approvedBy: string | null; at?: number }): Promise<number> {
      const at = opts.at ?? Date.now();
      let approved = 0;
      await meta.db.transaction().execute(async (trx) => {
        const scopes = await trx.selectFrom('adminium_translations').select('scope').distinct().where('runId', '=', runId).where('approvedAt', 'is', null).execute();
        const res = await trx.updateTable('adminium_translations').set({ approvedBy: opts.approvedBy, approvedAt: at }).where('runId', '=', runId).where('approvedAt', 'is', null).executeTakeFirst();
        approved = affected(res.numUpdatedRows);
        if (approved > 0) await bumpAll(trx, scopes.map((row) => row.scope), at, opts.approvedBy);
      });
      return approved;
    },

    /**
     * Says a model's drafts in one package, install and language are right:
     * the words named, the ones one run wrote, or all of them. Only a draft
     * nobody approved yet is touched; a person's word has nothing to approve.
     */
    async approveDrafts(
      which: { scope: string; install: string; locale: string; keys?: readonly { namespace: string; key: string }[] | undefined; runId?: string | undefined },
      opts: { approvedBy: string | null; at?: number },
    ): Promise<number> {
      const at = opts.at ?? Date.now();
      if (which.keys !== undefined && which.keys.length === 0) return 0;
      let approved = 0;
      await meta.db.transaction().execute(async (trx) => {
        const drafts = () =>
          trx
            .updateTable('adminium_translations')
            .set({ approvedBy: opts.approvedBy, approvedAt: at })
            .where('scope', '=', which.scope)
            .where('install', '=', which.install)
            .where('locale', '=', which.locale)
            .where('origin', '=', 'ai')
            .where('approvedAt', 'is', null);
        if (which.keys === undefined) {
          const query = which.runId === undefined ? drafts() : drafts().where('runId', '=', which.runId);
          approved = affected((await query.executeTakeFirst()).numUpdatedRows);
        } else {
          for (const ref of which.keys) approved += affected((await drafts().where('namespace', '=', ref.namespace).where('key', '=', ref.key).executeTakeFirst()).numUpdatedRows);
        }
        if (approved > 0) await bumpScopeVersion(trx, which.scope, at, opts.approvedBy);
      });
      return approved;
    },

    /**
     * Says an edit still fits English that changed under it: the English it
     * is held against becomes `sourceText`, and the edit, its writer and its
     * approval stay as they are. False when there is no such edit.
     */
    async confirmSource(ref: TranslationKeyRef, sourceText: string, opts: { updatedBy?: string | null; at?: number } = {}): Promise<boolean> {
      const at = opts.at ?? Date.now();
      let changed = 0;
      await meta.db.transaction().execute(async (trx) => {
        const res = await trx
          .updateTable('adminium_translations')
          .set({ sourceText })
          .where('scope', '=', scoped(ref.scope))
          .where('install', '=', installed(ref.install))
          .where('locale', '=', ref.locale)
          .where('namespace', '=', ref.namespace)
          .where('key', '=', ref.key)
          .executeTakeFirst();
        changed = affected(res.numUpdatedRows);
        if (changed > 0) await bumpScopeVersion(trx, scoped(ref.scope), at, opts.updatedBy ?? null);
      });
      return changed > 0;
    },

    /**
     * Copies one install's own words to every install of the package, in one
     * language or all: each copy keeps its writer, run, approval and the
     * English it was written against. A copy, never a move: the install keeps
     * its words, and another install's own words still win over the copies.
     * Words the package no longer uses are not copied. `word` copies that
     * one word alone (with `locale`). `dryRun` writes
     * nothing and answers what a copy would: the words, and how many
     * every-install words they would replace, in all and per language.
     */
    async copyToEveryInstall(
      scope: string,
      from: string,
      opts: { locale?: string | undefined; word?: { namespace: string; key: string } | undefined; updatedBy?: string | null; at?: number; dryRun?: boolean } = {},
    ): Promise<{ copied: number; replaced: number; languages: { locale: string; words: number; replaces: number }[] }> {
      if (from === EVERY_INSTALL) throw new RangeError('Words for every install are already every install’s.');
      const at = opts.at ?? Date.now();
      const updatedBy = opts.updatedBy ?? null;
      const word = opts.word;
      if (word !== undefined && opts.locale === undefined) throw new RangeError('One word is copied in one language: name it.');
      const own = (await this.listScope(scope, { install: from, locale: opts.locale })).filter(
        (row) => row.unusedSince === null && (word === undefined || (row.namespace === word.namespace && row.key === word.key)),
      );
      const every = await this.listScope(scope, { install: EVERY_INSTALL, locale: opts.locale });
      const held = new Set(every.map((row) => `${row.locale}\u0000${row.namespace}\u0000${row.key}`));
      const byLocale = new Map<string, { words: number; replaces: number }>();
      for (const row of own) {
        const tally = byLocale.get(row.locale) ?? { words: 0, replaces: 0 };
        tally.words += 1;
        if (held.has(`${row.locale}\u0000${row.namespace}\u0000${row.key}`)) tally.replaces += 1;
        byLocale.set(row.locale, tally);
      }
      const languages = [...byLocale.entries()].map(([locale, tally]) => ({ locale, ...tally })).sort((a, b) => a.locale.localeCompare(b.locale));
      const replaced = languages.reduce((sum, one) => sum + one.replaces, 0);
      if (opts.dryRun === true || own.length === 0) return { copied: own.length, replaced, languages };
      await meta.db.transaction().execute(async (trx) => {
        for (const row of own) {
          const values = {
            value: row.value,
            sourceText: row.sourceText,
            origin: row.origin,
            runId: row.runId,
            approvedBy: row.approvedBy,
            approvedAt: row.approvedAt,
            unusedSince: null,
            updatedBy,
            updatedAt: at,
          };
          const res = await trx
            .updateTable('adminium_translations')
            .set(values)
            .where('scope', '=', scope)
            .where('install', '=', EVERY_INSTALL)
            .where('locale', '=', row.locale)
            .where('namespace', '=', row.namespace)
            .where('key', '=', row.key)
            .executeTakeFirst();
          if (affected(res.numUpdatedRows) === 0) {
            await trx
              .insertInto('adminium_translations')
              .values({ id: newId('trn'), scope, install: EVERY_INSTALL, locale: row.locale, namespace: row.namespace, key: row.key, ...values, createdAt: at })
              .execute();
          }
        }
        await bumpScopeVersion(trx, scope, at, updatedBy);
      });
      return { copied: own.length, replaced, languages };
    },

    /**
     * Undoes a run: deletes every word it wrote that is still its own. A word a
     * person corrected since carries no run any more and stays.
     */
    async removeRun(runId: string, opts: { updatedBy?: string | null; at?: number } = {}): Promise<number> {
      const at = opts.at ?? Date.now();
      let deleted = 0;
      await meta.db.transaction().execute(async (trx) => {
        const scopes = await trx.selectFrom('adminium_translations').select('scope').distinct().where('runId', '=', runId).execute();
        const res = await trx.deleteFrom('adminium_translations').where('runId', '=', runId).executeTakeFirst();
        deleted = affected(res.numDeletedRows);
        if (deleted > 0) await bumpAll(trx, scopes.map((row) => row.scope), at, opts.updatedBy ?? null);
      });
      return deleted;
    },

    /**
     * Undoes a fill run as a person asks it: deletes the words it wrote that
     * nobody approved and nobody changed. An approved draft stays (approving
     * is a person's act), and so does a word a person corrected since (it
     * carries no run any more). Answers what went and how many approved
     * drafts stayed; the corrected words are the caller's to count, by the
     * keys the run wrote.
     */
    async undoRun(runId: string, opts: { updatedBy?: string | null; at?: number } = {}): Promise<{ removed: number; approvedKept: number }> {
      const at = opts.at ?? Date.now();
      let removed = 0;
      let approvedKept = 0;
      await meta.db.transaction().execute(async (trx) => {
        const scopes = await trx.selectFrom('adminium_translations').select('scope').distinct().where('runId', '=', runId).where('approvedAt', 'is', null).execute();
        const res = await trx.deleteFrom('adminium_translations').where('runId', '=', runId).where('approvedAt', 'is', null).executeTakeFirst();
        removed = affected(res.numDeletedRows);
        const kept = await trx.selectFrom('adminium_translations').select((eb) => eb.fn.countAll().as('n')).where('runId', '=', runId).executeTakeFirst();
        approvedKept = Number(kept?.n ?? 0);
        if (removed > 0) await bumpAll(trx, scopes.map((row) => row.scope), at, opts.updatedBy ?? null);
      });
      return { removed, approvedKept };
    },

    /**
     * Reset to built-in — a hard DELETE, never an empty-string write. An
     * empty string is the third state ("render nothing"), which is a
     * different intent entirely.
     */
    async remove(ref: TranslationKeyRef, opts: { updatedBy?: string | null; at?: number } = {}): Promise<boolean> {
      const at = opts.at ?? Date.now();
      let deleted = 0;
      await meta.db.transaction().execute(async (trx) => {
        const res = await trx
          .deleteFrom('adminium_translations')
          .where('scope', '=', scoped(ref.scope))
          .where('install', '=', installed(ref.install))
          .where('locale', '=', ref.locale)
          .where('namespace', '=', ref.namespace)
          .where('key', '=', ref.key)
          .executeTakeFirst();
        deleted = affected(res.numDeletedRows);
        if (deleted > 0) await bumpScopeVersion(trx, scoped(ref.scope), at, opts.updatedBy ?? null);
      });
      return deleted > 0;
    },

    /** Drop every override for a locale, in every scope — used when a locale is deleted. */
    async removeLocale(locale: string, opts: { updatedBy?: string | null; at?: number } = {}): Promise<number> {
      const at = opts.at ?? Date.now();
      let deleted = 0;
      await meta.db.transaction().execute(async (trx) => {
        const scopes = await trx.selectFrom('adminium_translations').select('scope').distinct().where('locale', '=', locale).execute();
        const res = await trx.deleteFrom('adminium_translations').where('locale', '=', locale).executeTakeFirst();
        deleted = affected(res.numDeletedRows);
        if (deleted > 0) await bumpAll(trx, scopes.map((row) => row.scope), at, opts.updatedBy ?? null);
      });
      return deleted;
    },

    /**
     * After an update of a package: its words for keys it no longer has are
     * marked unused from `at` (once — a later update does not restart the
     * clock), and words for keys it has again lose the mark. `keys` holds
     * `namespace` → the keys the package now ships. A namespace missing from
     * `keys` is a part the package no longer has: every word in it is unused.
     */
    async markUnused(scope: string, keys: ReadonlyMap<string, ReadonlySet<string>>, at: number): Promise<{ marked: number; restored: number }> {
      const rows = await db.selectFrom('adminium_translations').select(['id', 'namespace', 'key', 'unusedSince']).where('scope', '=', scope).execute();
      const mark: string[] = [];
      const restore: string[] = [];
      for (const row of rows) {
        const used = keys.get(row.namespace)?.has(row.key) === true;
        if (!used && row.unusedSince === null) mark.push(row.id);
        if (used && row.unusedSince !== null) restore.push(row.id);
      }
      await meta.db.transaction().execute(async (trx) => {
        for (let i = 0; i < mark.length; i += 500) await trx.updateTable('adminium_translations').set({ unusedSince: at }).where('id', 'in', mark.slice(i, i + 500)).execute();
        for (let i = 0; i < restore.length; i += 500) await trx.updateTable('adminium_translations').set({ unusedSince: null }).where('id', 'in', restore.slice(i, i + 500)).execute();
      });
      return { marked: mark.length, restored: restore.length };
    },

    /**
     * A package's words are kept until `until` (its last install went), or for
     * good again (`null`: it was installed again). Only the LAST install's
     * removal sets it, and any install clears it; the caller knows which.
     */
    async keepScopeUntil(scope: string, until: number | null, at: number = Date.now()): Promise<void> {
      const res = await db.updateTable('adminium_translation_scopes').set({ keptUntil: until, updatedAt: at }).where('scope', '=', scope).executeTakeFirst();
      if (affected(res.numUpdatedRows) === 0) {
        await db.insertInto('adminium_translation_scopes').values({ scope, version: 0, keptUntil: until, updatedAt: at }).execute();
      }
    },

    /** The time a package's words are kept until, or null when they are kept for good. */
    async keptUntil(scope: string): Promise<number | null> {
      const row = await db.selectFrom('adminium_translation_scopes').select(['keptUntil']).where('scope', '=', scope).executeTakeFirst();
      return row === undefined ? null : num(row.keptUntil);
    },

    /**
     * Starts and stops each package's keeping clock from what is installed
     * now — the nightly sweep's first step. An app or add-on with words and no
     * install starts its {@link UNINSTALLED_KEEP_DAYS} (once: a running clock
     * is left alone); one installed again stops it. This sees every way a
     * package can go — its last install removed, or an archive restored without
     * it — and an install of one of several never starts it. Skins and the
     * legal kit are not installs and are never judged here.
     */
    async settleKeeping(installed: ReadonlySet<string>, at: number): Promise<{ started: number; stopped: number }> {
      const withWords = await db.selectFrom('adminium_translations').select('scope').distinct().execute();
      const kept = await db.selectFrom('adminium_translation_scopes').select(['scope', 'keptUntil']).execute();
      const keptUntil = new Map(kept.map((row) => [row.scope, num(row.keptUntil)]));
      let started = 0;
      let stopped = 0;
      for (const scope of new Set([...withWords.map((row) => row.scope), ...keptUntil.keys()])) {
        const parsed = parseTranslationScope(scope);
        if (parsed === null || (parsed.kind !== 'app' && parsed.kind !== 'addon')) continue;
        const until = keptUntil.get(scope) ?? null;
        if (installed.has(scope)) {
          if (until !== null) {
            await this.keepScopeUntil(scope, null, at);
            stopped += 1;
          }
        } else if (until === null) {
          await this.keepScopeUntil(scope, at + UNINSTALLED_KEEP_DAYS * DAY_MS, at);
          started += 1;
        }
      }
      return { started, stopped };
    },

    /**
     * The nightly sweep: words unused for {@link UNUSED_KEEP_DAYS}, and the
     * words of packages whose keeping time ran out (their last install went
     * {@link UNINSTALLED_KEEP_DAYS} ago, or an archive was restored without
     * them and the time was set then). The core's words are never swept this
     * way: the core is always installed and its unused keys keep no mark.
     */
    async gc(at: number): Promise<{ unused: number; uninstalled: number }> {
      const before = at - UNUSED_KEEP_DAYS * DAY_MS;
      const ended = await db.selectFrom('adminium_translation_scopes').select(['scope']).where('keptUntil', 'is not', null).where('keptUntil', '<=', at).execute();
      let unused = 0;
      let uninstalled = 0;
      await meta.db.transaction().execute(async (trx) => {
        const stale = await trx.selectFrom('adminium_translations').select('scope').distinct().where('unusedSince', 'is not', null).where('unusedSince', '<=', before).execute();
        const res = await trx.deleteFrom('adminium_translations').where('unusedSince', 'is not', null).where('unusedSince', '<=', before).executeTakeFirst();
        unused = affected(res.numDeletedRows);
        for (const { scope } of ended) {
          if (scope === DEFAULT_TRANSLATION_SCOPE) continue;
          const gone = await trx.deleteFrom('adminium_translations').where('scope', '=', scope).executeTakeFirst();
          uninstalled += affected(gone.numDeletedRows);
          await trx.deleteFrom('adminium_translation_runs').where('scope', '=', scope).execute();
          await trx.deleteFrom('adminium_translation_scopes').where('scope', '=', scope).execute();
        }
        const endedScopes = new Set(ended.map((row) => row.scope));
        await bumpAll(trx, stale.map((row) => row.scope).filter((scope) => !endedScopes.has(scope)), at, null);
      });
      return { unused, uninstalled };
    },

    /**
     * The bytes of every stored word, in every scope and language: what the
     * instance-wide cap is measured against. Counted by the database, in bytes
     * (UTF-8) rather than characters, so the sum matches `byteSize`'s.
     */
    async totalByteSize(): Promise<number> {
      const bytes = meta.dialect === 'sqlite' ? sql<number>`length(cast(value as blob))` : sql<number>`octet_length(value)`;
      const row = await db
        .selectFrom('adminium_translations')
        .select(sql<number | string | null>`coalesce(sum(${bytes}), 0)`.as('n'))
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** Override counts per locale — the manifest's `overrideCount`. */
    async countsByLocale(opts: ScopeFilter = {}): Promise<Map<string, number>> {
      const rows = await db
        .selectFrom('adminium_translations')
        .select(['locale'])
        .where('scope', '=', scoped(opts.scope))
        .where('install', '=', installed(opts.install))
        .execute();
      const counts = new Map<string, number>();
      for (const row of rows) counts.set(row.locale, (counts.get(row.locale) ?? 0) + 1);
      return counts;
    },
  };
}
