// SPDX-License-Identifier: MIT
/**
 * LEAVE THAT HANDS SOMETHING TO AN ADD-ON (a rota's days away).
 *
 * A request asked for, decided, moved or withdrawn is a save of the write
 * service, which looks for what it hands on by itself. A leave RUN is not:
 * somebody leaving ends and closes requests by the engine's own statements.
 * What a run changes of the REQUEST TABLE is seen here, each request as it
 * stood before the run touched it, and the write service hands it on in the
 * same transaction. Never the days, the sick records or the balances: those
 * are the engine's, and no rule reads them.
 *
 * Requests an opening run brings over are history, as an import's rows are:
 * they hand nothing on. One that has handed something on since is not removed
 * under it: the undo is refused until that request is withdrawn.
 */
import type { NamedLock } from '../crud/capacity/locks.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { KeptRows } from './rows.js';
import type { LeaveDb } from './types.js';

/** Told of each row of the request table before a statement of the run's own touches it. */
export interface RequestsTouched {
  changing(id: string): Promise<void>;
  removing(id: string): Promise<void>;
}

/** One person's step of a run: on one transaction under these locks, with what its requests hand to an add-on. */
export type LeaveHandOver = <T>(input: { target: WriteTarget; by: string; locks: readonly NamedLock[]; run: (db: LeaveDb, touched: RequestsTouched) => Promise<T> }) => Promise<T>;

/** The kept rows of a run, telling of every request before it is changed or removed. */
export function telling(kept: KeptRows, touched: RequestsTouched): KeptRows {
  return {
    ...kept,
    updateRequest: async (of, id, values) => {
      await touched.changing(id);
      await kept.updateRequest(of, id, values);
    },
    removeRequests: async (of, ids) => {
      for (const id of ids) await touched.removing(id);
      await kept.removeRequests(of, ids);
    },
  };
}
