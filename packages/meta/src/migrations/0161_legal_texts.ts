// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0161 — the legal texts an app's customers read: the legal notice, the
 * privacy notice, the terms and the withdrawal information, written in Studio
 * and kept as locked, numbered versions.
 *
 * ─── WHOSE TEXTS: A SCOPE ─────────────────────────────────────────────────
 * Each install of an app is its own business on a server that runs one app
 * for several (a shop per database), so texts are kept per install. Beside
 * them the server keeps a set of its own (`scope = 'server'`) that an install
 * may follow for the legal notice and the privacy notice; terms and the
 * withdrawal information are always the install's own (a shop's terms are
 * not a hotel's). A scope is never null — `'server'` or the install's id —
 * so one number per scope is held by a plain unique index on every engine.
 *
 * `adminium_legal_sources` is one row per scope. For an install it holds the
 * install's id (the link), its app key, its address (`shop`, `shop~b`) and
 * its database, and the business identity the install's customers read.
 * Uninstalling never takes texts away: the link is set null and the row keeps
 * the rest, so an order kept in the app's database still names a version that
 * is there. A scope whose link is null is never served again; a later install
 * of the same app starts its own, empty.
 *
 * ─── DRAFTS AND VERSIONS ──────────────────────────────────────────────────
 * `adminium_legal_drafts` is the text being written, one per scope and kind,
 * with the install's "use this server's text" switch for that kind.
 *
 * `adminium_legal_versions` is a published set: ONE number per scope, gapless
 * (`UNIQUE(scope, number)`; a publish takes the highest and one more in one
 * transaction and tries again when another publish took that number first).
 * A version holds every kind the scope has text for, in
 * `adminium_legal_texts` (one row per version and kind), so an order needs
 * one number. A text copied from the server's set names the server version it
 * came from. Versions and their texts are written once and never changed or
 * deleted: no foreign key cascades into them, and the repo has no update.
 *
 * Text bodies are `c.text`: `longtext` on MySQL, `text` elsewhere.
 *
 * ─── AN APP'S EARLIER TEXTS, COPIED ONCE ──────────────────────────────────
 * `adminium_legal_imports` is one row per install whose app said where an
 * earlier version kept its texts (`legal.import`): whether the copy is done,
 * and when it last failed and why. No row (or a failed one) is tried again on
 * the next install or update; a done one never. The versions it made carry
 * `cause = 'import'`, with the numbers, dates and publisher they had.
 *
 * ─── A PRODUCER'S DAILY CAP ───────────────────────────────────────────────
 * `adminium_outbox_day_counts` counts, per install, kind and day on the
 * venue's clock, the messages a capped producer (`dailyCap`) let go: a
 * receipt anyone may ask for by typing an address is sent so many times a
 * day at most, and the rest wait for a person to release them.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

