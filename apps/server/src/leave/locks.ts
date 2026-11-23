// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The names a leave write holds: one per person, and one per limit group its
 * days fall in. A busy lock answers 409 `WRITE_CONFLICT` with `retry: true`.
 * Only `update` and `create` take them (MySQL cannot inside a transaction).
 */
import { heldNames, LockMoved, type NamedLock } from '../crud/capacity/locks.js';
import type { LeaveDb } from './types.js';

export const personLock = (connectionId: string, employeeId: unknown): NamedLock => ({ name: `leave|${connectionId}|${String(employeeId)}`, busy: 'WRITE_CONFLICT' });

export const limitLock = (connectionId: string, limitId: unknown): NamedLock => ({ name: `leave-limit|${connectionId}|${String(limitId)}`, busy: 'WRITE_CONFLICT' });

/**
 * Limit groups are named from a look before the lock. Under it they are worked
 * out again: one the days now fall in that is not held starts the write over.
 */
export function assertLimitsHeld(db: LeaveDb, connectionId: string, limitIds: readonly unknown[]): void {
  const held = heldNames(db);
  for (const id of limitIds) {
    const { name } = limitLock(connectionId, id);
    if (!held.has(name)) throw new LockMoved(name);
  }
}
