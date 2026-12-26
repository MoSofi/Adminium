// SPDX-License-Identifier: MIT
/**
 * ROWS HELD BY A LIST OF KEYS, AND NO OTHERS.
 *
 * MySQL chooses how it finds rows, and reads a small table whole rather than
 * look up a list of keys in it. A read that holds what it finds then holds
 * every row it passes until the write ends, those of another write too: two
 * writes that share nothing wait for each other, and one of them is ended.
 * Told to go by the table's key, it holds the rows named, in the order of
 * their keys. (A hint: a table without such a key, or a server that does not
 * know it, goes on as before.)
 *
 * The other two engines hold only the rows a statement returns.
 */
import { sql, type SelectQueryBuilder } from 'kysely';
import type { Dialect } from '@adminium/engine';

export function byTheirKeys<DB, TB extends keyof DB, O>(query: SelectQueryBuilder<DB, TB, O>, dialect: Dialect, table: string): SelectQueryBuilder<DB, TB, O> {
  if (dialect !== 'mysql') return query;
  const named = table.slice(table.lastIndexOf('.') + 1);
  return query.modifyFront(sql`/*+ INDEX(${sql.id(named)} ${sql.id('PRIMARY')}) */`);
}
