// SPDX-License-Identifier: MIT
/**
 * SPECIAL ROWS LEFT OUT OF "EXPORT EVERYTHING". The file is made to be
 * carried away and opened elsewhere, where no logged door stands in front of
 * it and no withdrawal reaches it: so the copy of a database in it is emptied
 * of every special table before it is packed, and the files those rows hold
 * are not packed at all. The tables stay, with their marks.
 *
 * A BACKUP IS NOT THIS. It is made to put the same server back as it was,
 * and holds everything the databases hold (`backup/`, an archive of kind
 * `full`). Whoever can read one can read these rows in it; the docs say so.
 */
import { auditEntityKeyPart, type MetaTableDump } from '@adminium/meta';
import Database from 'better-sqlite3';

import { commitRows, rowsOf } from '../archive/policy.js';

/** The special tables of each database, by id, as the dumped schema rules name them. */
export function specialTablesOf(tables: ReadonlyMap<string, MetaTableDump>): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const rules = tables.get('adminium_schema_overrides');
  if (rules === undefined) return out;
  for (const row of rowsOf(rules)) {
    // An inactive mark counts too: what it stood on may still be there.
    if (row['op'] !== 'table.special' || typeof row['connectionId'] !== 'string' || typeof row['tableName'] !== 'string') continue;
    const of = out.get(row['connectionId']) ?? new Set<string>();
    of.add(row['tableName']);
    out.set(row['connectionId'], of);
  }
  return out;
}

/** Takes the files of special rows out of the dumped file list: neither their entries nor their bytes are packed. Answers how many. */
export function withoutSpecialFiles(tables: ReadonlyMap<string, MetaTableDump>, special: ReadonlyMap<string, ReadonlySet<string>>): number {
  const files = tables.get('adminium_files');
  if (files === undefined || special.size === 0) return 0;
  const held = new Set([...special].flatMap(([connectionId, ids]) => [...ids].map((id) => `${connectionId}\u0000${auditEntityKeyPart(id)}`)));
  const rows = rowsOf(files);
  const kept = rows.filter((row) => !held.has(`${String(row['entityConnectionId'])}\u0000${String(row['entityTable'])}`));
  if (kept.length !== rows.length) commitRows(files, kept);
  return rows.length - kept.length;
}

/**
 * Empties the special tables of a copy of a SQLite database, and rewrites the
 * file so that nothing of the rows is left in a free page of it. Throws when
 * it cannot: the copy is then left out whole, never packed with them inside.
 */
export function emptySpecialTables(copyPath: string, ids: ReadonlySet<string>): void {
  const db = new Database(copyPath, { fileMustExist: true });
  try {
    db.pragma('foreign_keys = OFF');
    for (const id of ids) {
      const name = id.startsWith('main.') ? id.slice('main.'.length) : id;
      if (db.prepare("select 1 from sqlite_master where type = 'table' and name = ?").get(name) === undefined) continue;
      db.exec(`DELETE FROM "${name.replaceAll('"', '""')}"`);
    }
    db.exec('VACUUM');
    // One file is packed: nothing may wait beside it in a journal.
    db.pragma('journal_mode = DELETE');
  } finally {
    db.close();
  }
}
