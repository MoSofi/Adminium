// SPDX-License-Identifier: MIT
/**
 * THE ANSWER DOOR'S HOLD ON WHAT IT WRITES. Every path that writes a row asks
 * here first.
 *
 * The record of an answer given on a status page, and its lines
 * (`table.answers`, part `record`), are written by the answer door alone
 * (`answersDoor` on the write's context, set only by `status/answer.ts`): a
 * record says that somebody agreed to pay, so nobody else can make one,
 * change one or take one away. Neither can anyone else move what is answered
 * into its answered state: a row that stands there always has its record.
 *
 * The one other writer is an app's own sample rows, brought in as they are.
 * A person's create, change or delete, a bulk edit, a file, an undo, a key, a
 * rule, a hook, the assistant and the public door are refused by name. Like
 * the quiz, membership, leave and desk doors, it does not lean on
 * `writtenByAdminium`, which lets an undo through. What the privacy routes
 * empty or a keeping period removes does not come this way.
 */
import type { EffectiveTable } from '../connections/effective-schema.js';
import type { WriteContext } from '../crud/write-context.js';
import { ForbiddenError } from '../errors.js';
import { sameStored, type MembershipGateWrite } from '../memberships/gate.js';

export interface AnswersGateTarget {
  table: { id: string; table?: Pick<EffectiveTable, 'answers'> | undefined };
}

export function refuseAnswersWrite(target: AnswersGateTarget, context: Pick<WriteContext, 'origin' | 'stamps' | 'answersDoor'>, write: MembershipGateWrite & { created?: readonly Readonly<Record<string, unknown>>[] | undefined }): void {
  const rule = target.table.table?.answers;
  if (rule === undefined || context.answersDoor === true) return;
  // An app's own sample rows; a person's file carries `stamps: 'left-out'`.
  if (context.origin === 'import' && context.stamps !== 'left-out') return;
  if (rule.part === 'record') {
    const why = { create: 'An answer is recorded by Adminium alone, as it is given.', update: 'An answer is kept as it was given.', delete: 'An answer is kept: it is not deleted by hand.' }[write.action];
    throw new ForbiddenError(why, 'ANSWER_DOOR_ONLY', { table: target.table.id, action: write.action });
  }
  const refuse = () => {
    throw new ForbiddenError('This is answered by the person it was sent to, or noted for them: its state is not set by hand.', 'ANSWER_DOOR_ONLY', { table: target.table.id, columns: [rule.state] });
  };
  if (write.action === 'create') {
    for (const row of write.created ?? []) if (String(row[rule.state] ?? '') === rule.to) refuse();
    return;
  }
  if (write.action !== 'update') return;
  write.values.forEach((values, index) => {
    if (!Object.prototype.hasOwnProperty.call(values, rule.state) || String(values[rule.state] ?? '') !== rule.to) return;
    const held = write.stored?.[index];
    if (held === null || held === undefined || !sameStored(values[rule.state], held[rule.state])) refuse();
  });
}
