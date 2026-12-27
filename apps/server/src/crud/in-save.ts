// SPDX-License-Identifier: MIT
/**
 * What a checked row's own statement does besides: once the row is written,
 * holding it, in the save's transaction. A failure of it takes the save back.
 */
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { Row } from './mask.js';

/**
 * `asRead` is what of the stored row it was judged on: the statement asks for
 * it in its own WHERE, so a row another save changed meanwhile is held, read
 * again and judged `anew`, and one that stands costs no statement for it.
 */
export interface InSave {
  asRead: Row;
  /** Null where there is nothing to do. `written`: the values as the statement wrote them. */
  run: ((db: Kysely<SourceDatabase>, written: Row) => Promise<void>) | null;
  anew: (stored: Row) => InSave | null;
  /** The row as the statement held it, where another save had changed what it was judged on. */
  stood?: Row | undefined;
}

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

/** Rows as a save left them, with what each was as that save held it: only where that is not what its writer had read. */
const LEFT = new WeakMap<Row, Row>();

/** Kept with the row a change is announced with. */
export function leftFrom(after: Row | null, values: Row): void {
  const stood = inSaveOf(values)?.stood;
  if (after !== null && stood !== undefined) LEFT.set(after, stood);
}

/** The row a change really left; undefined where its writer had read it as it was. */
export const reallyLeft = (after: Row | null): Row | undefined => (after === null ? undefined : LEFT.get(after));

/** A row that is tried and rolled back does nothing besides. */
export function nothingInSave(row: Row): void {
  if (inSaveOf(row) !== undefined) (row as Carrier)[IN_SAVE] = undefined;
}
