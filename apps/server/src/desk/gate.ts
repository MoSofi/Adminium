// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ONE DOOR OF A DESK. Every path that writes a row asks here first.
 *
 * A ticket and everything kept with it — its thread, notes, files, Cc's,
 * clocks, history, held mail and the customers it is for — is written by the
 * desk door alone (`origin: 'desk'`): its verbs and its jobs, each one
 * transaction that also queues the mail. The one other writer is an app's own
 * sample or seed rows, brought in as they are. Everything else — a person's
 * create or change, a bulk edit, a file, an undo, a key, a rule, a timed move,
 * the public door, a delete — is refused by name, so no browser decides a
 * ticket's state, author, clock or recipients.
 *
 * The desk's settings and lists (its teams, inboxes, targets, hours, closed
 * days, tags, saved replies) are not held here: staff edit them under their
 * role's grants, and the door reads them.
 *
 * Like the leave door's, it does not lean on `writtenByAdminium`, which lets
 * through writes a desk table must not take.
 */
import { ForbiddenError } from '../errors.js';
import type { WriteContext } from '../crud/write-context.js';
import type { EffectiveModel, EffectiveTable } from '../connections/effective-schema.js';
import { isDeskTable } from './rule.js';

export interface DeskGateTarget {
  table: { id: string; table?: Pick<EffectiveTable, 'desk'> | undefined };
  view?: { model?: Pick<EffectiveModel, 'tables'> } | undefined;
}

export function refuseDeskWrite(target: DeskGateTarget, context: Pick<WriteContext, 'origin' | 'stamps'>): void {
  if (!isDeskTable(target.table, target.view)) return;
  if (context.origin === 'desk') return;
  // An app's own sample or seed rows; a person's file carries `stamps: 'left-out'`.
  if (context.origin === 'import' && context.stamps !== 'left-out') return;
  throw new ForbiddenError('A ticket is changed through the desk.', 'DESK_DOOR_ONLY', { table: target.table.id });
}
