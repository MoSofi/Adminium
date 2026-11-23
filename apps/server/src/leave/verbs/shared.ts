// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What every leave verb shares. A verb runs after the row's own UPDATE, under
 * the person's lock and in its transaction: whatever it refuses, the move is
 * taken back with it.
 */
import { leaveCore as core } from '@adminium/manifest';

import { AppError, NotFoundError, ValidationFailedError } from '../../errors.js';
import type { Row } from '../../crud/mask.js';
import { instantOf } from '../../crud/states.js';
import type { LeaveAct } from '../../crud/write-context.js';
import { applyReplay, type ApplyContext } from '../apply.js';
import type { LeavePerson, LeavePolicy, LeaveSetup, LeaveTypeFacts } from '../facts.js';
import type { DayRow, KeptRows } from '../rows.js';
import type { LeaveDb, LeaveStep } from '../types.js';

export interface VerbCall {
  db: LeaveDb;
  step: LeaveStep;
  /** The request as the UPDATE left it, and as it was held before. */
  row: Row;
  before: Row;
  act: LeaveAct;
  setup: LeaveSetup;
  kept: KeptRows;
  person: LeavePerson;
  type: LeaveTypeFacts;
  policy: LeavePolicy | null;
  today: string;
  at: string;
  apply: ApplyContext;
  facts: core.DeciderFacts;
  /** The person acting, as a row of the company; null for somebody who is nobody in it. */
  byId: string | null;
  byHr: boolean;
}

export interface VerbDone {
  event: string;
  asRole: string;
  data?: Readonly<Record<string, unknown>> | undefined;
  /** Who hears of it, by the kind of notice. */
  tell?: core.LeaveNoticeKind | undefined;
}

export type VerbHandler = (call: VerbCall) => Promise<VerbDone>;

export const sampleRefusal = (): AppError => new AppError(409, 'LEAVE_SAMPLE_PERSON', 'This is a sample person. Add your own people to try this.');
export const movedRefusal = (): AppError => new AppError(409, 'LEAVE_MOVED', 'This request has changed. Look again.');

/** What the person saw is what is there, read under the lock. */
export function assertSeen(call: VerbCall): void {
  const seen = call.act.seen;
  if (seen === undefined) return;
  if (String(call.before['status']) !== seen.status) throw movedRefusal();
  if (seen.updated_at !== undefined && instantOf(seen.updated_at) !== instantOf(call.before['updated_at'])) throw movedRefusal();
}

/** Whether this person may know the request is there at all. */
export const canSee = (call: VerbCall, who: readonly string[] = []): boolean => call.byHr || call.byId === call.person.id || (call.byId !== null && (call.byId === call.person.managerId || who.includes(call.byId)));

/** Not theirs to do: 403 to somebody who can see the request, and "not there" to anyone else. */
export function notAllowed(call: VerbCall, who: readonly string[] = []): AppError {
  return canSee(call, who) ? new AppError(403, 'LEAVE_NOT_DECIDER', 'This is not yours to decide.') : new NotFoundError('Record not found.');
}

/** A note somebody must give. */
export function required(value: string | null | undefined, field: string): string {
  const said = value?.trim() ?? '';
  if (said === '') throw new ValidationFailedError('Say why.', { fields: { [field]: { code: 'required' } } });
  return said;
}

/** This request's day rows that still hold a slot or still charge. */
export async function daysOfRequest(call: VerbCall): Promise<DayRow[]> {
  const id = String(call.row['id']);
  return (await call.kept.days(call.person.id)).filter((row) => row.requestId === id && core.isCharged({ live: row.live, state: row.state, returnedAt: row.returnedAt === null ? null : String(row.returnedAt) }));
}

/** Rows that stop holding their slot and charging: the slot goes first, in its own statement, for Postgres's per-statement key. */
export async function releaseDays(call: VerbCall, rows: readonly DayRow[], state: string): Promise<void> {
  for (const row of rows) await call.kept.update('leaveDays', row.id, { live: null, state });
}

/** Replay each of these types' lots against the person's days. */
export async function replayTypes(call: VerbCall, typeIds: Iterable<string>, mode: core.ReplayMode = 'absorb', fresh?: ReadonlySet<string>): Promise<void> {
  for (const id of new Set(typeIds)) {
    const type = call.setup.types.get(id);
    if (type?.isBalance !== true) continue;
    await applyReplay({ ...call.apply, type }, { mode, fresh });
  }
}
