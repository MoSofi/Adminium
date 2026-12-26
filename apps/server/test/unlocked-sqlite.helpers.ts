// SPDX-License-Identifier: MIT
/**
 * SQLite behind a connection that says it is Postgres or MySQL, for the
 * suites that fake one: it reads a row held for a write without the
 * `FOR UPDATE` it has no word for. SQLite lets one writer in at a time.
 */
import { SqliteDialect, SqliteQueryCompiler, type QueryCompiler, type SelectModifierNode } from 'kysely';

class UnlockedCompiler extends SqliteQueryCompiler {
  protected override visitSelectModifier(node: SelectModifierNode): void {
    if (node.modifier?.startsWith('For') !== true) super.visitSelectModifier(node);
  }
}

export class UnlockedSqliteDialect extends SqliteDialect {
  override createQueryCompiler(): QueryCompiler {
    return new UnlockedCompiler();
  }
}
