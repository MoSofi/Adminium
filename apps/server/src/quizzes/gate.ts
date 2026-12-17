// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE QUIZ DOOR'S HOLD ON AN ATTEMPT (plan 92, LA5). Every path that writes a row asks here first.
 *
 * An app's attempts table, as its `quiz` word names it (`table.quiz`), is
 * made and moved by the quiz door alone (`origin: 'quiz'`): an attempt is
 * started, saved, handed in and scored there, so its number, its moments,
 * its score and the copy it was drawn from are Adminium's. The one other
 * writer is an app's own sample or seed rows, brought in as they are.
 *
 * Everything else — a person's create or delete, a bulk edit, a file, an
 * undo, a key, a rule, the assistant, the public door — is refused by name
 * for the word's columns. Staff move an attempt's state only to the states
 * the word lets them (`staffMoves`: a teacher voids one); a mark is a grade
 * row of the app's own, never the engine's score. A change of the app's
 * other columns goes through.
 *
 * Like the membership, leave and desk doors, it does not lean on
 * `writtenByAdminium`, which lets an undo through.
 */
import { ForbiddenError } from '../errors.js';
import type { EffectiveTable } from '../connections/effective-schema.js';
import type { WriteContext } from '../crud/write-context.js';
import { sameStored, type MembershipGateWrite } from '../memberships/gate.js';

export interface QuizGateTarget {
  table: { id: string; table?: Pick<EffectiveTable, 'quiz'> | undefined };
}

export type QuizGateWrite = MembershipGateWrite;

export function refuseQuizWrite(target: QuizGateTarget, context: Pick<WriteContext, 'origin' | 'stamps'>, write: QuizGateWrite): void {
  const rule = target.table.table?.quiz;
  if (rule === undefined) return;
  if (context.origin === 'quiz') return;
  // An app's own sample or seed rows; a person's file carries `stamps: 'left-out'`.
  if (context.origin === 'import' && context.stamps !== 'left-out') return;
  if (write.action === 'update') {
    const door = new Set(rule.columns);
    door.add(rule.state);
    const staffMoves = new Set(rule.staffMoves);
    const refused = new Set<string>();
    write.values.forEach((values, index) => {
      const held = write.stored?.[index];
      for (const column of Object.keys(values)) {
        if (!door.has(column)) continue;
        if (held !== null && held !== undefined && sameStored(values[column], held[column])) continue;
        // A staff move of the state, into one of its own states (a teacher voids an attempt).
        if (column === rule.state && typeof values[column] === 'string' && staffMoves.has(values[column])) continue;
        refused.add(column);
      }
    });
    if (refused.size === 0) return;
    throw new ForbiddenError('An attempt is started, handed in and scored by the quiz door.', 'QUIZ_DOOR_ONLY', { table: target.table.id, columns: [...refused] });
  }
  throw new ForbiddenError(write.action === 'create' ? 'An attempt is started by the student, through the quiz.' : 'An attempt is kept: void it instead.', 'QUIZ_DOOR_ONLY', { table: target.table.id, action: write.action });
}
