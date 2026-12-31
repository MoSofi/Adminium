// SPDX-License-Identifier: MIT
/**
 * Wave 0297 — the number an original is being made under.
 *
 * Whether another document has a number is asked, then the files are written,
 * then the original is: two servers that make two originals at once would both
 * have asked before either was written. `adminium_original_numbers` holds a
 * number while its original is made: `claim_key`, the digest of the number and
 * of the tables that share one series, is the PRIMARY KEY, so one of the two
 * waits. `holder` is the digest of the row it is made of, which takes up its
 * own number again at once after a server stopped; `token` is this one hold:
 * whoever began under one that was given back since can't write under the next.
 * `made_at` is when it began, and one left behind is taken over by another row
 * after a while. The entry
 * goes with the statement that writes the original, or when the making
 * fails.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('original_numbers'))
    .ifNotExists()
    .addColumn('claim_key', c.str(64), (col) => col.primaryKey())
    .addColumn('holder', c.str(64), (col) => col.notNull())
    .addColumn('token', c.str(64), (col) => col.notNull())
    .addColumn('made_at', c.ts, (col) => col.notNull())
    .execute();
}
