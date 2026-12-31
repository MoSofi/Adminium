// SPDX-License-Identifier: MIT
/**
 * A row nobody has saved, for a door that is asked about it.
 *
 * The routes that write rows know what a caller may create and how a save is
 * worked out; a door elsewhere (what would hold a document back) only wants to
 * look at the row as that save would leave it. So the first offer a try, and
 * the second hands over what looks: the quote of the save, with the caller's
 * own rights, always rolled back.
 */
import type { FastifyRequest } from 'fastify';

import type { CreateTreeInput } from '../../crud/write-tree.js';
import type { Row } from '../../crud/mask.js';

export interface UnsavedRow {
  connectionId: string;
  /** The table's id. */
  table: string;
  values: Row;
  /** Its rows below it, as a create takes them. */
  children?: Record<string, { key?: Row | undefined; values: Row; children?: Record<string, { values: Row }[]> | undefined }[]> | undefined;
  look: NonNullable<CreateTreeInput['look']>;
}

/** Filled by the data routes as they are registered. */
export interface UnsavedRows {
  tryRow: ((request: FastifyRequest, row: UnsavedRow) => Promise<void>) | null;
}
