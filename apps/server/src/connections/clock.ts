// SPDX-License-Identifier: MIT
/**
 * A SERVER IN ANOTHER TIME ZONE THAN AT THE LAST START, SAID IN THE LOG.
 *
 * A MySQL `DATETIME` has no zone: Adminium writes one, and reads it, on the
 * clock of the server it runs on (`packages/adapter-mysql/src/session.ts`). The
 * same database under an Adminium in another zone shows every such time hours
 * off, and what is saved from then on is on the new clock beside the old. So
 * each start keeps how every MySQL connection reads two fixed times, one in
 * winter and one in summer, and says when that is no longer as it was.
 */
import { settingsRepo, type MetaDb, type SettingValue } from '@adminium/meta';
import { sql } from 'kysely';

import type { ConnectionManager } from './manager.js';

export interface ClockDeps {
  meta: MetaDb;
  manager: { connections: Pick<ConnectionManager['connections'], 'list'>; data: ConnectionManager['data'] };
  logger: { warn(data: unknown, message: string): void };
  /** This process's zone. */
  zone?: () => string;
}

/** Looks at every MySQL connection once. Never throws: one that is away keeps what was known of it. */
export async function warnOfClocks(deps: ClockDeps): Promise<void> {
  try {
    const settings = settingsRepo(deps.meta);
    const connections = await deps.manager.connections.list();
    const known: SettingValue<'connections.clocks'> = await settings.get('connections.clocks');
    const next = Object.fromEntries(Object.entries(known).filter(([id]) => connections.some((one) => one.id === id)));
    const zone = (deps.zone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone))();
    for (const connection of connections) {
      if (connection.disabled || connection.sourceKind !== 'dsn' || !['mysql', 'mariadb'].includes(connection.engine)) continue;
      const last = next[connection.id];
      const reads = await readOf(deps, connection.id).catch(() => null);
      if (reads === null) continue;
      const now = { zone, reads };
      if (last === undefined) {
        next[connection.id] = now;
        continue;
      }
      if (same(last.reads, reads)) continue;
      // Put back to how it was before the change it was told of: nothing more to say.
      const back = last.before !== undefined && same(last.before.reads, reads);
      next[connection.id] = back ? now : { ...now, before: { zone: last.zone, reads: last.reads } };
      if (back) continue;
      const data = { connectionId: connection.id, connection: connection.name, zone, before: last.zone };
      if (last.zone === zone) deps.logger.warn(data, `The times of the MySQL connection "${connection.name}" are read on another clock than at the last start: those saved before now show hours off. Put the timezone in its connection string back as it was`);
      else deps.logger.warn(data, `This server runs in the time zone ${zone}, and ran in ${last.zone} at the last start. MySQL keeps many times on the server's clock: those saved before in "${connection.name}" now show hours off. Set TZ=${last.zone} for Adminium and restart it before anything new is saved`);
    }
    if (JSON.stringify(next) !== JSON.stringify(known)) await settings.set('connections.clocks', next);
  } catch {
    // Only a word in the log: the start goes on without it.
  }
}

const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((one, i) => one === b[i]);

/** What two times with no zone come out as on this connection. Null: it doesn't answer with times. */
async function readOf(deps: Pick<ClockDeps, 'manager'>, connectionId: string): Promise<number[] | null> {
  const { db } = await deps.manager.data(connectionId);
  const { rows } = await sql<{ winter: unknown; summer: unknown }>`SELECT CAST('2026-01-15 12:00:00' AS DATETIME) AS winter, CAST('2026-07-15 12:00:00' AS DATETIME) AS summer`.execute(db);
  const read = [rows[0]?.winter, rows[0]?.summer].map((one) => (one instanceof Date ? one.getTime() : Number.NaN));
  return read.every(Number.isFinite) ? read : null;
}
