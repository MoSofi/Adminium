// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE DOOR'S FIXED ANSWERS. A manager, a cover and the next person up
 * hold no row of anybody's leave: they read what this file works out for them,
 * in shapes that are fixed by who is asking. A field somebody may not have is
 * absent, never empty with a reason.
 */
import { leaveCore as core } from '@adminium/manifest';

import { withNamedLocks } from '../crud/capacity/locks.js';
import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { TableLeaveRule } from '../connections/effective-schema.js';
import { AppError, NotFoundError, ValidationFailedError } from '../errors.js';
import { deciderFacts, policyOn, readSetup, todayOf, windowsTouching, type LeavePerson, type LeaveSetup, type LeaveTypeFacts } from './facts.js';
import { personLock } from './locks.js';
import { keptRows, type KeptRows } from './rows.js';
import { sampleRefusal } from './verbs/shared.js';
import type { LeaveAccounts, LeaveDb, LeaveDeps } from './types.js';

/** How somebody stands to one request. */
export type DoorRole = 'person' | 'manager' | 'cover' | 'next-up' | 'hr';

/** Everything the door reads once per call. */
export interface DoorFacts {
  db: LeaveDb;
  target: WriteTarget;
  rule: TableLeaveRule;
  setup: LeaveSetup;
  kept: KeptRows;
  accounts: LeaveAccounts;
  facts: core.DeciderFacts;
  /** The asker, as a person of the company, if they are one. */
  me: LeavePerson | null;
  userId: string;
  isHr: boolean;
}

const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));

/** The people, today's covers and who is away, from one read. Holds nothing. */
export async function loadDoor(db: LeaveDb, target: WriteTarget, rule: TableLeaveRule, userId: string, deps: LeaveDeps): Promise<DoorFacts> {
  const setup = await readSetup(db, rule, deps.now?.() ?? Date.now());
  const kept = keptRows(db, target.view, rule, target.dialect);
  const days = [...setup.people.keys()].map((id) => todayOf(setup, id)).sort();
  const first = days[0] ?? core.dayInZone(setup.now, 'UTC');
  const last = days.at(-1) ?? first;
  const live = await kept.liveBetween(first, last);
  const away = new Set(live.filter((row) => row.state !== 'pending').map((row) => `${row.employeeId}\u0000${row.day}`));
  const byUser = new Map([...setup.people.values()].flatMap((one) => (one.userId === null ? [] : [[one.userId, one.id] as const])));
  const covers = (await kept.coversBetween(first, last)).flatMap((row) => {
    const [forId, coverId] = [byUser.get(row.forUserId), byUser.get(row.coverUserId)];
    return forId === undefined || coverId === undefined ? [] : [{ forId, coverId, from: row.from, to: row.to }];
  });
  const accounts = await deps.accounts(target.connectionId, target.table.id);
  const facts = deciderFacts(setup, accounts, covers, (id, day) => away.has(`${id}\u0000${day}`));
  const myId = byUser.get(userId);
  return { db, target, rule, setup, kept, accounts, facts, me: myId === undefined ? null : (setup.people.get(myId) ?? null), userId, isHr: accounts.hr.has(userId) };
}

/** The day a wait is counted from: when it was asked, or when requests for its days closed. */
function waitFromOf(door: DoorFacts, row: Row, person: LeavePerson): string {
  const today = todayOf(door.setup, person.id);
  const asked = instantOf(row['asked_at']);
  const zone = (person.locationId === null ? undefined : door.setup.zones.get(person.locationId)) ?? 'UTC';
  let from = asked === null ? today : core.dayInZone(asked, zone);
  const [first, last] = [dayOf(row['first_day']), dayOf(row['last_day'])];
  if (first !== null && last !== null && first <= last) {
    for (const limit of windowsTouching(door.setup.limits, person.departmentId, core.daysFrom(first, last))) {
      if (limit.closesOn !== null && limit.closesOn !== undefined && limit.closesOn > from) from = limit.closesOn;
    }
  }
  return from;
}

/** A stored request in the words of `decidersOf`, with the first step's signer if it has one. */
export function deciderRequestOf(door: DoorFacts, row: Row, signers: ReadonlyMap<string, string>): { request: core.DeciderRequest; person: LeavePerson; type: LeaveTypeFacts; facts: core.DeciderFacts } | null {
  const person = door.setup.people.get(text(row['employee_id']) ?? '');
  const type = door.setup.types.get(text(row['leave_type_id']) ?? '');
  if (person === undefined || type === undefined) return null;
  const first = dayOf(row['first_day']);
  const policy = first === null ? null : policyOn(door.setup, person.id, first);
  const units = Number(row['units'] ?? 0);
  const signerUser = signers.get(String(row['id']));
  const signer = signerUser === undefined ? null : ([...door.setup.people.values()].find((one) => one.userId === signerUser)?.id ?? null);
  const request: core.DeciderRequest = {
    personId: person.id,
    status: String(row['status']),
    step: row['step'] === null || row['step'] === undefined ? null : Number(row['step']),
    discreet: type.discreet,
    twoSteps: policy?.thresholdDays !== null && policy?.thresholdDays !== undefined && units > policy.thresholdDays * core.UNITS_PER_DAY,
    firstSignerId: signer,
    waitFrom: waitFromOf(door, row, person),
    hasProposal: dayOf(row['proposal_first_day']) !== null,
  };
  return { request, person, type, facts: { ...door.facts, waitDays: policy?.waitDays } };
}

