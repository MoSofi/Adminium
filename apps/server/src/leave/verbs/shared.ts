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
  /** The save's judgement of some dates for this person: a change is judged as if its own days were gone. */
  judge: (values: Row, opts: { replaces?: string; asStatus?: core.LeaveState; keepsDisplaced?: boolean }) => Promise<{ refusal: AppError } | { count: core.DayCount }>;
}

export interface VerbDone {
  event: string;
  asRole: string;
  data?: Readonly<Record<string, unknown>> | undefined;
  /** Who hears of it, by the kind of notice. */
  tell?: core.LeaveNoticeKind | undefined;
  /** Exactly who hears of it, when it is not whoever the kind would pick now. */
  told?: readonly core.Told[] | undefined;
  /** The event says why each one told was: the person reads it, and learns who was told by role alone. */
  saysTold?: true | undefined;
  /** Where the verb moved the row itself, when the route could not know: a first step of two stays waiting. */
  moved?: { status: string; step: number | null; firstSignerId?: string | null } | undefined;
}

export type VerbHandler = (call: VerbCall) => Promise<VerbDone>;

/** The same report sent twice: the first one's row is the answer, and nothing more is written. */
export class LeaveRetried extends Error {
  override readonly name = 'LeaveRetried';

  constructor(readonly row: Row) {
    super('This report was already made.');
  }
}

export const sampleRefusal = (): AppError => new AppError(409, 'LEAVE_SAMPLE_PERSON', 'This is a sample person. Add your own people to try this.');
export const movedRefusal = (): AppError => new AppError(409, 'LEAVE_MOVED', 'This request has changed. Look again.');

/** Whether this person may know the request is there at all. */
export const canSee = (call: VerbCall, who: readonly string[] = []): boolean => call.byHr || call.byId === call.person.id || (call.byId !== null && (call.byId === call.person.managerId || who.includes(call.byId)));

/** Not theirs to do: 403 to somebody who can see the request, and "not there" to anyone else. */
export function notAllowed(call: VerbCall, who: readonly string[] = []): AppError {
  return canSee(call, who) ? new AppError(403, 'LEAVE_NOT_DECIDER', 'This is not yours to decide.') : new NotFoundError('Record not found.');
}

/** A stamp later than the one seen, so whoever read the row before this move is held to it even within one second. */
export function nextStamp(call: VerbCall): string {
  const was = instantOf(call.before['updated_at']);
  const now = Date.parse(call.at);
  return new Date(was !== null && was >= now ? was + 1000 : now).toISOString();
}

/** A note somebody may give, kept as said: blank is none. */
export function optional(value: string | null | undefined): string | null {
  const said = value?.trim() ?? '';
  return said === '' ? null : said;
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

/** The columns of a change waiting to be decided, empty. */
export const NO_PROPOSAL = { proposal_first_day: null, proposal_last_day: null, proposal_first_part: null, proposal_last_part: null } as const;

/** A row per half day of what was counted, holding its slot. Answers their ids. */
export async function writeDays(call: VerbCall, count: core.DayCount, state: string, typeId: string = call.type.id): Promise<Set<string>> {
  const fresh = new Set<string>();
  for (const one of count.days) {
    for (const part of one.parts) {
      const made = await call.kept.insert('leaveDays', { request_id: String(call.row['id']), employee_id: call.person.id, person_user_id: call.person.userId, leave_type_id: typeId, day: one.day, part: part.part, units: part.units, live: liveValue(call), state, returned_at: null, kind: 'leave' });
      fresh.add(String(made['id']));
    }
  }
  return fresh;
}

/** The value that says a row holds its slot, as the app declared the column. */
export const liveValue = (call: VerbCall): true | 1 => (call.kept.table('leaveDays').columns.get('live')?.logicalType === 'boolean' ? true : 1);

/**
 * A sick day gone: the leave it displaced holds its slot again, unless HR has
 * already handed that day back. Runs after the sick rows are dead, because the
 * key allows one live row a slot and Postgres checks it per statement. Answers
 * the types whose figures this moved.
 */
export async function restoreDisplaced(call: VerbCall, gone: readonly Pick<DayRow, 'day' | 'part'>[]): Promise<Set<string>> {
  const slots = new Set(gone.map((row) => `${row.day}\u0000${row.part}`));
  const displaced = (await call.kept.days(call.person.id)).filter((row) => row.state === 'displaced' && row.returnedAt === null && slots.has(`${row.day}\u0000${row.part}`));
  const states = await call.kept.requestStates(call.step.target.table, [...new Set(displaced.flatMap((row) => (row.requestId === null ? [] : [row.requestId])))]);
  const types = new Set<string>();
  for (const row of displaced) {
    const status = row.requestId === null ? 'approved' : states.get(row.requestId);
    if (status !== 'pending' && status !== 'approved' && status !== 'recorded') continue;
    await call.kept.update('leaveDays', row.id, { live: liveValue(call), state: status === 'pending' ? 'pending' : 'approved' });
    types.add(row.typeId);
  }
  return types;
}

/**
 * A sick day takes its slot from whatever holds it: that row keeps charging
 * until HR hands it back. Runs before the sick rows are written. Answers the
 * types whose figures this moved.
 */
export async function takeSlots(call: VerbCall, count: core.DayCount): Promise<Set<string>> {
  const stored = await call.kept.days(call.person.id);
  const types = new Set<string>();
  for (const one of count.days) {
    for (const part of one.parts) {
      for (const held of stored.filter((row) => row.live && row.day === one.day && row.part === part.part)) {
        if (held.typeId === call.type.id) throw new AppError(409, 'LEAVE_OVERLAP', 'You already have time off on one of those days.', { day: one.day, part: part.part });
        await call.kept.update('leaveDays', held.id, { live: null, state: 'displaced' });
        types.add(held.typeId);
      }
    }
  }
  return types;
}

/** Who could decide this request now, were it waiting. */
export const decidersNow = (call: VerbCall, hasProposal = false): readonly string[] =>
  core.decidersOf({ personId: call.person.id, status: hasProposal ? 'approved' : 'pending', step: 1, discreet: call.type.discreet, waitFrom: call.today, hasProposal }, call.facts).who;

/**
 * What the person saw is what is there, read under the lock. Only somebody with
 * a part in the request hears that it moved: to anyone else it is not there.
 */
export function assertSeen(call: VerbCall): void {
  const seen = call.act.seen;
  if (seen === undefined) return;
  const same = String(call.before['status']) === seen.status && (seen.updated_at === undefined || instantOf(seen.updated_at) === instantOf(call.before['updated_at']));
  if (!same) throw canSee(call, decidersNow(call)) ? movedRefusal() : new NotFoundError('Record not found.');
}

/** Replay each of these types' lots against the person's days. */
export async function replayTypes(call: VerbCall, typeIds: Iterable<string>, mode: core.ReplayMode = 'absorb', fresh?: ReadonlySet<string>): Promise<void> {
  for (const id of new Set(typeIds)) {
    const type = call.setup.types.get(id);
    if (type?.isBalance !== true) continue;
    await applyReplay({ ...call.apply, type }, { mode, fresh });
  }
}
