// SPDX-License-Identifier: MIT
/**
 * THE MEMBERSHIP DOOR. Every path that writes a row asks here first.
 *
 * An app's member table and its periods mirror what the engine keeps of each
 * membership: the columns its `memberships` word maps are written by the
 * engine alone (`origin: 'membership'`), and a row of either table is made
 * and removed by it — a member row is never deleted while its membership
 * lives. The one other writer is an app's own sample or seed rows, brought in
 * as they are. Everything else — a person's create, change or delete, a bulk
 * edit, a file, an undo, a key, a rule, the assistant, the public door — is
 * refused by name for those rows and columns. A change of the app's other
 * columns (a staff note) goes through. A period is paid through the app's
 * payable, so the record and refund jobs (origin `payment`) may move its
 * state, and nothing else of it.
 *
 * Like the leave and desk doors, it does not lean on `writtenByAdminium`,
 * which lets an undo through.
 */
import { ForbiddenError } from '../errors.js';
import type { WriteContext } from '../crud/write-context.js';
import type { EffectiveTable } from '../connections/effective-schema.js';

export interface MembershipGateTarget {
  table: { id: string; table?: Pick<EffectiveTable, 'membership'> | undefined };
}

type Values = Readonly<Record<string, unknown>>;

/** A write as the door reads it: a change names its values and, where the caller read it, the row each one changes. */
export type MembershipGateWrite = { action: 'create' | 'delete' } | { action: 'update'; values: readonly Values[]; stored?: readonly (Values | null | undefined)[] | undefined };

/** Whether a value sent is the one the row holds: a form that sends a column back as it stands changes nothing. */
export function sameStored(sent: unknown, held: unknown): boolean {
  if (sent === held) return true;
  if (sent === null || sent === undefined || held === null || held === undefined) return (sent ?? null) === (held ?? null);
  // A yes-or-no column MySQL hands back as 0 or 1; a decimal one handed back as text.
  if (typeof sent === 'boolean' && (held === 0 || held === 1 || typeof held === 'boolean')) return sent === (held === 1 || held === true);
  const number = (value: unknown) => (typeof value === 'number' ? value : typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : Number.NaN);
  if (!Number.isNaN(number(sent)) && number(sent) === number(held)) return true;
  // A calendar date a driver handed back as a Date at local midnight (or UTC midnight), against the date sent.
  if (held instanceof Date && typeof sent === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sent)) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const local = `${held.getFullYear()}-${pad(held.getMonth() + 1)}-${pad(held.getDate())}`;
    return sent === local || sent === held.toISOString().slice(0, 10);
  }
  const time = (value: unknown) => (value instanceof Date ? value.getTime() : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? Date.parse(value) : Number.NaN);
  if (!Number.isNaN(time(sent)) && time(sent) === time(held)) return true;
  return typeof held !== 'object' && typeof sent !== 'object' && String(sent) === String(held);
}

export function refuseMembershipWrite(target: MembershipGateTarget, context: Pick<WriteContext, 'origin' | 'stamps'>, write: MembershipGateWrite): void {
  const rule = target.table.table?.membership;
  if (rule === undefined) return;
  if (context.origin === 'membership') return;
  // An app's own sample or seed rows; a person's file carries `stamps: 'left-out'`.
  if (context.origin === 'import' && context.stamps !== 'left-out') return;
  if (write.action === 'update') {
    const engine = new Set(rule.columns);
    const touched = [
      ...new Set(
        write.values.flatMap((values, index) => {
          const held = write.stored?.[index];
          return Object.keys(values).filter((column) => engine.has(column) && (held === null || held === undefined || !sameStored(values[column], held[column])));
        }),
      ),
    ];
    if (touched.length === 0) return;
    const payment = new Set(context.origin === 'payment' ? (rule.paymentMoves ?? []) : []);
    if (touched.every((column) => payment.has(column))) return;
    throw new ForbiddenError('A membership is changed through its own actions.', 'MEMBERSHIP_DOOR_ONLY', { table: target.table.id, columns: touched });
  }
  throw new ForbiddenError(rule.role === 'members' ? 'A member is added and removed through memberships.' : rule.role === 'pauses' ? "A membership's pauses are written by memberships alone." : rule.role === 'requests' ? 'A serious-reason cancel is recorded by memberships alone.' : "A membership's periods are written by memberships alone.", 'MEMBERSHIP_DOOR_ONLY', { table: target.table.id, action: write.action });
}
