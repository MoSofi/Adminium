// SPDX-License-Identifier: MIT
/**
 * A MYSQL SERVER THAT KEEPS ITS BINARY LOG BY STATEMENT, SAID AT THE START.
 *
 * Saves that read what another save just wrote (a total, a form with its
 * lines, a bulk edit) run at `READ COMMITTED`, which MySQL refuses while
 * `binlog_format` is `STATEMENT` (`crud/db-errors.ts`, `isBinlogRefusal`). The
 * person saving is told then; whoever runs the server reads it in the log
 * before anybody saves.
 */
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager } from './manager.js';

export interface BinlogDeps {
  manager: { connections: Pick<ConnectionManager['connections'], 'list'>; data: ConnectionManager['data'] };
  logger: { warn(data: unknown, message: string): void };
}

/** Whether this session's changes at `READ COMMITTED` are refused. No binary log, no refusal. */
export async function binlogByStatement<T>(db: Kysely<T>): Promise<boolean> {
  const { rows } = await sql<{ format: unknown; kept: unknown }>`SELECT @@SESSION.binlog_format AS format, @@GLOBAL.log_bin AS kept`.execute(db);
  return rows[0] !== undefined && String(rows[0].format).toUpperCase() === 'STATEMENT' && Number(rows[0].kept) === 1;
}

/** Looks at every MySQL connection once. Never throws: one that is away, or a server without the setting, is passed over. */
export async function warnOfBinlogs(deps: BinlogDeps): Promise<void> {
  const connections = await deps.manager.connections.list().catch(() => []);
  for (const connection of connections) {
    if (connection.disabled || connection.sourceKind !== 'dsn' || !['mysql', 'mariadb'].includes(connection.engine)) continue;
    try {
      const { db } = await deps.manager.data(connection.id);
      if (!(await binlogByStatement(db))) continue;
      deps.logger.warn(
        { connectionId: connection.id, connection: connection.name, setting: 'binlog_format', value: 'STATEMENT' },
        'MySQL keeps its binary log by statement (binlog_format=STATEMENT): saves that move a total, forms with lines and bulk edits are refused. Set binlog_format to ROW in the MySQL settings, then restart Adminium',
      );
    } catch {
      // Whatever keeps it from answering is said where it is used.
    }
  }
}