/** A scope: `'server'` or an install's id. */
export const LEGAL_SCOPE_WIDTH = 64;
/** A kind of legal text: `legal_notice`, `privacy`, `terms`, `withdrawal_info` (and since rc.16 `accessibility`). */
export const LEGAL_KIND_WIDTH = 32;
/** An app's key. */
export const LEGAL_APP_KEY_WIDTH = 80;
/** An install's address: an 80-character key, `~` and a 32-character slug, with room to spare. */
export const LEGAL_ADDRESS_WIDTH = 120;
/** A person's name as it was when they wrote or published. */
export const LEGAL_PERSON_NAME_WIDTH = 200;
/** Why a version was made: `publish`, `server`, `follow` or `import`. */
export const LEGAL_CAUSE_WIDTH = 16;
/** An import's source (`settings`, `versions`), state (`done`, `failed`) and outcome (`published`, `drafts`, `nothing`). */
export const LEGAL_IMPORT_WORD_WIDTH = 16;
/** Why an import failed, cut to fit. */
export const LEGAL_IMPORT_ERROR_WIDTH = 500;
/** An outbox kind (the manifest allows 40). */
export const OUTBOX_DAY_KIND_WIDTH = 40;
/** A day on the venue's clock, `YYYY-MM-DD`. */
export const OUTBOX_DAY_WIDTH = 10;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const sources = metaTable('legal_sources');
  await db.schema
    .createTable(sources)
    .ifNotExists()
    .addColumn('scope', c.str(LEGAL_SCOPE_WIDTH), (col) => col.primaryKey())
    .addColumn('install_id', c.id)
    .addColumn('app_key', c.str(LEGAL_APP_KEY_WIDTH))
    .addColumn('address', c.str(LEGAL_ADDRESS_WIDTH))
    .addColumn('connection_id', c.str(LEGAL_SCOPE_WIDTH))
    .addColumn('identity', c.json)
    .addColumn('identity_updated_at', c.ts)
    .addColumn('identity_updated_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    // Uninstalling keeps the scope: its link goes, its versions stay.
    .addForeignKeyConstraint('fk_adminium_legal_sources_install', ['install_id'], metaTable('manifests'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  // One scope per install; a null link (an uninstalled scope, the server's) repeats freely on every engine.
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_legal_sources_install', sources, ['install_id'], { unique: true });

  const drafts = metaTable('legal_drafts');
  await db.schema
    .createTable(drafts)
    .ifNotExists()
    .addColumn('scope', c.str(LEGAL_SCOPE_WIDTH), (col) => col.notNull())
    .addColumn('kind', c.str(LEGAL_KIND_WIDTH), (col) => col.notNull())
    .addColumn('body', c.text)
    .addColumn('follows_server', c.bool, (col) => col.notNull().defaultTo(c.boolDefault(false)))
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addColumn('updated_by', c.id)
    .addColumn('updated_by_name', c.str(LEGAL_PERSON_NAME_WIDTH))
    .addPrimaryKeyConstraint('pk_adminium_legal_drafts', ['scope', 'kind'])
    .addForeignKeyConstraint('fk_adminium_legal_drafts_scope', ['scope'], sources, ['scope'])
    .execute();

  const versions = metaTable('legal_versions');
  await db.schema
    .createTable(versions)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('scope', c.str(LEGAL_SCOPE_WIDTH), (col) => col.notNull())
    .addColumn('number', c.int, (col) => col.notNull())
    .addColumn('cause', c.str(LEGAL_CAUSE_WIDTH), (col) => col.notNull())
    .addColumn('published_at', c.ts, (col) => col.notNull())
    // Who published, as they were: no foreign key, so a locked row is never rewritten when an account goes.
    .addColumn('published_by', c.id)
    .addColumn('published_by_name', c.str(LEGAL_PERSON_NAME_WIDTH))
    .addForeignKeyConstraint('fk_adminium_legal_versions_scope', ['scope'], sources, ['scope'])
    .addUniqueConstraint('uq_adminium_legal_versions_number', ['scope', 'number'])
    .execute();

  const texts = metaTable('legal_texts');
  await db.schema
    .createTable(texts)
    .ifNotExists()
    .addColumn('version_id', c.id, (col) => col.notNull())
    .addColumn('kind', c.str(LEGAL_KIND_WIDTH), (col) => col.notNull())
    .addColumn('body', c.text, (col) => col.notNull())
    .addColumn('from_server_number', c.int)
    .addPrimaryKeyConstraint('pk_adminium_legal_texts', ['version_id', 'kind'])
    .addForeignKeyConstraint('fk_adminium_legal_texts_version', ['version_id'], versions, ['id'])
    .execute();

  await db.schema
    .createTable(metaTable('legal_imports'))
    .ifNotExists()
    .addColumn('install_id', c.id, (col) => col.primaryKey())
    .addColumn('source', c.str(LEGAL_IMPORT_WORD_WIDTH), (col) => col.notNull())
    .addColumn('state', c.str(LEGAL_IMPORT_WORD_WIDTH), (col) => col.notNull())
    .addColumn('outcome', c.str(LEGAL_IMPORT_WORD_WIDTH))
    .addColumn('versions', c.int, (col) => col.notNull().defaultTo(0))
    .addColumn('error', c.str(LEGAL_IMPORT_ERROR_WIDTH))
    .addColumn('tried_at', c.ts, (col) => col.notNull())
    .addColumn('done_at', c.ts)
    // An uninstalled install is never imported into again: its marker goes with it.
    .addForeignKeyConstraint('fk_adminium_legal_imports_install', ['install_id'], metaTable('manifests'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();

  await db.schema
    .createTable(metaTable('outbox_day_counts'))
    .ifNotExists()
    .addColumn('manifest_id', c.id, (col) => col.notNull())
    .addColumn('kind', c.str(OUTBOX_DAY_KIND_WIDTH), (col) => col.notNull())
    .addColumn('day', c.str(OUTBOX_DAY_WIDTH), (col) => col.notNull())
    .addColumn('amount', c.int, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_outbox_day_counts', ['manifest_id', 'kind', 'day'])
    .addForeignKeyConstraint('fk_adminium_outbox_day_counts_install', ['manifest_id'], metaTable('manifests'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
}
