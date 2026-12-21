// SPDX-License-Identifier: MIT
/**
 * timetableRunsRepo — adminium_timetable_runs (0250): one row a connection
 * with a weekly timetable, saying whether its dated rows are in step.
 *
 * ASKING IS A NEW MARK. A run reads the mark as it starts and writes it down
 * as done when it ends; an ask in between leaves another mark, so the work it
 * asked for is still there to be seen — by the run itself, or by the next
 * minute's look.
 */
import { randomUUID } from 'node:crypto';

import type { MetaDb } from '../connect.js';

export interface TimetableRunRow {
  connectionId: string;
  wanted: string;
  done: string | null;
  /** The venue's day of the last run that finished. */
  day: string | null;
  changedAt: number;
}

export function timetableRunsRepo(meta: MetaDb) {
  const { db } = meta;
  const read = async (connectionId: string): Promise<TimetableRunRow | null> => {
    const row = await db.selectFrom('adminium_timetable_runs').selectAll().where('connectionId', '=', connectionId).executeTakeFirst();
    return row === undefined ? null : { ...row, changedAt: Number(row.changedAt) };
  };
  return {
    read,

    /** Something the connection's timetables read has changed: a new mark. */
    async ask(connectionId: string, at: number = Date.now()): Promise<string> {
      const wanted = randomUUID();
      const mark = async () => Number((await db.updateTable('adminium_timetable_runs').set({ wanted, changedAt: at }).where('connectionId', '=', connectionId).executeTakeFirst()).numUpdatedRows ?? 0n) > 0;
      if (await mark()) return wanted;
      try {
        await db.insertInto('adminium_timetable_runs').values({ connectionId, wanted, done: null, day: null, changedAt: at }).execute();
      } catch (error) {
        // Two first asks at once: the other's row is there now.
        if (!(await mark())) throw error;
      }
      return wanted;
    },

    /** A run that started with `mark` finished, on the venue's `day`. */
    async finish(connectionId: string, mark: string, day: string): Promise<void> {
      await db.updateTable('adminium_timetable_runs').set({ done: mark, day }).where('connectionId', '=', connectionId).execute();
    },
  };
}
