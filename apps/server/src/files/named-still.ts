// SPDX-License-Identifier: MIT
/**
 * WHICH OF THESE FILES A ROW STILL NAMES, read from the owner's own database:
 * asked once a row let go of its files, before their bytes go for good. Every
 * door of Adminium keeps a file to one row and one column (`column-judge.ts`);
 * a foreign app, or a row written by hand, may name one twice, and the other
 * row's picture is not the forgotten person's to take along.
 */
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { fileColumnsOf } from './column-judge.js';
import { fileIdsIn } from './column-values.js';

/** Files asked for in one statement. */
const AT_ONCE = 100;

/** A row that is about to let go of what it names, and the columns that go; all of them when none are given. */
export interface LettingGo {
  table: string;
  key: string;
  columns?: ReadonlySet<string> | undefined;
}

export async function filesStillNamed(db: Kysely<SourceDatabase>, dialect: Dialect, view: SnapshotView, ids: readonly string[], lettingGo: readonly LettingGo[] = []): Promise<Set<string>> {
  const out = new Set<string>();
  if (ids.length === 0) return out;
  const wanted = new Set(ids);
  const going = new Map<string, LettingGo[]>();
  for (const one of lettingGo) going.set(`${one.table}\u0000${one.key}`, [...(going.get(`${one.table}\u0000${one.key}`) ?? []), one]);
  for (const { id } of view.model.tables) {
    let table: ResolvedTable;
    try {
      table = view.table(id);
    } catch {
      continue;
    }
    for (const column of fileColumnsOf(table)) {
      const ref = sql.ref(column.name);
      const asText = dialect === 'mysql' ? sql`cast(${ref} as char)` : sql`cast(${ref} as text)`;
      for (let from = 0; from < ids.length; from += AT_ONCE) {
        const some = ids.slice(from, from + AT_ONCE);
        // The value itself for one file, inside the list for many.
        const names = column.file?.maxCount === undefined ? sql<boolean>`${ref} in (${sql.join(some)})` : sql<boolean>`(${sql.join(some.map((one) => sql`${asText} like ${`%"${one}"%`}`), sql` or `)})`;
        const rows = (await db.selectFrom(table.id as never).select([ref.as('named'), ...table.primaryKey.map((key, at) => sql.ref(key).as(`k${String(at)}`))] as never).where(names).execute()) as Row[];
        for (const row of rows) {
          const key = table.primaryKey.length === 0 ? null : pkLabel(table, Object.fromEntries(table.primaryKey.map((name, at) => [name, row[`k${String(at)}`]])));
          if (key !== null && (going.get(`${table.id}\u0000${key}`) ?? []).some((one) => one.columns === undefined || one.columns.has(column.name))) continue;
          for (const one of fileIdsIn(row['named'])) if (wanted.has(one)) out.add(one);
        }
      }
    }
  }
  return out;
}
