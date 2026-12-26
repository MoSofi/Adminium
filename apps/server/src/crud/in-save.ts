// SPDX-License-Identifier: MIT
/**
 * What a checked row's own statement does besides: once the row is written,
 * holding it, in the save's transaction. A failure of it takes the save back.
 */
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { Row } from './mask.js';

/** `written`: the values as the statement wrote them. */
export type InSave = (db: Kysely<SourceDatabase>, written: Row) => Promise<void>;

const IN_SAVE = Symbol('adminium.in-save');
type Carrier = Row & { [IN_SAVE]?: InSave | undefined };

/** The row with that attached (a copy; the symbol survives every spread on the way to the statement). */
export function attachInSave<T extends Row>(row: T, run: InSave): T {
  const out = { ...row } as T & Carrier;
  out[IN_SAVE] = run;
  return out;
}

export function inSaveOf(row: Row): InSave | undefined {
  return (row as Carrier)[IN_SAVE];
}

/** A row that is tried and rolled back does nothing besides. */
export function nothingInSave(row: Row): void {
  if (inSaveOf(row) !== undefined) (row as Carrier)[IN_SAVE] = undefined;
}
