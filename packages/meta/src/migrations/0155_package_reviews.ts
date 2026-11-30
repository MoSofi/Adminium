// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0155 — package reviews: the server's operator's verdict on a package
 * nobody vouches for, bound to its bytes.
 *
 * One row per package's bytes as they were told to the operator: its kind,
 * key, version and `sha512-<base64>` of the tarball. A package that needs a
 * verdict is served only while a row with ITS sha512 says `passed`, so a
 * verdict never covers other bytes under the same key and version.
 *
 * Never archived and never restored: a verdict is this server's operator's
 * word, never a file's.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export const PACKAGE_REVIEW_KIND_WIDTH = 16;
export const PACKAGE_REVIEW_KEY_WIDTH = 80;
export const PACKAGE_REVIEW_VERSION_WIDTH = 64;
/** `sha512-` and 88 characters of base64: 95. Room to spare for a longer form. */
export const PACKAGE_REVIEW_SHA_WIDTH = 120;
export const PACKAGE_REVIEW_STATE_WIDTH = 16;
export const PACKAGE_REVIEW_SOURCE_WIDTH = 16;
/** The operator's words on a refusal, shown to the instance's admins. */
export const PACKAGE_REVIEW_REASON_MAX = 500;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const reviews = metaTable('package_reviews');
  await db.schema
    .createTable(reviews)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('kind', c.str(PACKAGE_REVIEW_KIND_WIDTH), (col) => col.notNull())
    .addColumn('package_key', c.str(PACKAGE_REVIEW_KEY_WIDTH), (col) => col.notNull())
    .addColumn('version', c.str(PACKAGE_REVIEW_VERSION_WIDTH), (col) => col.notNull())
    .addColumn('sha512', c.str(PACKAGE_REVIEW_SHA_WIDTH), (col) => col.notNull())
    .addColumn('state', c.str(PACKAGE_REVIEW_STATE_WIDTH), (col) => col.notNull())
    .addColumn('source', c.str(PACKAGE_REVIEW_SOURCE_WIDTH), (col) => col.notNull())
    .addColumn('reason', c.text)
    .addColumn('uploaded_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('decided_at', c.ts)
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_package_reviews_pkg', reviews, ['package_key', 'version']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_package_reviews_created', reviews, ['created_at']);
}
