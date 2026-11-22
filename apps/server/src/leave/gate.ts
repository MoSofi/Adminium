// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ONE DOOR OF A LEAVE TABLE. Every path that writes a row asks here first.
 *
 * Through: the leave door and its jobs (`origin: 'leave'`), an app's own sample
 * or seed rows, and a signed-in person's single create of a request, which the
 * leave save then decides. That save is a seam (`hasRuntime`): a write service
 * built without it refuses the person (501), and never writes the row bare.
 * Everything else — a bulk edit, a file, an undo, a key, a rule, the public
 * door, a delete — is refused by name.
 *
 * It does not lean on `writtenByAdminium`, which lets through writes a leave
 * table must not take.
 */
import { ForbiddenError } from '../errors.js';
import { RuleNotBuiltError } from '../crud/unbuilt-rules.js';
import type { WriteContext } from '../crud/write-context.js';
import type { EffectiveModel, EffectiveTable } from '../connections/effective-schema.js';
import { isKeptLeaveTable } from './rule.js';

export interface LeaveGateTarget {
  table: { id: string; table?: Pick<EffectiveTable, 'leave'> | undefined };
  view?: { model?: Pick<EffectiveModel, 'tables'> } | undefined;
}

export function refuseLeaveWrite(target: LeaveGateTarget, context: Pick<WriteContext, 'origin' | 'stamps' | 'actor'>, path: 'single-create' | 'other', hasRuntime: boolean): void {
  const isRequest = target.table.table?.leave !== undefined;
  if (!isRequest && !isKeptLeaveTable(target.view, target.table.id)) return;
  if (context.origin === 'leave') return;
  // An app's own sample or seed rows; a person's file carries `stamps: 'left-out'`.
  if (context.origin === 'import' && context.stamps !== 'left-out') return;
  if (isRequest && path === 'single-create' && context.origin === 'dashboard' && context.actor?.kind === 'user') {
    if (!hasRuntime) throw new RuleNotBuiltError(target.table.id, 'leave');
    return;
  }
  throw new ForbiddenError('Leave is changed through its own actions.', 'LEAVE_DOOR_ONLY', { table: target.table.id });
}
