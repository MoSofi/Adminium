// SPDX-License-Identifier: MIT
/** Somebody else's transaction that stands in a save's way: the save is let go on only once it waits for what this one holds. */
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../src/connections/manager.js';

type Rows = (statement: string) => Promise<Record<string, unknown>[]>;

/** Runs `hold`, starts `run`, waits until it is behind a row held here, runs `then` and commits; answers what `run` came to. */
export async function standingInTheWay<T>(at: { db: Kysely<SourceDatabase>; dialect: 'postgres' | 'mysql'; rows: Rows }, hold: readonly string[], then: readonly string[], run: () => Promise<T>): Promise<T> {
  let pending: Promise<T> | undefined;
  await at.db.transaction().execute(async (trx) => {
    const own = async (statement: string): Promise<number> => Number((await sql.raw<{ n: number }>(statement).execute(trx)).rows[0]!.n);
    const me = String(await own(at.dialect === 'postgres' ? 'SELECT pg_backend_pid() AS n' : 'SELECT CONNECTION_ID() AS n'));
    const behind =
      at.dialect === 'postgres'
        ? `SELECT pid FROM pg_stat_activity WHERE ${me} = ANY(pg_blocking_pids(pid))`
        : `SELECT w.REQUESTING_ENGINE_TRANSACTION_ID AS id FROM performance_schema.data_lock_waits w JOIN performance_schema.threads t ON t.THREAD_ID = w.BLOCKING_THREAD_ID WHERE t.PROCESSLIST_ID = ${me}`;
    for (const one of hold) await sql.raw(one).execute(trx);
    pending = run();
    pending.catch(() => undefined);
    const deadline = Date.now() + 10_000;
    while ((await at.rows(behind)).length === 0) {
      if (Date.now() > deadline) throw new Error('nobody came to wait for the row');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    for (const one of then) await sql.raw(one).execute(trx);
  });
  return pending!;
}
