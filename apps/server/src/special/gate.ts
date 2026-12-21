// SPDX-License-Identifier: MIT
/**
 * THE TABLES ONLY A DOOR OF ADMINIUM'S OWN WRITES, asked by every write that
 * passes the write service: a desk's tickets (`desk/gate.ts`), and a special
 * table (`table.special`), which passes it not at all. Its rows are made and
 * taken away by the doors made for them (`health/`, `special/proofs.ts`),
 * which write no value into the audit log, raise no event and leave no undo.
 * An app's sample or seed rows are refused with the rest: what a special
 * table holds is never made up.
 */
import type { WriteContext } from '../crud/write-context.js';
import type { EffectiveTable } from '../connections/effective-schema.js';
import { refuseDeskWrite, type DeskGateTarget } from '../desk/gate.js';
import { ForbiddenError } from '../errors.js';

export function refuseKeptWrite(target: DeskGateTarget, context: Pick<WriteContext, 'origin' | 'stamps'>): void {
  if ((target.table.table as Pick<EffectiveTable, 'special'> | undefined)?.special !== undefined) {
    throw new ForbiddenError('Rows of a special table are made and removed by Adminium alone.', 'TABLE_FORBIDDEN', { table: target.table.id, reason: 'special' });
  }
  refuseDeskWrite(target, context);
}
