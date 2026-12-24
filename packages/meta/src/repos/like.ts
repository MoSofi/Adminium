// SPDX-License-Identifier: MIT
/**
 * Text searched with LIKE as it was typed: `%`, `_` and the escape itself are
 * plain letters. The escape is `!` and is named in the query, because the
 * three engines don't share one: SQLite has none unless it is told, and a
 * backslash cannot be written the same way in a MySQL literal.
 */
import { sql, type Expression, type SqlBool } from 'kysely';

/** `text` with LIKE's own letters taken as they are, for a pattern compared by {@link like}. */
export function likeLiteral(text: string): string {
  return text.replace(/[!%_]/g, (ch) => `!${ch}`);
}

/** `target LIKE pattern`, the pattern's typed parts escaped by {@link likeLiteral}. */
export function like(target: Expression<unknown>, pattern: string): Expression<SqlBool> {
  return sql<SqlBool>`${target} like ${pattern} escape '!'`;
}
