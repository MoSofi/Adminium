// SPDX-License-Identifier: MIT
/**
 * Wave 0296 — the file for programs beside an original.
 *
 * `documents.xml_file_id`: the XML of an e-invoice, a file of its own beside
 * the PDF and the HTML. Null for every ordinary document and every one from
 * before this wave. Emptied with its file, as the other two are: SQLite takes
 * the reference only inside ADD COLUMN, the other two only as a constraint of
 * its own (see 0024).
 */
import { sql, type Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, constraintExists } from './probe.js';

const LINK = 'fk_adminium_documents_xml_file';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const documents = metaTable('documents');
  const files = metaTable('files');
  const made = await columnExists(db, c.dialect, documents, 'xml_file_id');
  if (c.dialect === 'sqlite') {
    if (!made) await sql`ALTER TABLE ${sql.table(documents)} ADD COLUMN xml_file_id char(36) REFERENCES ${sql.table(files)}(id) ON DELETE SET NULL`.execute(db);
    return;
  }
  if (!made) await db.schema.alterTable(documents).addColumn('xml_file_id', c.id).execute();
  if (await constraintExists(db, c.dialect, documents, LINK)) return;
  await db.schema
    .alterTable(documents)
    .addForeignKeyConstraint(LINK, ['xml_file_id'], files, ['id'], (cb) => cb.onDelete('set null'))
    .execute();
}
