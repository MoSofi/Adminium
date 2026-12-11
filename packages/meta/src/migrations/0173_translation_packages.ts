// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0173 — the words of every package, not only the core's.
 *
 * `adminium_translations` held the core's edits only (`scope` was always
 * `workspace`). From this wave it holds an app's, an add-on's, a skin's and
 * the legal kit's too, and keeps where each word came from.
 *
 * ─── THE COLUMNS GROW ─────────────────────────────────────────────────────
 * - `scope` 16 → {@link TRANSLATION_SCOPE_MAX}: a kind and a package key
 *   (`addon:` and an 80-character key is 86).
 * - `namespace` 16 → {@link TRANSLATION_NAMESPACE_MAX}: a package's parts
 *   (`staff`, `customer`, `shared`, `manifest`), a skin's `skin`.
 *
 * On MySQL `MODIFY COLUMN` restates the whole column, so the `NOT NULL` and
 * the `DEFAULT 'workspace'` are said again, or MySQL drops them without a
 * word. PostgreSQL changes the type only. SQLite's are `text` already.
 *
 * ─── NEW COLUMNS ──────────────────────────────────────────────────────────
 * - `install`: the install a word belongs to, by its grant key (`shop` or
 *   `shop~b`, as 0160 named texts). `''` is every install of the package and
 *   every core word. An app installed for several businesses keeps each one's
 *   words; a word read goes install → every install → shipped.
 * - `origin`: who wrote the word — `person`, `ai`, `import`, `accepted` (a
 *   word sent back and taken into a release) or `instance` (a saved app's
 *   words, applied at its install). Every row there before this wave was
 *   typed or imported by a person, and reads `person`.
 * - `run_id`: the fill run that wrote it, so a run can be undone without
 *   taking a person's later correction with it. Indexed.
 * - `approved_by`, `approved_at`: who said a drafted word is right. Approving
 *   keeps `origin`; a draft someone approved is still a draft they approved.
 * - `unused_since`: when an update of the package stopped using the key. A
 *   word unused for 90 days goes in the nightly sweep.
 *
 * ─── THE UNIQUE KEY ───────────────────────────────────────────────────────
 * (scope, install, locale, namespace, key): 96 + 120 + 35 + 64 + 120 = 435
 * characters, 1,740 bytes in utf8mb4, under InnoDB's 3,072.
 *
 * ─── NEW TABLES ───────────────────────────────────────────────────────────
 * - `adminium_translation_runs`: one fill of one language of one package by a
 *   model — what it may spend, what it spent, how it ended.
 * - `adminium_translation_scopes`: per package, the version its words are at
 *   (a browser caches a package's words by it, and an edit of one package
 *   leaves every other's cache alone) and `kept_until`, written when its last
 *   install goes: its words are kept that long for a reinstall, then swept.
 *   The core's version stays where it was, `i18n.version` in the settings,
 *   which every running dashboard already reads.
 *
 * Every step asks first: MySQL keeps what a stopped run did, and the next run
 * finishes it rather than failing on the first statement.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, indexExists } from './probe.js';

/** `addon:` and an 80-character package key, with room. */
export const TRANSLATION_SCOPE_MAX = 96;
/** A grant key: an 80-character app key, `~` and a 32-character slug, with room (0160's width). */
export const TRANSLATION_INSTALL_MAX = 120;
/** A core namespace or a package's part. */
export const TRANSLATION_NAMESPACE_MAX = 64;