/** How the asker stands to a request, or null for somebody it is none of the business of. */
export function roleOf(door: DoorFacts, person: LeavePerson, answer: core.Deciders): DoorRole | null {
  const me = door.me;
  if (me?.id === person.id) return 'person';
  if (door.isHr) return 'hr';
  if (me === null) return null;
  if (me.id === person.managerId) return 'manager';
  if (!answer.who.includes(me.id)) return null;
  return answer.why === 'cover' ? 'cover' : 'next-up';
}

export interface LeaveDoor {
  /** Who decides this request now, by account. */
  deciders(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<{ step: number | null; who: { userId: string; as: DoorRole }[]; recordable: boolean } | null>;
  /** Name somebody to decide for a person, between two days. */
  coverSet(target: WriteTarget, rule: TableLeaveRule, userId: string, input: CoverInput): Promise<CoverRow>;
  /** End a cover. */
  coverDelete(target: WriteTarget, rule: TableLeaveRule, userId: string, id: string): Promise<void>;
}

export interface CoverInput {
  for_user_id: string;
  cover_user_id: string;
  from_day: string;
  to_day: string;
}

export interface CoverRow extends CoverInput {
  id: string;
}

/** Whose account a user id is, or a refusal naming the field. */
function personByUser(door: DoorFacts, userId: string, field: string): LeavePerson {
  const found = [...door.setup.people.values()].find((one) => one.userId === userId);
  if (found === undefined) throw new ValidationFailedError('That is nobody in this company.', { fields: { [field]: { code: 'unknown' } } });
  return found;
}

/** Who may name a cover for somebody: that person, or HR. */
function mayCoverFor(door: DoorFacts, forUserId: string): boolean {
  return door.isHr || door.userId === forUserId;
}

export function createLeaveDoor(deps: LeaveDeps): LeaveDoor {
  const refuseSample = async (door: DoorFacts, ...people: readonly LeavePerson[]): Promise<void> => {
    for (const one of people) {
      if (await deps.isSamplePerson(door.db, door.target.connectionId, door.target.view.table(door.rule.tables.people), one.id)) throw sampleRefusal();
    }
  };
  return {
    async coverSet(target, rule, userId, input) {
      const look = await loadDoor(target.db, target, rule, userId, deps);
      if (!mayCoverFor(look, input.for_user_id)) throw new AppError(403, 'LEAVE_NOT_DECIDER', 'Only the person or HR can name their cover.');
      const [covered, cover] = [personByUser(look, input.for_user_id, 'for_user_id'), personByUser(look, input.cover_user_id, 'cover_user_id')];
      await refuseSample(look, covered, cover);
      if (input.to_day < input.from_day) throw new ValidationFailedError('The last day is before the first.', { fields: { to_day: { code: 'before-first' } } });
      // The two people's locks, in the one order: a second cover for the same days waits, then finds this one.
      return withNamedLocks(target, [personLock(target.connectionId, covered.id), personLock(target.connectionId, cover.id)], async (db: LeaveDb) => {
        const door = await loadDoor(db, target, rule, userId, deps);
        const held = door.facts.people.get(cover.id);
        const refuse = (code: string, message: string) => new ValidationFailedError(message, { fields: { cover_user_id: { code } } });
        if (cover.id === covered.id) throw refuse('self', 'Somebody else has to cover for you.');
        if (held?.active !== true) throw refuse('no-account', 'That person cannot sign in.');
        if (cover.managerId === covered.id) throw refuse('own-report', 'Somebody who reports to this person cannot cover for them.');
        const leads = [...door.setup.people.values()].some((one) => one.managerId === cover.id);
        if (!held.isHr && !leads) throw refuse('cannot-decide', 'A cover is somebody with people of their own, or in HR.');
        const clash = (await door.kept.coversBetween(input.from_day, input.to_day)).find((row) => row.forUserId === input.for_user_id);
        if (clash !== undefined) throw new AppError(409, 'LEAVE_OVERLAP', 'This person already has a cover on some of those days.', { from_day: clash.from, to_day: clash.to });
        const made = await door.kept.insert('covers', { ...input });
        deps.invalidate?.(target.connectionId, rule.tables.covers);
        return { id: String(made['id']), ...input };
      });
    },
    async coverDelete(target, rule, userId, id) {
      const look = await loadDoor(target.db, target, rule, userId, deps);
      const row = await look.kept.byId('covers', id);
      if (row === null) throw new NotFoundError('Record not found.');
      const forUser = String(row['for_user_id']);
      const coverUser = String(row['cover_user_id']);
      // A cover who may not end it is told it is there only if it names them.
      if (!mayCoverFor(look, forUser)) {
        if (coverUser === userId) throw new AppError(403, 'LEAVE_NOT_DECIDER', 'Only the person or HR can end their cover.');
        throw new NotFoundError('Record not found.');
      }
      const covered = personByUser(look, forUser, 'for_user_id');
      await refuseSample(look, covered);
      await withNamedLocks(target, [personLock(target.connectionId, covered.id)], async (db: LeaveDb) => {
        await keptRows(db, target.view, rule, target.dialect).remove('covers', [id]);
      });
      deps.invalidate?.(target.connectionId, rule.tables.covers);
    },
    async deciders(target, rule, userId, row) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      const signers = await door.kept.firstSigners([String(row['id'])]);
      const held = deciderRequestOf(door, row, signers);
      if (held === null) return null;
      const answer = core.decidersOf(held.request, held.facts);
      const who = answer.who.flatMap((id) => {
        const one = door.setup.people.get(id);
        if (one?.userId === null || one?.userId === undefined) return [];
        const as: DoorRole = id === held.person.managerId ? 'manager' : answer.why === 'cover' ? 'cover' : door.accounts.hr.has(one.userId) ? 'hr' : 'next-up';
        return [{ userId: one.userId, as }];
      });
      return { step: answer.step, who, recordable: answer.recordable === true };
    },
  };
}
