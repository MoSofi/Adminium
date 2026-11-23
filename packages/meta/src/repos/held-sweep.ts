// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A retention delete that keeps what a hold names. Which rows those are is
 * decided here in code, a batch at a time in id order, because a hold's keys
 * are a set no SQL filter can hold, and some rows name a person only inside
 * JSON. A row that cannot be read as what it should be is kept.
 */
import { auditEntityKeyOf } from '../schema/json-payloads.js';
import { isRowHeld, type HeldKeys } from './holds.js';

export const HELD_SWEEP_BATCH = 500;

export const holdsNothing = (held: HeldKeys | undefined): boolean => held === undefined || (held.users.size === 0 && held.rows.size === 0);

/** Delete, batch by batch, every row `read` finds that `keep` does not. Answers how many went. */
export async function sweepKeeping<R extends { id: string }>(opts: {
  read: (after: string | null, limit: number) => Promise<readonly R[]>;
  keep: (row: R) => boolean;
  remove: (ids: readonly string[]) => Promise<number>;
}): Promise<number> {
  let removed = 0;
  let after: string | null = null;
  for (;;) {
    const page: readonly R[] = await opts.read(after, HELD_SWEEP_BATCH);
    if (page.length === 0) return removed;
    const gone = page.filter((row) => !opts.keep(row)).map((row) => row.id);
    if (gone.length > 0) removed += await opts.remove(gone);
    if (page.length < HELD_SWEEP_BATCH) return removed;
    after = page[page.length - 1]!.id;
  }
}

/**
 * Whether a stored reference to a record (a run's trigger, a notice's entity)
 * names a held row: a `pk` map or a `recordId`. An object naming no row holds
 * nothing; anything that is not an object cannot be read, and is kept.
 */
export function refIsHeld(held: HeldKeys, value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value !== 'object' || Array.isArray(value)) return true;
  const ref = value as { connectionId?: unknown; table?: unknown; pk?: unknown; recordId?: unknown };
  if (typeof ref.connectionId !== 'string' || typeof ref.table !== 'string') return false;
  if (typeof ref.pk === 'object' && ref.pk !== null) {
    const { entityTable, entityId } = auditEntityKeyOf({ table: ref.table, pk: ref.pk as Record<string, unknown> });
    return isRowHeld(held, ref.connectionId, entityTable, entityId);
  }
  if (typeof ref.recordId === 'string' || typeof ref.recordId === 'number') return isRowHeld(held, ref.connectionId, ref.table, String(ref.recordId));
  return false;
}
