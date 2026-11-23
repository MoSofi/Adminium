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
import type { WriteTarget } from '../crud/write-context.js';
import type { TableLeaveRule } from '../connections/effective-schema.js';
import { AppError, NotFoundError, ValidationFailedError } from '../errors.js';
import { cardFor, type LeaveCard } from './card.js';
import { awayFactsFor, deciderRequestOf, loadDoor, type DoorFacts, type DoorRole } from './door-facts.js';
import type { LeavePerson } from './facts.js';
import { personLock } from './locks.js';
import { tellPeople } from './notices.js';
import { contestedPreview, type ContestedPreview } from './contested.js';
import { queueFor, type LeaveQueue } from './queue.js';
import { keptRows } from './rows.js';
import { teamFor, type LeaveTeamLine } from './team.js';
import { sampleRefusal } from './verbs/shared.js';
import type { LeaveDb, LeaveDeps } from './types.js';

export interface LeaveDoor {
  /** Who decides this request now, by account. */
  deciders(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<{ step: number | null; who: { userId: string; as: DoorRole }[]; recordable: boolean } | null>;
  /** Whether this person has any part in a request. Anyone else is told it is not there, whatever state it is in. */
  mayKnow(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<boolean>;
  /** Whoever decides these people's open requests now is told, once each. */
  retell(target: WriteTarget, rule: TableLeaveRule, employeeIds: readonly string[]): Promise<void>;
  /** The same for everyone who reports to this account: their cover changed. */
  retellReports(target: WriteTarget, rule: TableLeaveRule, forUserId: string): Promise<void>;
  /** The one card of a request, in the shape fixed by who is asking; null is "not there". */
  card(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<LeaveCard | null>;
  /** What waits for this person to decide, a page at a time. */
  queue(target: WriteTarget, rule: TableLeaveRule, userId: string, page: { cursor?: string | undefined; limit: number }): Promise<LeaveQueue>;
  /** A manager's direct reports, or HR's anyone, day by day. */
  team(target: WriteTarget, rule: TableLeaveRule, userId: string, query: { person?: string | undefined; from: string; to: string }): Promise<LeaveTeamLine[]>;
  /** Who is away, in the one answer a colleague gets: a name, "Away" and the days. */
  away(target: WriteTarget, rule: TableLeaveRule, userId: string, query: { from: string; to: string }): Promise<Extract<core.AwayAnswer, { from: string }>>;
  /** The requests competing for a limit's places, as this person may weigh them. */
  contested(target: WriteTarget, rule: TableLeaveRule, userId: string, query: { limitId: string; days: readonly string[] }): Promise<ContestedPreview>;
  /** Name somebody to decide for a person, between two days. */
  coverSet(target: WriteTarget, rule: TableLeaveRule, userId: string, input: CoverInput): Promise<CoverRow>;
  /** End a cover. */
  coverDelete(target: WriteTarget, rule: TableLeaveRule, userId: string, id: string): Promise<{ for_user_id: string }>;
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
  const retell: LeaveDoor['retell'] = async (target, rule, employeeIds) => {
    const settled: (() => void)[] = [];
    for (const employee of employeeIds) {
      // Each person under their own lock, so a decision in flight is told of by one or the other, not both.
      await withNamedLocks(target, [personLock(target.connectionId, employee)], async (db: LeaveDb) => {
        const door = await loadDoor(db, target, rule, '', deps);
        const rows = await door.kept.openRequestsOf(target.table, employee);
        const signers = await door.kept.firstSigners(rows.map((row) => String(row['id'])));
        const at = new Date(door.setup.now).toISOString();
        for (const row of rows) {
          const held = deciderRequestOf(door, row, signers);
          if (held === null) continue;
          const kind: core.LeaveNoticeKind = held.request.hasProposal === true ? 'change-asked' : held.request.step === 2 ? 'step' : 'asked';
          const told = core.whoIsTold(kind, held.request, held.facts);
          settled.push(...(await tellPeople(db, { target: { ...target, db }, kept: door.kept, setup: door.setup, at }, deps, { kind, requestId: String(row['id']), step: held.request.step ?? null }, told)));
        }
      });
    }
    for (const one of settled) one();
    deps.invalidate?.(target.connectionId, rule.tables.notices);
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
      return { for_user_id: forUser };
    },
    retell,
    async retellReports(target, rule, forUserId) {
      const door = await loadDoor(target.db, target, rule, forUserId, deps);
      if (door.me === null) return;
      const managerId = door.me.id;
      await retell(target, rule, [...door.setup.people.values()].filter((one) => one.managerId === managerId).map((one) => one.id));
    },
    async queue(target, rule, userId, page) {
      return queueFor(await loadDoor(target.db, target, rule, userId, deps), page);
    },
    async team(target, rule, userId, query) {
      return teamFor(await loadDoor(target.db, target, rule, userId, deps), query);
    },
    async away(target, rule, userId, { from, to }) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      if (door.me === null) throw new NotFoundError('You have no leave here.');
      const answer = core.awayFor(door.me.id, from, to, await awayFactsFor(door, from, to));
      if (answer.refused === true) throw new ValidationFailedError('That window is further out or longer than this shows.', { fields: { to: { code: 'window' } } });
      return answer;
    },
    async contested(target, rule, userId, query) {
      return contestedPreview(await loadDoor(target.db, target, rule, userId, deps), query);
    },
    async mayKnow(target, rule, userId, row) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      const held = deciderRequestOf(door, row, await door.kept.firstSigners([String(row['id'])]));
      if (held === null) return false;
      if (door.isHr) return true;
      if (door.me === null) return false;
      if (door.me.id === held.person.id || door.me.id === held.person.managerId) return true;
      // Whoever would decide it had it still been waiting: the second of two deciders hears that it moved.
      return core.decidersOf({ ...held.request, status: 'pending', step: held.request.step ?? 1 }, held.facts).who.includes(door.me.id);
    },
    async card(target, rule, userId, row) {
      return cardFor(await loadDoor(target.db, target, rule, userId, deps), row);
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
