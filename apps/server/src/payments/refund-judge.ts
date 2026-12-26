// SPDX-License-Identifier: MIT
/**
 * WHETHER A MOVE GIVES MONEY BACK (`refundOn`), and by itself or by a person:
 * asked inside the save that makes the move (`refund-notes.ts`) and after it
 * (`refund-moves.ts`), of the row as the move leaves it.
 */
import { ratioText, toRatio } from '@adminium/manifest';
import type { PaymentAttempt, RefundOn } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';

import { fromMinorUnits } from './payables.js';
import { refundableOf } from './still-owed.js';

/** Who made a move, as `refundOn` reads it. */
export type Mover = 'customer' | 'system' | 'refund-right' | 'staff' | 'other';

/** Who made the write an event tells of: the customer, a timed move, a staff member who may refund, or anyone else. */
export async function moverOf(event: { origin: string }, ownerApp: string | null): Promise<Mover> {
  if (event.origin === 'public') return 'customer';
  const carried = event as { origin: string; request?: FastifyRequest | null; actor?: { kind?: string } | null };
  if (event.origin === 'automation' && carried.actor?.kind === 'system' && (carried.request ?? null) === null) return 'system';
  const request = carried.request ?? null;
  if (request === null || typeof request.can !== 'function' || request.user == null) return 'other';
  try {
    if (await request.can('system:payments:refund')) return 'refund-right';
    if (ownerApp !== null && (await request.can(`payments:${ownerApp}:refund`))) return 'refund-right';
  } catch {
    return 'other';
  }
  // A person's own move on a staff screen: never a rule or a hook that ran inside their request.
  return event.origin === 'dashboard' || event.origin === 'bulk' ? 'staff' : 'other';
}

/** Whether the late window holds this mover to it: everyone, unless `binds` names whose moves it is about. */
function heldToWindow(binds: readonly ('customer' | 'system' | 'staff')[] | undefined, mover: Mover): boolean {
  if (binds === undefined) return true;
  return binds.some((who) => who === mover || (who === 'staff' && mover === 'refund-right'));
}

/** The money a payment still holds that a refund may give back: recorded, taken, not refunded in full. */
export function refundable(attempt: PaymentAttempt): boolean {
  return attempt.state === 'recorded' && refundableOf(attempt) !== '0';
}

/** Any of it taken: refunds on their way may fail, and the bank may give back what a lost dispute took. */
export const mayOwe = (attempt: PaymentAttempt): boolean => attempt.state === 'recorded' && attempt.takenAmount !== null;

export interface JudgeDeps {
  /** A column of the app's one-row settings table, read at the move. */
  setting?: ((connectionId: string, table: string, column: string) => Promise<unknown>) | undefined;
  now?: (() => number) | undefined;
}

export type RefundVerdict = 'refund' | 'owed' | 'none';

/** Whether a move refunds, owes, or does nothing. */
export async function judge(deps: JudgeDeps, connectionId: string, on: RefundOn, move: RefundOn['moves'][number], mover: Mover, after: Record<string, unknown>): Promise<RefundVerdict> {
  if (on.before !== undefined && heldToWindow(on.before.binds, mover)) {
    const at = after[on.before.column];
    const moment = at instanceof Date ? at.getTime() : typeof at === 'string' || typeof at === 'number' ? new Date(at).getTime() : Number.NaN;
    const hours = Number((await deps.setting?.(connectionId, on.before.hours.table, on.before.hours.column)) ?? 0);
    // Past the late window: the app's own rules keep the money, and nothing is owed.
    if (Number.isNaN(moment) || moment - (deps.now ?? Date.now)() < (Number.isFinite(hours) ? hours : 0) * 3_600_000) return 'none';
  }
  // Who holds the refund right is staff too: a move open to all of them is open to them.
  if (!(move.by as readonly string[]).includes(mover) && !(mover === 'refund-right' && (move.by as readonly string[]).includes('staff'))) return 'owed';
  if (on.switch !== undefined) {
    const value = await deps.setting?.(connectionId, on.switch.table, on.switch.column);
    if (!(value === true || value === 1 || value === '1' || value === 'true')) return 'owed';
  }
  return 'refund';
}

/** A stored amount in the currency's smallest unit; a finer part is rounded as the currency is written (half away from nothing). Empty is nothing. */
export function smallest(value: unknown, unit: 'units' | 'minor' | null, scale: number): bigint {
  const ratio = toRatio(value);
  return ratio === null ? 0n : BigInt(ratioText(ratio, unit === 'minor' ? 0 : scale).replace('.', ''));
}

/** The sum an app's column says goes back, in the currency's places; null where nothing does (empty, 0, or less). */
export function sumToGive(value: unknown, unit: 'units' | 'minor' | null, scale: number): string | null {
  const units = smallest(value, unit, scale);
  return units > 0n ? (fromMinorUnits(String(units), scale) ?? '0') : null;
}
