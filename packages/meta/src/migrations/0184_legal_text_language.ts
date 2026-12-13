// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0183 — the language a legal text is written in.
 *
 * A business writes its legal notice in its own language (a German Impressum)
 * while its customers may read the page in another, so a customer side says
 * which language the text is in and marks it up as that language. One
 * nullable column, `language` (a BCP 47 tag such as `de-DE`), on
 * `legal_drafts` (what the owner picks while writing) and on `legal_texts`
 * (what a version was published with; written once, like the body). Null on
 * every row written before this wave, and on a text the owner gave no
 * language: the server's default language stands in when it is read.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

/** The longest language tag kept (`zh-Hant-TW` and the like, with room). */
export const LEGAL_LANGUAGE_WIDTH = 35;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  for (const name of ['legal_drafts', 'legal_texts']) {
    const table = metaTable(name);
    if (!(await columnExists(db, c.dialect, table, 'language'))) await db.schema.alterTable(table).addColumn('language', c.str(LEGAL_LANGUAGE_WIDTH)).execute();
  }
}