const OLD_UNIQUE = 'uq_adminium_translations_scope_locale_ns_key';
const NEW_UNIQUE = 'uq_adminium_translations_scope_install_locale_ns_key';
const RUN_INDEX = 'ix_adminium_translations_run';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('translations');

  // ── widen ─────────────────────────────────────────────────────────────────
  if (c.dialect === 'mysql') {
    await db.schema.alterTable(table).modifyColumn('scope', c.str(TRANSLATION_SCOPE_MAX), (col) => col.notNull().defaultTo('workspace')).execute();
    await db.schema.alterTable(table).modifyColumn('namespace', c.str(TRANSLATION_NAMESPACE_MAX), (col) => col.notNull()).execute();
  } else if (c.dialect === 'postgres') {
    await db.schema.alterTable(table).alterColumn('scope', (col) => col.setDataType(c.str(TRANSLATION_SCOPE_MAX))).execute();
    await db.schema.alterTable(table).alterColumn('namespace', (col) => col.setDataType(c.str(TRANSLATION_NAMESPACE_MAX))).execute();
  }

  // ── new columns ───────────────────────────────────────────────────────────
  const add = async (column: string, build: (alter: ReturnType<typeof db.schema.alterTable>) => { execute(): Promise<void> }): Promise<void> => {
    if (!(await columnExists(db, c.dialect, table, column))) await build(db.schema.alterTable(table)).execute();
  };
  await add('install', (alter) => alter.addColumn('install', c.str(TRANSLATION_INSTALL_MAX), (col) => col.notNull().defaultTo('')));
  await add('origin', (alter) => alter.addColumn('origin', c.str(16), (col) => col.notNull().defaultTo('person')));
  await add('run_id', (alter) => alter.addColumn('run_id', c.id));
  await add('approved_by', (alter) => alter.addColumn('approved_by', c.id));
  await add('approved_at', (alter) => alter.addColumn('approved_at', c.ts));
  await add('unused_since', (alter) => alter.addColumn('unused_since', c.ts));

  // ── the unique key, with the install ──────────────────────────────────────
  if (!(await indexExists(db, c.dialect, table, NEW_UNIQUE))) {
    await db.schema.createIndex(NEW_UNIQUE).on(table).columns(['scope', 'install', 'locale', 'namespace', 'key']).unique().execute();
  }
  if (await indexExists(db, c.dialect, table, OLD_UNIQUE)) {
    const drop = db.schema.dropIndex(OLD_UNIQUE);
    await (c.dialect === 'mysql' ? drop.on(table) : drop).execute();
  }
  if (!(await indexExists(db, c.dialect, table, RUN_INDEX))) {
    await db.schema.createIndex(RUN_INDEX).on(table).columns(['run_id']).execute();
  }

  // ── the fill runs ─────────────────────────────────────────────────────────
  await db.schema
    .createTable(metaTable('translation_runs'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('scope', c.str(TRANSLATION_SCOPE_MAX), (col) => col.notNull())
    .addColumn('install', c.str(TRANSLATION_INSTALL_MAX), (col) => col.notNull().defaultTo(''))
    .addColumn('locale', c.str(35), (col) => col.notNull())
    .addColumn('connection_id', c.id)
    .addColumn('model', c.str(120))
    // Tokens: the most the run may spend, what it holds back for the call in flight, what it spent.
    .addColumn('cap_tokens', c.bigint, (col) => col.notNull().defaultTo(0))
    .addColumn('reserved_tokens', c.bigint, (col) => col.notNull().defaultTo(0))
    .addColumn('spent_in', c.bigint, (col) => col.notNull().defaultTo(0))
    .addColumn('spent_out', c.bigint, (col) => col.notNull().defaultTo(0))
    .addColumn('status', c.str(16), (col) => col.notNull().defaultTo('queued'))
    .addColumn('failed_keys', c.json)
    .addColumn('started_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addColumn('finished_at', c.ts)
    .execute();
  if (!(await indexExists(db, c.dialect, metaTable('translation_runs'), 'ix_adminium_translation_runs_scope_locale'))) {
    await db.schema.createIndex('ix_adminium_translation_runs_scope_locale').on(metaTable('translation_runs')).columns(['scope', 'install', 'locale']).execute();
  }

  // ── each package's version and keeping time ───────────────────────────────
  await db.schema
    .createTable(metaTable('translation_scopes'))
    .ifNotExists()
    .addColumn('scope', c.str(TRANSLATION_SCOPE_MAX), (col) => col.primaryKey())
    .addColumn('version', c.bigint, (col) => col.notNull().defaultTo(0))
    .addColumn('kept_until', c.ts)
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .execute();
}
